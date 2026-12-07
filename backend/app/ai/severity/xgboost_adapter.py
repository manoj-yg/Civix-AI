import json
import time
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
import numpy as np

from app.core.config import settings
from app.ai.severity.base import SeverityModel
from app.ai.severity.feature_engineering import FeatureExtractor

logger = logging.getLogger("civix_backend")

XGBOOST_FEATURE_ORDER: List[str] = [
    "total_defects",
    "max_confidence",
    "avg_confidence",
    "highest_defect_weight",
    "total_defect_area_sq_m",
    "segmentation_damaged_area",
    "segmentation_crack_area",
    "segmentation_damage_ratio",
    "crack_length",
    "crack_width",
    "pothole_depth",
    "infrastructure_weight",
    "traffic_multiplier",
    "asset_age_years",
    "historical_defects_count",
    "rainfall_mm",
    "temperature_c",
]


class XGBoostSeverityAdapter(SeverityModel):
    """
    Production XGBoost Model Adapter for Multi-Factor Infrastructure Risk & Severity Prediction.
    Loads native trained XGBoost Booster (models/xgboost_severity.json) using all 17 engineered
    multimodal features across ROAD, BRIDGE, FLYOVER, STREETLIGHT, and FOOTPATH assets.
    """

    def __init__(self, model_path: Optional[str] = None):
        self.model_name = "XGBoost_Infrastructure_Severity"
        self.model_version = "2.0.0"
        self.model_path = Path(
            model_path or settings.XGBOOST_MODEL_PATH or (Path(settings.MODELS_DIR) / "xgboost_severity.json")
        )
        self.metrics_path = self.model_path.parent / "xgboost_severity_metrics.json"
        self.model = None
        self.feature_order = list(XGBOOST_FEATURE_ORDER)
        self.evaluation_metrics: Dict[str, Any] = {}
        self.feature_importances: Dict[str, float] = {}
        self._is_loaded = False
        self.is_mock = False
        self.feature_extractor = FeatureExtractor()

    def load(self, model_path: Optional[str] = None) -> bool:
        if model_path:
            self.model_path = Path(model_path)

        if not self.model_path.exists():
            logger.info(
                f"[DEVELOPMENT ONLY] XGBoost model file missing at {self.model_path}. Using fallback risk evaluation adapter."
            )
            self._is_loaded = True
            self.is_mock = True
            return True

        try:
            import xgboost as xgb

            booster = xgb.Booster()
            booster.load_model(str(self.model_path))
            self.model = booster
            if booster.feature_names:
                self.feature_order = list(booster.feature_names)

            if self.metrics_path.exists():
                try:
                    meta = json.loads(self.metrics_path.read_text())
                    self.model_version = meta.get("model_version", self.model_version)
                    self.evaluation_metrics = meta.get("metrics", {})
                    self.feature_importances = meta.get("feature_importances", {})
                except Exception:
                    pass

            self._is_loaded = True
            self.is_mock = False
            logger.info(f"Successfully loaded XGBoost severity model v{self.model_version} from {self.model_path}")
            return True
        except Exception as e:
            logger.warning(f"Failed to load XGBoost model ({e}). Using development fallback adapter.")
            self._is_loaded = True
            self.is_mock = True
            return True

    def _build_feature_row(self, feature_vector: Dict[str, Any]) -> np.ndarray:
        total_defects = float(feature_vector.get("total_defects", 0))
        defaults = {
            "total_defects": total_defects,
            "max_confidence": float(feature_vector.get("max_confidence", feature_vector.get("avg_confidence", 0.0))),
            "avg_confidence": float(feature_vector.get("avg_confidence", 0.0)),
            "highest_defect_weight": float(feature_vector.get("highest_defect_weight", 0.0 if total_defects == 0 else 1.5)),
            "total_defect_area_sq_m": float(feature_vector.get("total_defect_area_sq_m", 0.0)),
            "segmentation_damaged_area": float(feature_vector.get("segmentation_damaged_area", 0.0)),
            "segmentation_crack_area": float(feature_vector.get("segmentation_crack_area", 0.0)),
            "segmentation_damage_ratio": float(feature_vector.get("segmentation_damage_ratio", 0.0)),
            "crack_length": float(feature_vector.get("crack_length", 0.0)),
            "crack_width": float(feature_vector.get("crack_width", 0.0)),
            "pothole_depth": float(feature_vector.get("pothole_depth", 0.0)),
            "infrastructure_weight": float(feature_vector.get("infrastructure_weight", 1.0)),
            "traffic_multiplier": float(feature_vector.get("traffic_multiplier", 1.25)),
            "asset_age_years": float(feature_vector.get("asset_age_years", 5.0)),
            "historical_defects_count": float(feature_vector.get("historical_defects_count", 0)),
            "rainfall_mm": float(feature_vector.get("rainfall_mm", 40.0)),
            "temperature_c": float(feature_vector.get("temperature_c", 27.0)),
        }
        row = [defaults.get(col, 0.0) for col in self.feature_order]
        return np.array([row], dtype=np.float32)

    def predict_severity(self, feature_vector: Dict[str, Any]) -> Dict[str, Any]:
        start_time = time.perf_counter()

        total_defects = int(feature_vector.get("total_defects", 0))
        highest_weight = float(feature_vector.get("highest_defect_weight", 0.0 if total_defects == 0 else 1.5))
        avg_conf = float(feature_vector.get("avg_confidence", 0.0))
        total_area = float(feature_vector.get("total_defect_area_sq_m", 0.0))
        seg_ratio = float(feature_vector.get("segmentation_damage_ratio", 0.0))
        infra_weight = float(feature_vector.get("infrastructure_weight", 1.0))
        traffic_mult = float(feature_vector.get("traffic_multiplier", 1.25))
        age = float(feature_vector.get("asset_age_years", 5.0))

        if total_defects == 0 and seg_ratio < 0.008:
            risk_score = 0.0
        elif not self.is_mock and self.model is not None:
            try:
                import xgboost as xgb

                raw_features = self._build_feature_row(feature_vector)
                dmatrix = xgb.DMatrix(raw_features, feature_names=self.feature_order)
                raw_prediction = float(self.model.predict(dmatrix)[0])
                risk_score = round(min(100.0, max(0.0, raw_prediction)), 2)
            except Exception as e:
                logger.error(f"Error during XGBoost inference ({e}), falling back to deterministic risk scoring.")
                risk_score = self._compute_deterministic_score(
                    total_defects, highest_weight, avg_conf, total_area, infra_weight, traffic_mult, age
                )
        else:
            risk_score = self._compute_deterministic_score(
                total_defects, highest_weight, avg_conf, total_area, infra_weight, traffic_mult, age
            )

        if risk_score >= 75.0:
            severity_level = "CRITICAL"
        elif risk_score >= 50.0:
            severity_level = "HIGH"
        elif risk_score >= 25.0:
            severity_level = "MEDIUM"
        else:
            severity_level = "LOW"

        elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

        return {
            "model_name": self.model_name,
            "model_version": self.model_version,
            "is_development_mock": self.is_mock,
            "inference_time_ms": elapsed_ms,
            "severity_level": severity_level,
            "risk_score": risk_score,
            "details": {
                "total_defects": total_defects,
                "infrastructure_type": feature_vector.get("infrastructure_type"),
                "traffic_level": feature_vector.get("traffic_level"),
                "highest_defect_weight": highest_weight,
                "asset_age_years": age,
                "segmentation_damage_ratio": seg_ratio,
                "model_metrics": self.evaluation_metrics,
                "top_risk_drivers": list(self.feature_importances.keys())[:4],
            },
        }

    def _compute_deterministic_score(
        self,
        total_defects: int,
        highest_weight: float,
        avg_conf: float,
        total_area: float,
        infra_weight: float,
        traffic_mult: float,
        age: float,
    ) -> float:
        if total_defects == 0:
            return 0.0

        base_score = highest_weight * avg_conf * 15.0
        defect_multiplier = 1.0 + (total_defects * 0.25)
        area_multiplier = 1.0 + min(2.0, total_area * 1.5)
        age_multiplier = 1.0 + min(0.5, age / 20.0)

        total_score = base_score * defect_multiplier * area_multiplier * infra_weight * traffic_mult * age_multiplier
        return round(min(100.0, max(0.0, total_score)), 2)

    def validate(self) -> bool:
        return self._is_loaded

    def unload(self) -> None:
        self.model = None
        self._is_loaded = False
