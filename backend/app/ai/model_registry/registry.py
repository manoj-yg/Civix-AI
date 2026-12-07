import json
import logging
import datetime
from pathlib import Path
from typing import Dict, List, Any, Optional
from pydantic import BaseModel, Field

from app.core.config import settings

logger = logging.getLogger("civix_backend")


class ModelMetadata(BaseModel):
    model_name: str
    model_version: str
    framework: str  # e.g. PyTorch, Ultralytics, XGBoost
    stage: str = "detection"  # detection, segmentation, severity, prediction
    supported_assets: List[str] = Field(default_factory=lambda: ["ROAD"])
    trained_at: str = Field(default_factory=lambda: datetime.datetime.now(datetime.timezone.utc).isoformat())
    metrics: Dict[str, Any] = Field(default_factory=dict)
    path_reference: str
    weights_present: bool = False
    is_mock: bool = False
    active_status: bool = True


DEFAULT_INFRASTRUCTURE_DEFECT_MAP: Dict[str, List[str]] = {
    "ROAD": [
        "pothole",
        "longitudinal crack",
        "transverse crack",
        "alligator crack",
        "surface damage",
    ],
    "BRIDGE": [
        "crack",
        "corrosion",
        "spalling",
        "exposed reinforcement",
        "structural surface damage",
    ],
    "FLYOVER": [
        "concrete crack",
        "spalling",
        "corrosion",
        "exposed reinforcement",
        "structural surface damage",
    ],
    "STREETLIGHT": [
        "broken lamp",
        "damaged pole",
        "leaning pole",
        "missing lamp",
    ],
    "FOOTPATH": [
        "broken pavement",
        "uneven surface",
        "missing tile",
        "obstruction",
    ],
}

DEFAULT_CLASS_NAME_CANONICAL_MAP: Dict[str, str] = {
    "Potholes": "pothole",
    "Pothole": "pothole",
    "Longitudinal Crack": "longitudinal crack",
    "Transverse Crack": "transverse crack",
    "Alligator Crack": "alligator crack",
    "Crack": "crack",
    "Concrete Crack": "concrete crack",
    "Spalling": "spalling",
    "Corrosion": "corrosion",
    "Exposed Reinforcement": "exposed reinforcement",
    "Broken Lamp": "broken lamp",
    "Damaged Pole": "damaged pole",
    "Leaning Pole": "leaning pole",
    "Missing Lamp": "missing lamp",
    "Broken Pavement": "broken pavement",
    "Uneven Surface": "uneven surface",
    "Missing Tile": "missing tile",
    "Obstruction": "obstruction",
    "Surface Damage": "surface damage",
    "Structural Surface Damage": "structural surface damage",
}


def _read_metrics_json(models_dir: Path, filename: str) -> Dict[str, Any]:
    p = models_dir / filename
    if p.exists():
        try:
            return json.loads(p.read_text())
        except Exception:
            pass
    return {}


class ModelRegistry:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(ModelRegistry, cls).__new__(cls)
            cls._instance._init_registry()
        return cls._instance

    def _init_registry(self):
        self._models: Dict[str, ModelMetadata] = {}
        self._instances: Dict[str, Any] = {}
        self._telemetry: Dict[str, Dict[str, Any]] = {}
        self._infrastructure_defect_map = DEFAULT_INFRASTRUCTURE_DEFECT_MAP.copy()
        self._canonical_class_map = DEFAULT_CLASS_NAME_CANONICAL_MAP.copy()

        self.refresh_model_catalog()

    def refresh_model_catalog(self):
        models_dir = Path(settings.MODELS_DIR)

        unet_meta = _read_metrics_json(models_dir, "unet_segmentation_metrics.json")
        xgb_meta = _read_metrics_json(models_dir, "xgboost_severity_metrics.json")
        lstm_meta = _read_metrics_json(models_dir, "lstm_maintenance_metrics.json")

        catalog = [
            ModelMetadata(
                model_name="YOLOv8_Small_RDD",
                model_version="1.0.0",
                framework="Ultralytics YOLOv8",
                stage="detection",
                supported_assets=["ROAD", "FOOTPATH"],
                trained_at="2024-01-15T00:00:00Z",
                metrics={"classes": 4, "dataset": "RDD2022 Japan+India"},
                path_reference="models/YOLOv8_Small_RDD.pt",
                weights_present=(models_dir / "YOLOv8_Small_RDD.pt").exists(),
                is_mock=not (models_dir / "YOLOv8_Small_RDD.pt").exists(),
                active_status=True,
            ),
            ModelMetadata(
                model_name="YOLOv8s_Crack_Seg",
                model_version="1.0.0",
                framework="Ultralytics YOLOv8-Seg",
                stage="detection+segmentation",
                supported_assets=["ROAD", "BRIDGE", "FLYOVER", "FOOTPATH"],
                trained_at="2025-01-01T00:00:00Z",
                metrics={"classes": 1, "dataset": "OpenSistemas Crack-Seg (4,029 imgs)"},
                path_reference="models/yolov8s_crack_seg.pt",
                weights_present=(models_dir / "yolov8s_crack_seg.pt").exists(),
                is_mock=not (models_dir / "yolov8s_crack_seg.pt").exists(),
                active_status=(models_dir / "yolov8s_crack_seg.pt").exists(),
            ),
            ModelMetadata(
                model_name="YOLOv8s_Pothole_Seg",
                model_version="1.0.0",
                framework="Ultralytics YOLOv8-Seg",
                stage="detection+segmentation",
                supported_assets=["ROAD"],
                trained_at="2024-06-01T00:00:00Z",
                metrics={"classes": 1, "dataset": "Pothole Instance Segmentation"},
                path_reference="models/yolov8s_pothole_seg.pt",
                weights_present=(models_dir / "yolov8s_pothole_seg.pt").exists(),
                is_mock=not (models_dir / "yolov8s_pothole_seg.pt").exists(),
                active_status=(models_dir / "yolov8s_pothole_seg.pt").exists(),
            ),
            ModelMetadata(
                model_name="YOLO11_Corrosion_Seg",
                model_version="1.0.0",
                framework="Ultralytics YOLO11-Seg",
                stage="detection+segmentation",
                supported_assets=["BRIDGE", "FLYOVER", "STREETLIGHT"],
                trained_at="2025-05-01T00:00:00Z",
                metrics={"mAP50_mask": 0.56, "recall": 0.60, "dataset": "Roboflow Rust & Corrosion"},
                path_reference="models/yolo11_corrosion_seg.pt",
                weights_present=(models_dir / "yolo11_corrosion_seg.pt").exists(),
                is_mock=not (models_dir / "yolo11_corrosion_seg.pt").exists(),
                active_status=(models_dir / "yolo11_corrosion_seg.pt").exists(),
            ),
            ModelMetadata(
                model_name="YOLOR_Streetlights_v11",
                model_version="1.0.0",
                framework="Ultralytics YOLO11x + Hough Tilt",
                stage="detection",
                supported_assets=["STREETLIGHT"],
                trained_at="2026-01-01T00:00:00Z",
                metrics={"classes": 81, "dataset": "IEEE SECON 2026 Urban Streetlights (1,846 imgs)"},
                path_reference="models/yolor_streetlights.pt",
                weights_present=(models_dir / "yolor_streetlights.pt").exists(),
                is_mock=not (models_dir / "yolor_streetlights.pt").exists(),
                active_status=(models_dir / "yolor_streetlights.pt").exists(),
            ),
            ModelMetadata(
                model_name="YOLOE_11s_OpenVocab_Seg",
                model_version="11.0.0",
                framework="Ultralytics YOLOE-11s-Seg",
                stage="detection+segmentation",
                supported_assets=["BRIDGE", "FLYOVER", "STREETLIGHT", "FOOTPATH"],
                trained_at="2025-11-01T00:00:00Z",
                metrics={"mode": "Precomputed MobileCLIP Text-PE", "assets_covered": 4},
                path_reference="models/yoloe-11s-seg.pt",
                weights_present=(models_dir / "yoloe-11s-seg.pt").exists() and (models_dir / "yoloe_text_pe.pt").exists(),
                is_mock=not (models_dir / "yoloe-11s-seg.pt").exists(),
                active_status=(models_dir / "yoloe-11s-seg.pt").exists(),
            ),
            ModelMetadata(
                model_name="YOLOv26_Pothole_Detector",
                model_version="26.0.0",
                framework="Ultralytics YOLOv26",
                stage="detection",
                supported_assets=["ROAD"],
                trained_at="2026-02-01T00:00:00Z",
                metrics={"classes": 1, "target": "pothole"},
                path_reference="models/yolo26_model.pt",
                weights_present=(models_dir / "yolo26_model.pt").exists(),
                is_mock=not (models_dir / "yolo26_model.pt").exists(),
                active_status=(models_dir / "yolo26_model.pt").exists(),
            ),
            ModelMetadata(
                model_name="YOLOv11_Pothole_Detector",
                model_version="11.0.0",
                framework="Ultralytics YOLOv11",
                stage="detection",
                supported_assets=["ROAD"],
                trained_at="2025-11-10T00:00:00Z",
                metrics={"classes": 1, "target": "pothole"},
                path_reference="models/yolov11_model.pt",
                weights_present=(models_dir / "yolov11_model.pt").exists(),
                is_mock=not (models_dir / "yolov11_model.pt").exists(),
                active_status=(models_dir / "yolov11_model.pt").exists(),
            ),
            ModelMetadata(
                model_name="UNet_Defect_Segmentation",
                model_version=unet_meta.get("model_version", "2.0.0"),
                framework="PyTorch ResNet18-UNet (TorchScript)",
                stage="segmentation",
                supported_assets=["ROAD", "BRIDGE", "FLYOVER", "FOOTPATH"],
                trained_at=unet_meta.get("trained_at", "2026-01-01T00:00:00Z"),
                metrics=unet_meta.get("metrics", {}),
                path_reference="models/UNet_Defect_Segmentation.pth",
                weights_present=(models_dir / "UNet_Defect_Segmentation.pth").exists(),
                is_mock=not (models_dir / "UNet_Defect_Segmentation.pth").exists(),
                active_status=(models_dir / "UNet_Defect_Segmentation.pth").exists(),
            ),
            ModelMetadata(
                model_name="XGBoost_Infrastructure_Severity",
                model_version=xgb_meta.get("model_version", "2.0.0"),
                framework="XGBoost Booster (17-Feature)",
                stage="severity",
                supported_assets=["ROAD", "BRIDGE", "FLYOVER", "STREETLIGHT", "FOOTPATH"],
                trained_at=xgb_meta.get("trained_at", "2026-01-01T00:00:00Z"),
                metrics=xgb_meta.get("metrics", {}),
                path_reference="models/xgboost_severity.json",
                weights_present=(models_dir / "xgboost_severity.json").exists(),
                is_mock=not (models_dir / "xgboost_severity.json").exists(),
                active_status=(models_dir / "xgboost_severity.json").exists(),
            ),
            ModelMetadata(
                model_name="LSTM_Predictive_Maintenance",
                model_version=lstm_meta.get("model_version", "2.0.0"),
                framework="PyTorch 2-Layer LSTM + Attention (TorchScript)",
                stage="prediction",
                supported_assets=["ROAD", "BRIDGE", "FLYOVER", "STREETLIGHT", "FOOTPATH"],
                trained_at=lstm_meta.get("trained_at", "2026-01-01T00:00:00Z"),
                metrics=lstm_meta.get("metrics", {}),
                path_reference="models/lstm_maintenance.pt",
                weights_present=(models_dir / "lstm_maintenance.pt").exists(),
                is_mock=not (models_dir / "lstm_maintenance.pt").exists(),
                active_status=(models_dir / "lstm_maintenance.pt").exists(),
            ),
        ]

        for entry in catalog:
            self.register_model_metadata(entry)

    def register_model_metadata(self, metadata: ModelMetadata):
        self._models[metadata.model_name] = metadata

    def get_model_metadata(self, model_name: str) -> Optional[ModelMetadata]:
        return self._models.get(model_name)

    def list_registered_models(self) -> List[ModelMetadata]:
        return list(self._models.values())

    def store_instance(self, name: str, instance: Any):
        self._instances[name] = instance

    def get_instance(self, name: str) -> Optional[Any]:
        return self._instances.get(name)

    def remove_instance(self, name: str):
        if name in self._instances:
            del self._instances[name]

    def record_inference_latency(self, stage: str, latency_ms: float):
        stat = self._telemetry.setdefault(stage, {"calls": 0, "total_ms": 0.0, "last_ms": 0.0})
        stat["calls"] += 1
        stat["total_ms"] += float(latency_ms or 0.0)
        stat["last_ms"] = round(float(latency_ms or 0.0), 2)
        stat["avg_ms"] = round(stat["total_ms"] / stat["calls"], 2)

    def get_telemetry(self) -> Dict[str, Dict[str, Any]]:
        return dict(self._telemetry)

    def get_defect_taxonomy_for_asset(self, asset_type: str) -> List[str]:
        asset_type_upper = asset_type.upper()
        return self._infrastructure_defect_map.get(asset_type_upper, self._infrastructure_defect_map.get("ROAD", []))

    def canonicalize_class_name(self, class_name: str) -> str:
        return self._canonical_class_map.get(class_name, class_name.lower())


def get_model_registry() -> ModelRegistry:
    return ModelRegistry()
