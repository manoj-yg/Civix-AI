from typing import List, Dict, Any, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from app.db.session import get_db
from app.schemas.common import StandardResponse
from app.models.models import Inspection, Detection, InspectionStatusEnum
from app.services.geo_utils import reverse_geocode_address
from app.services.budget_service import get_budget_service

defects_router = APIRouter(prefix="/defects", tags=["Defects Lifecycle"])
maintenance_router = APIRouter(prefix="/maintenance", tags=["Maintenance Work Orders"])


class DefectStatusPatch(BaseModel):
    status: str


@defects_router.get("", response_model=StandardResponse[List[Dict[str, Any]]])
def list_defects(
    status: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    limit: int = Query(100),
    db: Session = Depends(get_db),
):
    inspections = db.query(Inspection).options(
        joinedload(Inspection.detections),
        joinedload(Inspection.severity_assessment),
    ).order_by(Inspection.created_at.desc()).limit(limit).all()

    items = []
    for inc in inspections:
        st = inc.status.value if hasattr(inc.status, "value") else str(inc.status).upper()
        sev = (
            inc.severity_assessment.severity_level.value
            if inc.severity_assessment and hasattr(inc.severity_assessment.severity_level, "value")
            else (str(inc.severity_assessment.severity_level) if inc.severity_assessment else "LOW")
        )
        raw_s = float(inc.severity_assessment.overall_score or 0.0) if inc.severity_assessment else 0.0
        risk_score = round(raw_s if raw_s > 10 else raw_s * 10.0, 1)

        if status and status.upper() != "ALL" and st != status.upper():
            continue
        if severity and severity.upper() != "ALL" and sev.upper() != severity.upper():
            continue

        address = (inc.device_info or {}).get("address") if isinstance(inc.device_info, dict) else None
        if not address:
            address = reverse_geocode_address(inc.latitude, inc.longitude)

        dets = inc.detections or []
        if not dets:
            continue

        for d in dets:
            items.append({
                "id": str(d.id),
                "inspection_id": str(inc.id),
                "defect_type": d.class_name,
                "class_name": d.class_name,
                "confidence": round(float(d.confidence or 0.0), 4),
                "area_sq_m": d.area_sq_m or 0.0,
                "asset_type": inc.asset_type.value if hasattr(inc.asset_type, "value") else str(inc.asset_type),
                "severity_level": sev.upper(),
                "severity_score": risk_score,
                "status": "RESOLVED" if st in ("WORK_DONE", "COMPLETED") else st,
                "address": address,
                "created_at": (d.created_at or inc.created_at).isoformat() if (d.created_at or inc.created_at) else None,
            })

    return StandardResponse(data=items)


@defects_router.patch("/{defect_id}", response_model=StandardResponse[Dict[str, Any]])
def update_defect_status(defect_id: UUID, payload: DefectStatusPatch, db: Session = Depends(get_db)):
    det = db.query(Detection).filter(Detection.id == defect_id).first()
    insp_id = det.inspection_id if det else defect_id
    insp = db.query(Inspection).filter(Inspection.id == insp_id).first()
    if insp:
        target = payload.status.upper()
        if target in ("RESOLVED", "WORK_DONE", "COMPLETED"):
            insp.status = InspectionStatusEnum.WORK_DONE
        elif target == "IN_PROGRESS":
            insp.status = InspectionStatusEnum.IN_PROGRESS
        else:
            insp.status = InspectionStatusEnum.PENDING
        db.commit()
    return StandardResponse(data={"id": str(defect_id), "status": payload.status.upper()})


@maintenance_router.get("", response_model=StandardResponse[List[Dict[str, Any]]])
def list_maintenance_orders(limit: int = Query(100), db: Session = Depends(get_db)):
    budget_svc = get_budget_service()
    inspections = db.query(Inspection).options(
        joinedload(Inspection.detections),
        joinedload(Inspection.severity_assessment),
    ).order_by(Inspection.created_at.desc()).limit(limit).all()

    orders = []
    for inc in inspections:
        asset_type = inc.asset_type.value if hasattr(inc.asset_type, "value") else str(inc.asset_type)
        st = inc.status.value if hasattr(inc.status, "value") else str(inc.status).upper()
        sev = (
            inc.severity_assessment.severity_level.value
            if inc.severity_assessment and hasattr(inc.severity_assessment.severity_level, "value")
            else "LOW"
        )
        raw_s = float(inc.severity_assessment.overall_score or 0.0) if inc.severity_assessment else 0.0
        risk_score = round(raw_s if raw_s > 10 else raw_s * 10.0, 1)
        det_name = inc.detections[0].class_name if inc.detections else "Infrastructure Defect"
        area = inc.detections[0].area_sq_m if inc.detections else 0.35

        budget = (inc.device_info or {}).get("budget") if isinstance(inc.device_info, dict) else None
        if not budget:
            budget = budget_svc.estimate_defect_budget(asset_type, det_name, area, sev, risk_score)

        address = (inc.device_info or {}).get("address") if isinstance(inc.device_info, dict) else None
        if not address:
            address = reverse_geocode_address(inc.latitude, inc.longitude)

        orders.append({
            "id": str(inc.id),
            "inspection_id": str(inc.id),
            "asset_type": asset_type,
            "defect_type": det_name,
            "description": (inc.severity_assessment.details or {}).get("recommendation") if inc.severity_assessment else f"Repair {det_name}",
            "priority": sev.upper(),
            "status": "COMPLETED" if st in ("WORK_DONE", "COMPLETED") else ("IN_PROGRESS" if st == "IN_PROGRESS" else "SCHEDULED"),
            "assigned_team": inc.assigned_engineer or f"BBMP {asset_type.title()} Crew",
            "estimated_cost_inr": budget.get("total_budget_inr", 0.0),
            "formatted_cost_inr": budget.get("formatted_budget_inr", "₹0.00"),
            "address": address,
            "created_at": (inc.created_at or inc.captured_at).isoformat() if (inc.created_at or inc.captured_at) else None,
        })

    return StandardResponse(data=orders)

