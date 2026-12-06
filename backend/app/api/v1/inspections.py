from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, UploadFile, File, Form, BackgroundTasks, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.schemas.inspection import InspectionCreate, InspectionOut, MediaOut
from app.schemas.common import StandardResponse
from app.models.models import Inspection, InspectionStatusEnum, AssetTypeEnum

from app.repositories.inspection import InspectionRepository
from app.services.storage_service import get_storage_service, StorageService
from app.services.gis_service import get_gis_service, GISService
from app.workers.tasks import process_ai_inspection_job
from app.core.exceptions import NotFoundException

router = APIRouter(prefix="/inspections", tags=["Inspections"])

@router.post("", response_model=StandardResponse[InspectionOut])
def create_inspection(
    payload: InspectionCreate,
    db: Session = Depends(get_db)
):
    norm_type = (payload.asset_type or "ROAD").upper()
    infra_enum = getattr(AssetTypeEnum, norm_type) if hasattr(AssetTypeEnum, norm_type) else AssetTypeEnum.ROAD

    inspection = Inspection(
        asset_id=payload.asset_id,
        asset_type=infra_enum,
        latitude=payload.latitude if payload.latitude is not None else 12.9716,
        longitude=payload.longitude if payload.longitude is not None else 77.5946,
        device_info=payload.device_info,
        work_notes=payload.notes,
        status=InspectionStatusEnum.PENDING,
        ai_status=InspectionStatusEnum.PENDING
    )
    db.add(inspection)
    db.commit()
    db.refresh(inspection)
    return StandardResponse(data=InspectionOut.from_orm(inspection))


@router.post("/{id}/media", response_model=StandardResponse[MediaOut])
async def upload_inspection_media(
    id: UUID,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    storage: StorageService = Depends(get_storage_service)
):
    repo = InspectionRepository()
    inspection = repo.get(db, id)
    if not inspection:
        raise NotFoundException("Inspection", id)

    contents = await file.read()
    file_path, file_type, file_size = storage.upload_file(contents, file.filename, file.content_type)
    media = repo.add_media(db, id, file_path, file_type, file.content_type, file_size)

    # Queue AI job in background if image
    job_id = None
    if file_type == "image":
        job_id = str(id)
        background_tasks.add_task(process_ai_inspection_job, job_id, contents)

    out = MediaOut.from_orm(media)
    out.job_id = job_id
    return StandardResponse(data=out)

@router.get("/nearby", response_model=StandardResponse[List[dict]])
def get_nearby_inspections(
    latitude: float = Query(...),
    longitude: float = Query(...),
    radius_meters: float = Query(5000.0),
    db: Session = Depends(get_db),
    gis_service: GISService = Depends(get_gis_service)
):
    results = gis_service.get_nearby_inspections(db, latitude, longitude, radius_meters)
    return StandardResponse(data=results)

@router.get("/{id}", response_model=StandardResponse[InspectionOut])
def get_inspection(id: UUID, db: Session = Depends(get_db)):
    repo = InspectionRepository()
    inspection = repo.get(db, id)
    if not inspection:
        raise NotFoundException("Inspection", id)
    return StandardResponse(data=InspectionOut.from_orm(inspection))

import datetime
from app.schemas.inspection import InspectionCreate, InspectionOut, MediaOut, InspectionStatusUpdate

@router.patch("/{id}/status", response_model=StandardResponse[InspectionOut])
def update_inspection_status(
    id: UUID,
    payload: InspectionStatusUpdate,
    db: Session = Depends(get_db)
):
    repo = InspectionRepository()
    inspection = repo.get(db, id)
    if not inspection:
        raise NotFoundException("Inspection", id)
    
    inspection.status = payload.status
    if payload.assigned_engineer is not None:
        inspection.assigned_engineer = payload.assigned_engineer
    if payload.work_notes is not None:
        inspection.work_notes = payload.work_notes
    if payload.resolution_notes is not None:
        inspection.resolution_notes = payload.resolution_notes
    
    if payload.status in [InspectionStatusEnum.WORK_DONE, InspectionStatusEnum.COMPLETED]:
        inspection.resolved_at = datetime.datetime.utcnow()
    
    db.commit()
    db.refresh(inspection)
    return StandardResponse(data=InspectionOut.from_orm(inspection))

@router.get("", response_model=StandardResponse[List[InspectionOut]])
def list_inspections(
    skip: int = Query(0),
    limit: int = Query(100),
    asset_type: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    query = db.query(Inspection)
    if asset_type and asset_type.upper() != "ALL":
        query = query.filter(Inspection.asset_type == asset_type.upper())
    if status and status.upper() != "ALL":
        query = query.filter(Inspection.status == status.upper())
    
    items = query.order_by(Inspection.created_at.desc()).offset(skip).limit(limit).all()

    # Filter by severity if requested
    if severity and severity.upper() != "ALL":
        items = [i for i in items if i.severity_assessment and (
            (hasattr(i.severity_assessment.severity_level, "value") and i.severity_assessment.severity_level.value == severity.upper()) or
            str(i.severity_assessment.severity_level) == severity.upper()
        )]

    return StandardResponse(data=[InspectionOut.from_orm(item) for item in items])

@router.post("/{id}/upvote", response_model=StandardResponse[InspectionOut])
def upvote_inspection(id: UUID, db: Session = Depends(get_db)):
    repo = InspectionRepository()
    inspection = repo.get(db, id)
    if not inspection:
        raise NotFoundException("Inspection", id)
    
    current_count = getattr(inspection, "upvotes_count", 0) or 0
    inspection.upvotes_count = current_count + 1
    db.commit()
    db.refresh(inspection)
    return StandardResponse(data=InspectionOut.from_orm(inspection))

@router.get("/media/file/{filename}")
def serve_media_file(filename: str):
    from pathlib import Path
    from app.core.config import settings
    file_path = Path(settings.STORAGE_DIR) / filename
    if not file_path.exists():
        raise NotFoundException("Media file", filename)
    return FileResponse(path=str(file_path))


