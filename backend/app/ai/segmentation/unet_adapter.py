import json
import time
import logging
from pathlib import Path
from typing import Dict, Any, List, Optional
import cv2
import numpy as np
from PIL import Image

from app.core.config import settings
from app.ai.segmentation.base import SegmentationModel

logger = logging.getLogger("civix_backend")


class UNetSegmentationAdapter(SegmentationModel):
    """
    Production U-Net Model Adapter for Fine-Grained Pixel-Level Defect & Crack Segmentation.
    Runs real TorchScript ResNet18-UNet (models/UNet_Defect_Segmentation.pth) and fuses
    pixel crack masks with instance segmentation masks from YOLO-Seg / YOLOE-Seg models.
    """

    def __init__(self, model_path: Optional[str] = None):
        self.model_name = "UNet_Defect_Segmentation"
        self.model_version = "2.0.0"
        self.model_path = Path(
            model_path or settings.UNET_MODEL_PATH or (Path(settings.MODELS_DIR) / "UNet_Defect_Segmentation.pth")
        )
        self.metrics_path = self.model_path.parent / "unet_segmentation_metrics.json"
        self.model = None
        self.input_size = 256
        self.threshold = 0.50
        self.evaluation_metrics: Dict[str, Any] = {}
        self._is_loaded = False
        self.is_mock = False

    def load(self, model_path: Optional[str] = None) -> bool:
        if model_path:
            self.model_path = Path(model_path)

        if not self.model_path.exists():
            logger.info(
                f"[DEVELOPMENT ONLY] U-Net model file not found at {self.model_path}. Operating in fallback segmentation mode."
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
                    self.input_size = int(meta.get("input_size", 256))
                    self.threshold = float(meta.get("recommended_threshold", 0.50))
                    self.evaluation_metrics = meta.get("metrics", {})
                except Exception:
                    pass
            self._is_loaded = True
            self.is_mock = False
            logger.info(
                f"Loaded U-Net segmentation model v{self.model_version} from {self.model_path} "
                f"(input={self.input_size}, threshold={self.threshold})"
            )
            return True
        except Exception as e:
            logger.warning(f"Could not load TorchScript U-Net model ({e}). Reverting to fallback adapter.")
            self._is_loaded = True
            self.is_mock = True
            return True

    def predict(
        self,
        image: Any,
        detections: Optional[List[Dict[str, Any]]] = None,
        instance_mask: Optional[np.ndarray] = None,
        infrastructure_type: str = "ROAD",
    ) -> Dict[str, Any]:
        start_time = time.perf_counter()

        if isinstance(image, np.ndarray):
            img_np = image
        elif isinstance(image, Image.Image):
            img_np = np.array(image.convert("RGB"))
        else:
            raise ValueError("Unsupported image type for U-Net segmentation")

        height, width = img_np.shape[:2]
        total_pixels = max(1, height * width)
        frame_area_sq_m = 2.0  # Standardized camera field-of-view baseline

        unet_crack_mask = np.zeros((height, width), dtype=np.uint8)
        unet_max_prob = 0.0

        # 1. Real PyTorch U-Net forward pass for pixel-level surface crack/spalling segmentation
        asset_upper = str(infrastructure_type or "ROAD").upper()
        run_surface_unet = (not self.is_mock) and (self.model is not None) and (asset_upper != "STREETLIGHT")
        if run_surface_unet:
            try:
                import torch

                resized = cv2.resize(img_np, (self.input_size, self.input_size), interpolation=cv2.INTER_AREA)
                tensor = torch.from_numpy(resized).permute(2, 0, 1).unsqueeze(0).float() / 255.0
                with torch.no_grad():
                    prob_map = self.model(tensor).squeeze().cpu().numpy()

                unet_max_prob = round(float(prob_map.max()), 4)
                prob_full = cv2.resize(prob_map.astype(np.float32), (width, height), interpolation=cv2.INTER_LINEAR)
                unet_crack_mask = (prob_full >= self.threshold).astype(np.uint8)
            except Exception as e:
                logger.warning(f"U-Net forward pass error ({e}); using instance/bbox masks.")

        # 2. Fuse with instance segmentation masks from YOLO-Seg / YOLOE-Seg when available
        combined_damage_mask = unet_crack_mask.copy()
        if instance_mask is not None:
            im_resized = (
                cv2.resize(instance_mask.astype(np.uint8), (width, height), interpolation=cv2.INTER_NEAREST)
                if instance_mask.shape[:2] != (height, width)
                else instance_mask.astype(np.uint8)
            )
            combined_damage_mask = np.maximum(combined_damage_mask, (im_resized > 0).astype(np.uint8))

        # 3. For bounding-box-only detections (without pixel masks), fuse clipped ROI ellipses
        bbox_mask = np.zeros((height, width), dtype=np.uint8)
        if detections:
            for det in detections:
                seg_meta = det.get("segmentation")
                if isinstance(seg_meta, dict) and seg_meta.get("has_mask"):
                    continue  # Already represented in instance_mask
                bbox = det.get("bbox")
                if isinstance(bbox, dict):
                    x1, y1 = int(bbox.get("x1", 0)), int(bbox.get("y1", 0))
                    x2, y2 = int(bbox.get("x2", 0)), int(bbox.get("y2", 0))
                elif isinstance(bbox, (list, tuple)) and len(bbox) == 4:
                    x1, y1, x2, y2 = [int(v) for v in bbox]
                else:
                    continue
                x1, y1 = max(0, x1), max(0, y1)
                x2, y2 = min(width, x2), min(height, y2)
                if x2 <= x1 or y2 <= y1:
                    continue
                cls_name = str(det.get("class_name", "")).lower()
                if "crack" in cls_name and unet_crack_mask[y1:y2, x1:x2].sum() > 20:
                    # U-Net already delineated the fine crack inside this ROI
                    continue
                cx, cy = (x1 + x2) // 2, (y1 + y2) // 2
                ax, ay = max(1, (x2 - x1) // 2), max(1, (y2 - y1) // 2)
                cv2.ellipse(bbox_mask, (cx, cy), (ax, ay), 0, 0, 360, 1, -1)

        combined_damage_mask = np.maximum(combined_damage_mask, bbox_mask)

        # Compute exact pixel statistics
        crack_pixels = int(unet_crack_mask.sum())
        damaged_pixels = int(combined_damage_mask.sum())
        crack_pixels = min(damaged_pixels, crack_pixels)

        damage_ratio = round(damaged_pixels / total_pixels, 4)
        damaged_area_sq_m = round(damage_ratio * frame_area_sq_m, 4)
        crack_area_sq_m = round((crack_pixels / total_pixels) * frame_area_sq_m, 4)

        elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)

        return {
            "model_name": self.model_name,
            "model_version": self.model_version,
            "is_development_mock": self.is_mock,
            "inference_time_ms": elapsed_ms,
            "mask": None,  # Omitted from JSON payload; full overlay mask passed via _overlay_mask
            "_overlay_mask": combined_damage_mask if damaged_pixels > 0 else None,
            "unet_max_confidence": unet_max_prob,
            "damaged_area": damaged_area_sq_m,
            "crack_area": crack_area_sq_m,
            "pixel_statistics": {
                "total_pixels": total_pixels,
                "damaged_pixels": damaged_pixels,
                "crack_pixels": crack_pixels,
                "damage_ratio": damage_ratio,
            },
            "model_metrics": self.evaluation_metrics,
        }

    def validate(self) -> bool:
        return self._is_loaded

    def unload(self) -> None:
        self.model = None
        self._is_loaded = False
