import json
import time
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
import numpy as np

from app.core.config import settings
from app.ai.prediction.base import PredictionModel

logger = logging.getLogger("civix_backend")

SEQ_LEN = 8
NUM_FEATURES = 6

INFRA_WEIGHTS = {
    "BRIDGE": 1.5,
    "FLYOVER": 1.4,
    "ROAD": 1.0,
    "STREETLIGHT": 0.9,
    "FOOTPATH": 0.8,
}

TRAFFIC_MULTIPLIERS = {
    "LOW": 1.0,
    "MEDIUM": 1.25,
    "HIGH": 1.5,
    "HEAVY": 1.5,
}


class LSTMPredictionAdapter(PredictionModel):
    """
    Production PyTorch 2-Layer LSTM + Temporal Attention Adapter for Time-Series Infrastructure
    Deterioration & Predictive Maintenance Forecasting.
    Loads TorchScript model (models/lstm_maintenance.pt) and predicts:
      - deterioration_probability (90-day escalation probability)
      - projected_risk_score (90-day forecasted score)
      - estimated_days_to_critical (Remaining Useful Life)
      - estimated_maintenance_window & predicted_future_severity
    """

    def __init__(self, model_path: Optional[str] = None):
        self.model_name = "LSTM_Predictive_Maintenance"
        self.model_version = "2.0.0"
        self.model_path = Path(
            model_path or settings.LSTM_MODEL_PATH or (Path(settings.MODELS_DIR) / "lstm_maintenance.pt")
        )
        self.metrics_path = self.model_path.parent / "lstm_maintenance_metrics.json"
        self.model = None
        self.evaluation_metrics: Dict[str, Any] = {}
        self._is_loaded = False
        self.is_mock = False

    def load(self, model_path: Optional[str] = None) -> bool:
        if model_path:
            self.model_path = Path(model_path)

        if not self.model_path.exists():
            logger.info(
                f"[DEVELOPMENT ONLY] LSTM model weights missing at {self.model_path}. Using fallback degradation predictor."
            )
            self._is_loaded = True
            self.is_mock = True
            return True

        try:
            import torch

            self.model = torch.jit.load(str(self.model_path), map_location="cpu")
            self.model.eval()
            if self.metrics_path.exists():
                try:
                    meta = json.loads(self.metrics_path.read_text())
                    self.model_version = meta.get("model_version", self.model_version)
                    self.evaluation_metrics = meta.get("metrics", {})
                except Exception:
                    pass
            self._is_loaded = True
            self.is_mock = False
            logger.info(f"Loaded LSTM prediction model v{self.model_version} from {self.model_path}")
            return True
        except Exception as e:
            logger.warning(f"Could not load PyTorch Script LSTM model ({e}). Reverting to development fallback adapter.")
            self._is_loaded = True
            self.is_mock = True
            return True

    def _normalize_score_100(self, raw_val: Any) -> float:
        val = float(raw_val or 0.0)
        # Normalize 0-10 scores to 0-100 if needed
        if 0.0 < val <= 10.0:
            return val * 10.0
        return min(100.0, max(0.0, val))

    def _build_sequence_tensor(
        self,
        historical_records: List[Dict[str, Any]],
        current_score: float,
        asset_age: float,
        traffic_mult: float,
        infra_weight: float,
        rainfall_mm: float,
    ) -> np.ndarray:
        """Builds [1, SEQ_LEN=8, 6] chronological sequence matching training feature contract."""
        steps: List[List[float]] = []

        # Take up to SEQ_LEN - 1 historical entries
        hist_slice = (historical_records or [])[-(SEQ_LEN - 1) :]
        n_hist = len(hist_slice)
        for idx, rec in enumerate(hist_slice):
            raw_s = rec.get("risk_score", rec.get("severity_score", rec.get("overall_score", current_score)))
            s_100 = self._normalize_score_100(raw_s)
            delta_d = float(rec.get("delta_days", 30.0 if idx > 0 else 0.0))
            rec_age = max(0.2, asset_age - (n_hist - idx) * (delta_d / 365.0))
            rec_rain = float(rec.get("rainfall_mm", rainfall_mm))
            steps.append([
                s_100 / 100.0,
                min(1.0, rec_age / 50.0),
                traffic_mult / 1.5,
                infra_weight / 1.5,
                min(1.0, rec_rain / 300.0),
                min(1.0, delta_d / 180.0),
            ])

        # Append current inspection state as final timestep
        current_delta = 30.0 if len(steps) > 0 else 0.0
        steps.append([
            current_score / 100.0,
            min(1.0, asset_age / 50.0),
            traffic_mult / 1.5,
            infra_weight / 1.5,
            min(1.0, rainfall_mm / 300.0),
            min(1.0, current_delta / 180.0),
        ])

        # Left-pad cold-start sequences with first observation (zero delta_days)
        pad_count = SEQ_LEN - len(steps)
        if pad_count > 0:
            first_pad = list(steps[0])
            first_pad[5] = 0.0
            steps = [list(first_pad) for _ in range(pad_count)] + steps

        return np.array([steps], dtype=np.float32)

    def predict_maintenance(
        self,
        historical_records: List[Dict[str, Any]],
        current_severity: Dict[str, Any],
        asset_info: Dict[str, Any],
    ) -> Dict[str, Any]:
        start_time = time.perf_counter()

        raw_current = current_severity.get("risk_score", current_severity.get("overall_score", 0.0))
        current_score = self._normalize_score_100(raw_current)

        infra_type = str(asset_info.get("infrastructure_type", "ROAD")).upper()
        infra_weight = INFRA_WEIGHTS.get(infra_type, 1.0)
        traffic_level = str(asset_info.get("traffic_level", "MEDIUM")).upper()
        traffic_mult = TRAFFIC_MULTIPLIERS.get(traffic_level, 1.25)
        asset_age = float(asset_info.get("asset_age_years", asset_info.get("age", 5.0)))
        rainfall_mm = float(asset_info.get("rainfall_mm", 85.0))

        num_past_records = len(historical_records or [])
        historical_avg_score = 0.0
        if num_past_records > 0:
            scores = [
                self._normalize_score_100(r.get("risk_score", r.get("severity_score", r.get("overall_score", 0.0))))
                for r in historical_records
            ]
            historical_avg_score = sum(scores) / num_past_records

        if not self.is_mock and self.model is not None:
            try:
                import torch

                seq_np = self._build_sequence_tensor(
                    historical_records or [], current_score, asset_age, traffic_mult, infra_weight, rainfall_mm
                )
                with torch.no_grad():
                    out = self.model(torch.from_numpy(seq_np)).cpu().numpy()[0]

                deterioration_probability = round(float(np.clip(out[0], 0.01, 0.99)), 4)
                projected_score = round(float(np.clip(out[1] * 100.0, current_score * 0.9, 100.0)), 2)
                days_to_critical = int(round(float(np.clip(out[2] * 365.0, 7.0, 365.0))))
            except Exception as e:
                logger.warning(f"LSTM inference error ({e}), falling back to analytical curve.")
                deterioration_probability, projected_score, days_to_critical = self._fallback_forecast(
                    current_score, asset_age, traffic_level
                )
        else:
            deterioration_probability, projected_score, days_to_critical = self._fallback_forecast(
                current_score, asset_age, traffic_level
            )

        if projected_score >= 75.0 or days_to_critical <= 14:
            predicted_future_severity = "CRITICAL"
            maintenance_days = "7-14 days"
        elif projected_score >= 50.0 or days_to_critical <= 45:
            predicted_future_severity = "HIGH"
            maintenance_days = "15-30 days"
        elif projected_score >= 25.0 or days_to_critical <= 120:
            predicted_future_severity = "MEDIUM"
            maintenance_days = "30-90 days"
        else:
            predicted_future_severity = "LOW"
            maintenance_days = "90-180 days"

        elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

        return {
            "model_name": self.model_name,
            "model_version": self.model_version,
            "is_development_mock": self.is_mock,
            "inference_time_ms": elapsed_ms,
            "deterioration_probability": deterioration_probability,
            "predicted_future_severity": predicted_future_severity,
            "estimated_maintenance_window": maintenance_days,
            "estimated_days_to_critical": days_to_critical,
            "details": {
                "current_risk_score": round(current_score, 2),
                "projected_risk_score": round(projected_score, 2),
                "estimated_days_to_critical": days_to_critical,
                "historical_inspections_count": num_past_records,
                "historical_avg_severity": round(historical_avg_score, 2),
                "infrastructure_type": infra_type,
                "model_metrics": self.evaluation_metrics,
            },
        }

    def _fallback_forecast(self, current_score: float, asset_age: float, traffic_level: str):
        base_prob = min(0.95, (current_score / 100.0) * 0.7 + (asset_age / 30.0) * 0.2)
        if traffic_level in ("HIGH", "HEAVY"):
            base_prob = min(0.99, base_prob + 0.1)
        projected = min(100.0, current_score * (1.0 + base_prob * 0.35))
        days = int(max(7, round(365 * (1.0 - base_prob))))
        return round(base_prob, 4), round(projected, 2), days

    def validate(self) -> bool:
        return self._is_loaded

    def unload(self) -> None:
        self.model = None
        self._is_loaded = False
