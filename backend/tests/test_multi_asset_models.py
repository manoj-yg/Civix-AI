import io
from pathlib import Path
import numpy as np
import pytest
from PIL import Image

from app.core.config import ROOT_DIR, settings
from app.ai.pipelines.unified_pipeline import get_unified_pipeline
from app.ai.segmentation.unet_adapter import UNetSegmentationAdapter
from app.ai.severity.xgboost_adapter import XGBoostSeverityAdapter
from app.ai.prediction.lstm_adapter import LSTMPredictionAdapter
from app.services.budget_service import get_budget_service


def test_real_weights_loaded_no_mocks():
    """Verify U-Net, XGBoost, and LSTM all load real trained model weights (is_mock=False)."""
    pipeline = get_unified_pipeline()

    assert pipeline.yolo_model.model is not None, "Road YOLO model must be loaded"
    assert pipeline.unet_model.is_mock is False, "U-Net must load real TorchScript weights"
    assert pipeline.unet_model.model is not None
    assert pipeline.severity_model.is_mock is False, "XGBoost must load real Booster JSON"
    assert pipeline.severity_model.model is not None
    assert pipeline.prediction_model.is_mock is False, "LSTM must load real TorchScript weights"
    assert pipeline.prediction_model.model is not None


@pytest.mark.parametrize("asset_type", ["ROAD", "BRIDGE", "FLYOVER", "STREETLIGHT", "FOOTPATH"])
def test_all_five_asset_pipelines_execute_cleanly(asset_type):
    """Verify every infrastructure asset pipeline routes to its dedicated models without error."""
    pipeline = get_unified_pipeline()
    clean_img = Image.new("RGB", (640, 640), color=(145, 145, 145))

    result, annotated_np = pipeline.process_inspection(
        image_input=clean_img,
        confidence=0.35,
        infrastructure_type=asset_type,
        gis_context={"address": f"Test {asset_type} Corridor, Bengaluru", "ward": "Ward 100"},
    )

    assert result["infrastructure_type"] == asset_type
    assert isinstance(annotated_np, np.ndarray)
    assert annotated_np.shape == (640, 640, 3)

    # Clean blank image must NOT trigger fake fallback potholes
    assert len(result["detection"]["detections"]) == 0
    assert result["severity_assessment"]["is_development_mock"] is False
    assert result["severity_assessment"]["risk_score"] == 0.0
    assert result["severity_assessment"]["severity_level"] == "LOW"
    assert result["predictive_maintenance"]["is_development_mock"] is False
    assert result["segmentation"]["is_development_mock"] is False
    assert len(result["models_executed"]["detection"]) >= 1


def test_real_concrete_crack_image_bridge_and_unet():
    """Verify real crack/spalling test image triggers real detections, U-Net pixels, XGBoost risk & LSTM forecast."""
    test_dir = Path(ROOT_DIR) / "training" / "dataset" / "crack_seg" / "test"
    imgs = sorted(test_dir.glob("*.jpg"))
    if not imgs:
        pytest.skip("Test crack images not present")

    sample_img = Image.open(imgs[0]).convert("RGB")
    pipeline = get_unified_pipeline()

    result, annotated_np = pipeline.process_inspection(
        image_input=sample_img,
        confidence=0.30,
        infrastructure_type="BRIDGE",
        gis_context={"address": "Hebbal Bridge Deck", "ward": "North Zone"},
    )

    assert result["infrastructure_type"] == "BRIDGE"
    assert result["segmentation"]["pixel_statistics"]["damaged_pixels"] > 0
    assert result["segmentation"]["damaged_area"] > 0.0
    assert result["severity_assessment"]["risk_score"] > 10.0
    assert result["predictive_maintenance"]["estimated_days_to_critical"] >= 7
    rec_text = result["recommendation"]["recommended_action"].lower()
    assert any(k in rec_text for k in ("bridge", "structural", "concrete"))


def test_xgboost_severity_monotonicity_across_assets():
    """Verify real XGBoost model ranks severe bridge exposed-rebar higher than minor footpath wear."""
    xgb_adapter = XGBoostSeverityAdapter()
    xgb_adapter.load()
    assert xgb_adapter.is_mock is False

    minor_footpath = xgb_adapter.predict_severity({
        "total_defects": 1,
        "max_confidence": 0.55,
        "avg_confidence": 0.55,
        "highest_defect_weight": 1.5,
        "total_defect_area_sq_m": 0.08,
        "segmentation_damaged_area": 0.06,
        "segmentation_crack_area": 0.02,
        "segmentation_damage_ratio": 0.03,
        "infrastructure_weight": 0.8,
        "traffic_multiplier": 1.0,
        "asset_age_years": 3.0,
        "historical_defects_count": 0,
        "rainfall_mm": 20.0,
        "temperature_c": 25.0,
        "infrastructure_type": "FOOTPATH",
        "traffic_level": "LOW",
    })

    severe_bridge = xgb_adapter.predict_severity({
        "total_defects": 5,
        "max_confidence": 0.94,
        "avg_confidence": 0.89,
        "highest_defect_weight": 4.5,
        "total_defect_area_sq_m": 1.25,
        "segmentation_damaged_area": 0.95,
        "segmentation_crack_area": 0.45,
        "segmentation_damage_ratio": 0.47,
        "infrastructure_weight": 1.5,
        "traffic_multiplier": 1.5,
        "asset_age_years": 28.0,
        "historical_defects_count": 7,
        "rainfall_mm": 220.0,
        "temperature_c": 32.0,
        "infrastructure_type": "BRIDGE",
        "traffic_level": "HIGH",
    })

    assert severe_bridge["risk_score"] > minor_footpath["risk_score"] + 25.0
    assert severe_bridge["severity_level"] in ("HIGH", "CRITICAL")


def test_lstm_forecasting_monotonicity():
    """Verify real LSTM model forecasts higher escalation risk & shorter RUL for deteriorating high-risk assets."""
    lstm = LSTMPredictionAdapter()
    lstm.load()
    assert lstm.is_mock is False

    healthy = lstm.predict_maintenance(
        historical_records=[{"risk_score": 8.0}, {"risk_score": 10.0}],
        current_severity={"risk_score": 12.0},
        asset_info={"infrastructure_type": "FOOTPATH", "asset_age_years": 2, "traffic_level": "LOW"},
    )
    failing = lstm.predict_maintenance(
        historical_records=[{"risk_score": 45.0}, {"risk_score": 60.0}, {"risk_score": 72.0}],
        current_severity={"risk_score": 82.0},
        asset_info={"infrastructure_type": "BRIDGE", "asset_age_years": 25, "traffic_level": "HIGH"},
    )

    assert failing["deterioration_probability"] > healthy["deterioration_probability"]
    assert failing["estimated_days_to_critical"] < healthy["estimated_days_to_critical"]
    assert failing["predicted_future_severity"] == "CRITICAL"


def test_budget_service_asset_specific_formulas():
    """Verify all 5 asset types invoke their distinct civil engineering repair formulas."""
    svc = get_budget_service()
    road = svc.estimate_defect_budget("ROAD", "Potholes", 0.5, "HIGH", 72.0)
    bridge = svc.estimate_defect_budget("BRIDGE", "Spalling", 0.5, "HIGH", 72.0)
    streetlight = svc.estimate_defect_budget("STREETLIGHT", "Broken Lamp", 0.5, "HIGH", 72.0)
    footpath = svc.estimate_defect_budget("FOOTPATH", "Missing Tile", 0.5, "HIGH", 72.0)

    assert "Asphalt" in road["bill_of_quantities"]["required_material_quantity"]
    assert "Polymer Mastic" in bridge["bill_of_quantities"]["required_material_quantity"]
    assert "Luminaire" in streetlight["bill_of_quantities"]["required_material_quantity"]
    assert "Paver Blocks" in footpath["bill_of_quantities"]["required_material_quantity"]
    assert bridge["total_budget_inr"] > road["total_budget_inr"]


def test_admin_ai_metrics_and_operations_endpoints(client):
    """Verify live AI metrics, predictive forecasts, defects, and maintenance endpoints."""
    ai_resp = client.get("/api/v1/admin/ai-metrics")
    assert ai_resp.status_code == 200
    ai_data = ai_resp.json()["data"]
    assert ai_data["production_weights_ready"] >= 8
    assert set(ai_data["supported_assets"]) == {"ROAD", "BRIDGE", "FLYOVER", "STREETLIGHT", "FOOTPATH"}

    pred_resp = client.get("/api/v1/admin/predictive-forecasts")
    assert pred_resp.status_code == 200

    def_resp = client.get("/api/v1/defects")
    assert def_resp.status_code == 200

    maint_resp = client.get("/api/v1/maintenance")
    assert maint_resp.status_code == 200

