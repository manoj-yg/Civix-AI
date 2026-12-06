import io
import base64
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, UploadFile, File, Form, HTTPException
from sqlalchemy.orm import Session
from PIL import Image
import numpy as np

from app.db.session import get_db
from app.schemas.common import StandardResponse
from app.schemas.inspection import DetectionOut
from app.models.models import (
    Detection,
    Defect,
    Inspection,
    InspectionStatusEnum,
    SeverityLevelEnum,
    AssetTypeEnum,
)
from app.services.ai_service import get_ai_service

router = APIRouter(prefix="/detections", tags=["Detections & AI"])


@router.get("/inspection/{inspection_id}", response_model=StandardResponse[List[DetectionOut]])
def get_inspection_detections(inspection_id: UUID, db: Session = Depends(get_db)):
    items = db.query(Detection).filter(Detection.inspection_id == inspection_id).all()
    return StandardResponse(data=[DetectionOut.from_orm(item) for item in items])


@router.post("/live-frame")
async def process_live_stream_frame(
    file: Optional[UploadFile] = File(None),
    frame_base64: Optional[str] = Form(None),
    latitude: float = Form(12.9716),
    longitude: float = Form(77.5946),
    asset_type: str = Form("ROAD"),
    db: Session = Depends(get_db),
):
    """
    Real-Time Multi-Asset Live Camera Defect Processor.
    Routes to specialized ROAD / BRIDGE / FLYOVER / STREETLIGHT / FOOTPATH vision models,
    runs U-Net pixel segmentation, XGBoost severity, LSTM RUL forecasting, CPWD/BBMP budget
    estimation, persists inspection & media records, and seals canonical hash on blockchain.
    """
    try:
        # 1. Load and decode image bytes
        if file:
            raw_bytes = await file.read()
            img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        elif frame_base64:
            clean_b64 = frame_base64.split(",")[1] if "," in frame_base64 else frame_base64
            raw_bytes = base64.b64decode(clean_b64)
            img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        else:
            raise HTTPException(status_code=400, detail="Missing frame payload")

        img_np = np.array(img)
        orig_h, orig_w = img_np.shape[:2]
        norm_type = (asset_type or "ROAD").upper()
        infra_enum = getattr(AssetTypeEnum, norm_type) if hasattr(AssetTypeEnum, norm_type) else AssetTypeEnum.ROAD

        from app.services.geo_utils import reverse_geocode_address
        area_address = reverse_geocode_address(latitude, longitude)

        # 2. Run Multi-Asset Unified AI Pipeline (Detection + U-Net + XGBoost + LSTM + Rec)
        ai_service = get_ai_service()
        detections, severity_assessment, annotated_rgb = ai_service.run_image_inference(
            img_np,
            confidence=0.35,
            infrastructure_type=norm_type,
            gis_context={"latitude": latitude, "longitude": longitude, "address": area_address},
        )

        # Scale 640x640 pipeline bounding boxes back to original source frame coordinates
        sx = orig_w / 640.0
        sy = orig_h / 640.0
        scaled_detections = []
        for d in detections:
            bb = d.get("bbox", [0, 0, 0, 0])
            if isinstance(bb, (list, tuple)) and len(bb) == 4:
                scaled_bb = [
                    round(float(bb[0]) * sx, 2),
                    round(float(bb[1]) * sy, 2),
                    round(float(bb[2]) * sx, 2),
                    round(float(bb[3]) * sy, 2),
                ]
            else:
                scaled_bb = [0.0, 0.0, 0.0, 0.0]
            scaled_detections.append({**d, "bbox": scaled_bb})

        db_inspection_id = None
        media_url = None
        raw_media_url = None
        annotated_media_url = None
        annotated_b64 = None
        blockchain_receipt = None
        budget_data = None
        saved_to_db = False

        # 3. If defect(s) detected, persist frame, DB records, budget, and blockchain audit seal
        if len(scaled_detections) > 0:
            import cv2
            from app.services.storage_service import LocalStorageService
            from app.blockchain.services.blockchain_service import get_blockchain_service
            from app.models.models import Media as DBMedia, SeverityAssessment as DBSeverity
            from app.services.budget_service import get_budget_service

            storage = LocalStorageService()
            ts = int(np.datetime64("now", "ms").astype("int64"))

            # 3.1 Save Original Raw Image
            raw_file_path, _, raw_size = storage.upload_file(raw_bytes, f"raw_frame_{ts}.jpg", "image/jpeg")
            raw_media_url = storage.get_download_url(raw_file_path)

            # 3.2 Save Pipeline Annotated Image (RGB -> BGR for OpenCV JPEG encoding)
            bgr_annotated = cv2.cvtColor(annotated_rgb, cv2.COLOR_RGB2BGR) if len(annotated_rgb.shape) == 3 else annotated_rgb
            is_success, buffer = cv2.imencode(".jpg", bgr_annotated)
            annotated_bytes = buffer.tobytes() if is_success else raw_bytes

            annot_file_path, _, annot_size = storage.upload_file(
                annotated_bytes, f"annotated_frame_{ts}.jpg", "image/jpeg"
            )
            annotated_media_url = storage.get_download_url(annot_file_path)
            annotated_b64 = "data:image/jpeg;base64," + base64.b64encode(annotated_bytes).decode("utf-8")

            # 3.3 Extract real XGBoost severity & U-Net damaged area
            sev_details = severity_assessment.get("details", {}) if isinstance(severity_assessment, dict) else {}
            sev_score = float(severity_assessment.get("risk_score", severity_assessment.get("score", 50.0)))
            lvl_str = str(severity_assessment.get("severity_level", severity_assessment.get("level", "MEDIUM"))).upper()
            sev_level_enum = getattr(SeverityLevelEnum, lvl_str) if hasattr(SeverityLevelEnum, lvl_str) else SeverityLevelEnum.MEDIUM

            primary_det = scaled_detections[0]
            seg_area = float(sev_details.get("damaged_area_sq_m", 0.0) or 0.0)
            calc_area = max(seg_area, float(primary_det.get("area_sq_m", 0.35) or 0.35))
            det_class = str(primary_det.get("class_name", "pothole"))

            budget_data = get_budget_service().estimate_defect_budget(
                asset_type=norm_type,
                defect_class=det_class,
                surface_area_sq_m=calc_area,
                severity_level=sev_level_enum.value,
                overall_score=sev_score,
            )

            # 3.4 Create Inspection
            inspection = Inspection(
                asset_type=infra_enum,
                latitude=latitude,
                longitude=longitude,
                status=InspectionStatusEnum.PENDING,
                ai_status=InspectionStatusEnum.COMPLETED,
                work_notes=area_address,
                device_info={
                    "address": area_address,
                    "location_name": area_address,
                    "source": "Live Camera Scanner",
                    "raw_image_url": raw_media_url,
                    "annotated_image_url": annotated_media_url,
                    "budget": budget_data,
                    "estimated_cost_inr": budget_data["total_budget_inr"],
                    "models_executed": sev_details.get("models_executed", {}),
                },
            )
            db.add(inspection)
            db.flush()
            db_inspection_id = str(inspection.id)

            # 3.5 Media records
            db.add(DBMedia(
                inspection_id=inspection.id,
                file_path=annot_file_path,
                file_type="annotated_image",
                mime_type="image/jpeg;role=annotated",
                file_size=annot_size,
            ))
            db.add(DBMedia(
                inspection_id=inspection.id,
                file_path=raw_file_path,
                file_type="raw_image",
                mime_type="image/jpeg;role=raw",
                file_size=raw_size,
            ))

            # 3.6 Severity assessment with full U-Net, LSTM, Recommendation & Budget details
            merged_details = {**sev_details, "budget": budget_data}
            db.add(DBSeverity(
                inspection_id=inspection.id,
                overall_score=sev_score,
                severity_level=sev_level_enum,
                details=merged_details,
            ))

            # 3.7 Detection & Defect records
            for d in scaled_detections:
                cls_name = str(d.get("class_name", "Defect"))
                db.add(Detection(
                    inspection_id=inspection.id,
                    class_name=cls_name,
                    confidence=float(d.get("confidence", 0.5)),
                    area_sq_m=float(d.get("area_sq_m", 0.25)),
                    bbox=d.get("bbox", [0, 0, 0, 0]),
                ))
                db.add(Defect(
                    inspection_id=inspection.id,
                    defect_type=cls_name,
                    severity_score=sev_score,
                ))

            db.commit()
            saved_to_db = True

            # 3.8 Blockchain immutability audit
            try:
                blockchain_svc = get_blockchain_service()
                blockchain_receipt = blockchain_svc.record_inspection_on_chain(db, db_inspection_id)
            except Exception as bc_err:
                blockchain_receipt = {"status": "error", "error": str(bc_err)}

            media_url = annotated_media_url

        return {
            "status": "success",
            "frame_processed": True,
            "infrastructure_type": norm_type,
            "frame_width": orig_w,
            "frame_height": orig_h,
            "defects_detected_count": len(scaled_detections),
            "detections": scaled_detections,
            "severity_assessment": severity_assessment,
            "budget": budget_data,
            "saved_to_db": saved_to_db,
            "inspection_id": db_inspection_id,
            "raw_media_url": raw_media_url,
            "annotated_media_url": annotated_media_url,
            "media_url": media_url,
            "annotated_frame_base64": annotated_b64,
            "blockchain": blockchain_receipt,
        }

    except HTTPException:
        raise
    except Exception as e:
        return {
            "status": "error",
            "message": str(e),
            "detections": [],
            "saved_to_db": False,
        }
