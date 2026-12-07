import logging
from pathlib import Path
from typing import List, Dict, Any, Tuple
import numpy as np

from app.core.config import settings
from app.ai.pipelines.unified_pipeline import get_unified_pipeline

logger = logging.getLogger("civix_backend")

MODELS_DIR = Path(settings.MODELS_DIR)
MODELS_DIR.mkdir(parents=True, exist_ok=True)

MODEL_URL = "https://github.com/oracl4/RoadDamageDetection/raw/main/models/YOLOv8_Small_RDD.pt"
MODEL_PATH = settings.get_active_yolo_model_path()

CLASSES = [
    "Longitudinal Crack",
    "Transverse Crack",
    "Alligator Crack",
    "Potholes",
]

DAMAGE_WEIGHTS = {
    "Potholes": 4.0,
    "Pothole": 4.0,
    "pothole": 4.0,
    "Alligator Crack": 3.0,
    "Transverse Crack": 2.0,
    "Longitudinal Crack": 1.5,
    "Exposed Reinforcement": 4.5,
    "Corrosion": 3.8,
    "Spalling": 3.5,
    "Leaning Pole": 3.8,
    "Damaged Pole": 3.5,
    "Broken Lamp": 2.0,
    "Missing Lamp": 2.2,
    "Broken Pavement": 2.5,
    "Missing Tile": 2.2,
    "Uneven Surface": 1.8,
    "Obstruction": 2.0,
}


class AIService:
    """
    Multi-Asset AI Service Wrapper.
    Delegates to UnifiedAIPipeline while preserving backward-compatible method signatures.
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(AIService, cls).__new__(cls)
            cls._instance._init_service()
        return cls._instance

    def _init_service(self):
        self.pipeline = get_unified_pipeline()

    @property
    def model(self):
        return getattr(self.pipeline.yolo_model, "model", None)

    def run_image_inference(
        self,
        image_input: Any,
        confidence: float = 0.45,
        infrastructure_type: str = "ROAD",
        gis_context: Dict[str, Any] = None,
    ) -> Tuple[List[Dict[str, Any]], Dict[str, Any], np.ndarray]:
        """
        Runs complete multi-asset AI inspection pipeline and maps results to tuple:
        (detections, severity_assessment, annotated_rgb_numpy_array)
        """
        result, annotated_np = self.pipeline.process_inspection(
            image_input,
            confidence=confidence,
            infrastructure_type=infrastructure_type,
            gis_context=gis_context,
        )

        raw_dets = result.get("detection", {}).get("detections", [])
        detections = []
        for d in raw_dets:
            cls_name = d.get("class_name", "Unknown")
            cls_id = CLASSES.index(cls_name) if cls_name in CLASSES else int(d.get("class_id", 0))
            bbox_dict = d.get("bbox", {})
            if isinstance(bbox_dict, dict):
                bbox_list = [
                    round(float(bbox_dict.get("x1", 0.0)), 2),
                    round(float(bbox_dict.get("y1", 0.0)), 2),
                    round(float(bbox_dict.get("x2", 0.0)), 2),
                    round(float(bbox_dict.get("y2", 0.0)), 2),
                ]
            else:
                bbox_list = list(bbox_dict) if isinstance(bbox_dict, (list, tuple)) else [0.0, 0.0, 0.0, 0.0]

            detections.append({
                "class_id": cls_id,
                "class_name": cls_name,
                "source_model": d.get("source_model"),
                "confidence": d.get("confidence", 0.0),
                "bbox": bbox_list,
                "area_sq_m": d.get("area_sq_m", 0.0),
            })

        sev_data = result.get("severity_assessment", {})
        seg_data = result.get("segmentation") or {}
        pred_data = result.get("predictive_maintenance") or {}
        rec_data = result.get("recommendation") or {}

        risk_score = float(sev_data.get("risk_score", 0.0))
        severity_assessment = {
            "overall_score": sev_data.get("overall_score", round(risk_score / 10.0, 2)),
            "risk_score": risk_score,
            "score": risk_score,  # alias for legacy callers
            "severity_level": sev_data.get("severity_level", "LOW"),
            "level": sev_data.get("severity_level", "LOW"),  # alias for legacy callers
            "details": {
                "total_defects": len(detections),
                "infrastructure_type": str(infrastructure_type).upper(),
                "damage_classes": list(dict.fromkeys(d["class_name"] for d in detections)),
                "risk_score": risk_score,
                "damaged_area_sq_m": seg_data.get("damaged_area", 0.0),
                "crack_area_sq_m": seg_data.get("crack_area", 0.0),
                "damage_ratio": (seg_data.get("pixel_statistics") or {}).get("damage_ratio", 0.0),
                "deterioration_probability": pred_data.get("deterioration_probability", 0.0),
                "projected_risk_score": (pred_data.get("details") or {}).get("projected_risk_score", risk_score),
                "estimated_days_to_critical": pred_data.get("estimated_days_to_critical"),
                "predicted_maintenance_window": pred_data.get("estimated_maintenance_window"),
                "predicted_future_severity": pred_data.get("predicted_future_severity"),
                "recommendation": rec_data.get("recommended_action"),
                "suggested_timeframe": rec_data.get("suggested_timeframe"),
                "models_executed": result.get("models_executed", {}),
                "performance_metrics": result.get("performance_metrics", {}),
            },
        }

        return detections, severity_assessment, annotated_np


def get_ai_service() -> AIService:
    return AIService()
