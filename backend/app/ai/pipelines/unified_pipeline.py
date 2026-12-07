import time
import logging
from typing import Dict, Any, List, Optional, Tuple
import numpy as np

from app.ai.model_registry.registry import get_model_registry, ModelRegistry
from app.ai.preprocessing.image_preprocessor import ImagePreprocessor
from app.ai.postprocessing.results_postprocessor import ResultsPostprocessor
from app.ai.detection.yolov8_adapter import YOLOv8Adapter
from app.ai.detection.multi_asset_detector import MultiAssetDetectorRouter
from app.ai.segmentation.unet_adapter import UNetSegmentationAdapter
from app.ai.severity.feature_engineering import FeatureExtractor
from app.ai.severity.xgboost_adapter import XGBoostSeverityAdapter
from app.ai.prediction.lstm_adapter import LSTMPredictionAdapter
from app.ai.recommendation.engine import RecommendationService

logger = logging.getLogger("civix_backend")


class UnifiedAIPipeline:
    """
    End-to-End Multi-Asset AI Inspection Pipeline.
    Integrates:
      1. Image Preprocessing
      2. Asset-Aware Multi-Model Vision Detection & Instance Segmentation
         (ROAD / BRIDGE / FLYOVER / STREETLIGHT / FOOTPATH)
      3. Real PyTorch ResNet18-UNet Pixel-Level Defect Segmentation + Mask Fusion
      4. 17-Feature Multimodal Civil Engineering Feature Extraction
      5. Real XGBoost Multi-Factor Severity Prediction
      6. Real 2-Layer PyTorch LSTM + Attention Degradation & RUL Forecasting
      7. Asset-Aware Civil Engineering Recommendation Synthesis
      8. RGB Bounding Box + Translucent Segmentation Mask Postprocessing
    """

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super(UnifiedAIPipeline, cls).__new__(cls)
            cls._instance._init_pipeline()
        return cls._instance

    def _init_pipeline(self):
        self.registry: ModelRegistry = get_model_registry()
        self.preprocessor = ImagePreprocessor()
        self.postprocessor = ResultsPostprocessor()
        self.feature_extractor = FeatureExtractor()

        # Primary Road YOLO adapter (exposed as self.yolo_model for health & backward compatibility)
        self.yolo_model = YOLOv8Adapter()
        self.yolo_model.load()
        self.registry.store_instance("yolo", self.yolo_model)

        # Multi-Asset Detection & Instance Segmentation Router
        self.multi_asset_router = MultiAssetDetectorRouter(road_detector=self.yolo_model)
        self.registry.store_instance("multi_asset_router", self.multi_asset_router)

        # Real PyTorch ResNet18-UNet Segmentation Adapter
        self.unet_model = UNetSegmentationAdapter()
        self.unet_model.load()
        self.registry.store_instance("unet", self.unet_model)

        # Real 17-Feature XGBoost Severity Adapter
        self.severity_model = XGBoostSeverityAdapter()
        self.severity_model.load()
        self.registry.store_instance("severity", self.severity_model)

        # Real 2-Layer PyTorch LSTM Predictive Maintenance Adapter
        self.prediction_model = LSTMPredictionAdapter()
        self.prediction_model.load()
        self.registry.store_instance("prediction", self.prediction_model)

        self.recommendation_engine = RecommendationService()
        self.registry.refresh_model_catalog()

    def process_inspection(
        self,
        image_input: Any,
        confidence: float = 0.45,
        infrastructure_type: str = "ROAD",
        gis_context: Optional[Dict[str, Any]] = None,
        asset_history: Optional[List[Dict[str, Any]]] = None,
        maintenance_history: Optional[List[Dict[str, Any]]] = None,
        run_segmentation: bool = True,
    ) -> Tuple[Dict[str, Any], np.ndarray]:
        """
        Executes the complete multi-asset AI pipeline with stage-wise failure isolation.
        Returns: (pipeline_result_dict, annotated_rgb_image_np)
        """
        pipeline_start_time = time.perf_counter()
        asset = str(infrastructure_type or "ROAD").upper()

        # 1. Preprocessing Stage
        try:
            image_np, prep_meta = self.preprocessor.prepare_image(image_input)
            preprocessing_time_ms = prep_meta.get("preprocessing_time_ms", 0.0)
        except Exception as e:
            logger.error(f"Pipeline Preprocessing Failure: {e}")
            image_np = np.zeros((640, 640, 3), dtype=np.uint8) if not isinstance(image_input, np.ndarray) else image_input
            preprocessing_time_ms = 0.0

        # 2. Multi-Asset Object Detection & Instance Segmentation Stage
        yolo_output = {
            "model_name": self.yolo_model.model_name,
            "model_version": self.yolo_model.model_version,
            "infrastructure_type": asset,
            "models_invoked": [],
            "inference_time_ms": 0.0,
            "detections": [],
        }
        instance_mask = None
        try:
            yolo_output, instance_mask = self.multi_asset_router.predict(
                image_np, infrastructure_type=asset, confidence=confidence
            )
            self.registry.record_inference_latency("detection", yolo_output.get("inference_time_ms", 0.0))
        except Exception as e:
            logger.error(f"Multi-Asset Detection Stage Failure ({asset}): {e}")

        detections = yolo_output.get("detections", [])

        # 3. U-Net Pixel-Level Segmentation & Mask Fusion Stage
        unet_output = None
        overlay_mask = instance_mask
        if run_segmentation:
            try:
                unet_raw = self.unet_model.predict(
                    image_np,
                    detections=detections,
                    instance_mask=instance_mask,
                    infrastructure_type=asset,
                )
                overlay_mask = unet_raw.pop("_overlay_mask", instance_mask)
                unet_output = unet_raw
                self.registry.record_inference_latency("segmentation", unet_output.get("inference_time_ms", 0.0))
            except Exception as e:
                logger.warning(f"U-Net Segmentation Stage Failure: {e}")
                unet_output = {
                    "model_name": self.unet_model.model_name,
                    "model_version": self.unet_model.model_version,
                    "is_development_mock": self.unet_model.is_mock,
                    "inference_time_ms": 0.0,
                    "damaged_area": 0.0,
                    "crack_area": 0.0,
                    "pixel_statistics": {
                        "total_pixels": int(image_np.shape[0] * image_np.shape[1]),
                        "damaged_pixels": 0,
                        "crack_pixels": 0,
                        "damage_ratio": 0.0,
                    },
                }

        # 4. Multimodal Feature Extraction Stage (17 features)
        try:
            feature_vector = self.feature_extractor.extract_features(
                detections=detections,
                segmentation=unet_output,
                infrastructure_type=asset,
                asset_metadata={"historical_defects_count": len(asset_history or [])},
                environmental_context=gis_context,
            )
        except Exception as e:
            logger.error(f"Feature Extraction Stage Failure: {e}")
            feature_vector = {"total_defects": len(detections), "infrastructure_type": asset}

        # 5. Real XGBoost Multi-Factor Severity Prediction Stage
        try:
            severity_output = self.severity_model.predict_severity(feature_vector)
            self.registry.record_inference_latency("severity", severity_output.get("inference_time_ms", 0.0))
        except Exception as e:
            logger.error(f"XGBoost Severity Stage Failure: {e}")
            severity_output = {
                "model_name": self.severity_model.model_name,
                "model_version": self.severity_model.model_version,
                "is_development_mock": self.severity_model.is_mock,
                "severity_level": "LOW",
                "risk_score": 0.0,
                "details": {},
            }

        # 6. Real PyTorch LSTM Predictive Maintenance Stage
        try:
            prediction_output = self.prediction_model.predict_maintenance(
                historical_records=asset_history or [],
                current_severity=severity_output,
                asset_info={
                    "infrastructure_type": asset,
                    "traffic_level": feature_vector.get("traffic_level", "MEDIUM"),
                    "asset_age_years": feature_vector.get("asset_age_years", 5.0),
                    "rainfall_mm": feature_vector.get("rainfall_mm", 85.0),
                },
            )
            self.registry.record_inference_latency("prediction", prediction_output.get("inference_time_ms", 0.0))
        except Exception as e:
            logger.warning(f"LSTM Predictive Stage Failure: {e}")
            prediction_output = {
                "model_name": self.prediction_model.model_name,
                "model_version": self.prediction_model.model_version,
                "is_development_mock": self.prediction_model.is_mock,
                "deterioration_probability": 0.0,
                "predicted_future_severity": "LOW",
                "estimated_maintenance_window": "90-180 days",
                "estimated_days_to_critical": 180,
            }

        # 7. Asset-Aware Recommendation Engine Stage
        try:
            recommendation_output = self.recommendation_engine.generate_recommendation(
                yolo_results=yolo_output,
                unet_results=unet_output,
                xgboost_results=severity_output,
                lstm_results=prediction_output,
                gis_context=gis_context,
                asset_history=asset_history,
                maintenance_history=maintenance_history,
                infrastructure_type=asset,
            )
        except Exception as e:
            logger.error(f"Recommendation Engine Failure: {e}")
            recommendation_output = {
                "infrastructure_type": asset,
                "recommended_action": "Routine quarterly inspection.",
                "priority": "LOW",
                "reason": "Default fallback recommendation.",
                "suggested_timeframe": "90 days",
            }

        # 8. Postprocessing & RGB + Segmentation Mask Annotation Stage
        try:
            loc_text = (gis_context or {}).get("address")
            annotated_np = self.postprocessor.annotate_image(
                image_np,
                detections,
                location_text=loc_text,
                segmentation_mask=overlay_mask,
                infrastructure_type=asset,
            )
            postproc_meta = self.postprocessor.standardize_detection_output(
                raw_detections=detections,
                model_name=yolo_output.get("model_name", "YOLOv8_Small_RDD"),
                model_version=yolo_output.get("model_version", "2.0.0"),
                inference_time_ms=yolo_output.get("inference_time_ms", 0.0),
            )
            postprocessing_time_ms = postproc_meta.get("postprocessing_time_ms", 0.0)
        except Exception as e:
            logger.error(f"Postprocessing Failure: {e}")
            annotated_np = image_np.copy()
            postprocessing_time_ms = 0.0

        total_pipeline_time_ms = round((time.perf_counter() - pipeline_start_time) * 1000, 2)
        self.registry.record_inference_latency("pipeline_total", total_pipeline_time_ms)

        result = {
            "pipeline_version": "2.0.0",
            "infrastructure_type": asset,
            "models_executed": {
                "detection": yolo_output.get("models_invoked", [yolo_output.get("model_name")]),
                "segmentation": unet_output.get("model_name") if unet_output else None,
                "severity": severity_output.get("model_name"),
                "prediction": prediction_output.get("model_name"),
            },
            "performance_metrics": {
                "preprocessing_time_ms": preprocessing_time_ms,
                "yolo_inference_time_ms": yolo_output.get("inference_time_ms", 0.0),
                "unet_inference_time_ms": unet_output.get("inference_time_ms", 0.0) if unet_output else 0.0,
                "xgboost_inference_time_ms": severity_output.get("inference_time_ms", 0.0),
                "lstm_inference_time_ms": prediction_output.get("inference_time_ms", 0.0),
                "postprocessing_time_ms": postprocessing_time_ms,
                "total_pipeline_time_ms": total_pipeline_time_ms,
            },
            "detection": yolo_output,
            "segmentation": unet_output,
            "severity_assessment": {
                "model_name": severity_output.get("model_name"),
                "model_version": severity_output.get("model_version"),
                "is_development_mock": severity_output.get("is_development_mock", False),
                "overall_score": round(float(severity_output.get("risk_score", 0.0)) / 10.0, 2),
                "risk_score": round(float(severity_output.get("risk_score", 0.0)), 2),
                "severity_level": severity_output.get("severity_level", "LOW"),
                "details": severity_output.get("details", {}),
            },
            "predictive_maintenance": prediction_output,
            "recommendation": recommendation_output,
        }

        return result, annotated_np


def get_unified_pipeline() -> UnifiedAIPipeline:
    return UnifiedAIPipeline()
