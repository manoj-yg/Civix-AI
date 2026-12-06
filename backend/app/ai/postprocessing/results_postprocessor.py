import time
import logging
from typing import Dict, Any, List, Optional
import numpy as np
import cv2

logger = logging.getLogger("civix_backend")


class ResultsPostprocessor:
    """
    Postprocessing & Standardization Layer for AI Output Structuring.
    Draws accurate RGB bounding boxes, pixel-level segmentation mask overlays,
    defect tags, and asset-aware HUD indicators.
    """

    def standardize_detection_output(
        self,
        raw_detections: List[Dict[str, Any]],
        model_name: str,
        model_version: str,
        inference_time_ms: float,
    ) -> Dict[str, Any]:
        start_time = time.perf_counter()

        formatted_detections = []
        for d in raw_detections:
            bbox = d.get("bbox", {})
            if isinstance(bbox, (list, tuple)) and len(bbox) == 4:
                bbox_dict = {
                    "x1": float(bbox[0]),
                    "y1": float(bbox[1]),
                    "x2": float(bbox[2]),
                    "y2": float(bbox[3]),
                }
            elif isinstance(bbox, dict):
                bbox_dict = {
                    "x1": float(bbox.get("x1", 0.0)),
                    "y1": float(bbox.get("y1", 0.0)),
                    "x2": float(bbox.get("x2", 0.0)),
                    "y2": float(bbox.get("y2", 0.0)),  # Fixed: previously copied x2
                }
            else:
                bbox_dict = {"x1": 0.0, "y1": 0.0, "x2": 0.0, "y2": 0.0}

            formatted_detections.append({
                "class_name": d.get("class_name", "Unknown"),
                "confidence": round(float(d.get("confidence", 0.0)), 4),
                "bbox": bbox_dict,
                "segmentation": d.get("segmentation"),
                "area_sq_m": d.get("area_sq_m"),
                "source_model": d.get("source_model"),
            })

        postproc_time_ms = round((time.perf_counter() - start_time) * 1000, 2)

        return {
            "model_name": model_name,
            "model_version": model_version,
            "inference_time_ms": inference_time_ms,
            "postprocessing_time_ms": postproc_time_ms,
            "detections": formatted_detections,
        }

    def annotate_image(
        self,
        image_np: np.ndarray,
        detections: List[Dict[str, Any]],
        location_text: Optional[str] = None,
        segmentation_mask: Optional[np.ndarray] = None,
        infrastructure_type: str = "ROAD",
    ) -> np.ndarray:
        """
        Draws high-visibility RGB bounding boxes, pixel-accurate segmentation mask overlays,
        defect badges, and HUD watermarks onto an RGB numpy image.
        """
        annotated = image_np.copy()
        h, w = annotated.shape[:2]

        # RGB colors (pipeline images are RGB)
        RED_RGB = (239, 68, 68)
        AMBER_RGB = (250, 204, 21)
        EMERALD_RGB = (16, 185, 129)
        MASK_TINT_RGB = (249, 115, 22)  # Translucent vivid orange for pixel segmentation mask

        # 1. Blend pixel-level U-Net / instance segmentation mask if present
        if segmentation_mask is not None and segmentation_mask.size > 0:
            mask_resized = (
                cv2.resize(segmentation_mask.astype(np.uint8), (w, h), interpolation=cv2.INTER_NEAREST)
                if segmentation_mask.shape[:2] != (h, w)
                else segmentation_mask.astype(np.uint8)
            )
            mask_bool = mask_resized > 0
            if np.any(mask_bool):
                tint_layer = annotated.copy()
                tint_layer[mask_bool] = MASK_TINT_RGB
                annotated = cv2.addWeighted(tint_layer, 0.35, annotated, 0.65, 0)

        overlay = annotated.copy()

        for det in detections:
            bbox = det.get("bbox")
            if isinstance(bbox, dict):
                x1, y1 = int(bbox.get("x1", 0)), int(bbox.get("y1", 0))
                x2, y2 = int(bbox.get("x2", w)), int(bbox.get("y2", h))
            elif isinstance(bbox, (list, tuple)) and len(bbox) == 4:
                x1, y1, x2, y2 = [int(v) for v in bbox]
            else:
                continue

            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(w - 1, x2), min(h - 1, y2)
            if x2 <= x1 or y2 <= y1:
                continue

            class_name = str(det.get("class_name", "Defect"))
            conf_pct = int(float(det.get("confidence", 0.85)) * 100)
            label = f" {class_name} ({conf_pct}%) "

            cv2.rectangle(overlay, (x1, y1), (x2, y2), RED_RGB, -1)
            cv2.rectangle(annotated, (x1, y1), (x2, y2), RED_RGB, 3)

            corner_len = min(20, (x2 - x1) // 3, (y2 - y1) // 3)
            if corner_len > 4:
                cv2.line(annotated, (x1, y1), (x1 + corner_len, y1), AMBER_RGB, 4)
                cv2.line(annotated, (x1, y1), (x1, y1 + corner_len), AMBER_RGB, 4)
                cv2.line(annotated, (x2, y1), (x2 - corner_len, y1), AMBER_RGB, 4)
                cv2.line(annotated, (x2, y1), (x2, y1 + corner_len), AMBER_RGB, 4)
                cv2.line(annotated, (x1, y2), (x1 + corner_len, y2), AMBER_RGB, 4)
                cv2.line(annotated, (x1, y2), (x1, y2 - corner_len), AMBER_RGB, 4)
                cv2.line(annotated, (x2, y2), (x2 - corner_len, y2), AMBER_RGB, 4)
                cv2.line(annotated, (x2, y2), (x2, y2 - corner_len), AMBER_RGB, 4)

            font_scale = 0.55
            font_thickness = 2
            (text_w, text_h), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, font_scale, font_thickness)

            banner_y1 = max(0, y1 - text_h - 10)
            banner_y2 = max(text_h + 10, y1)
            banner_x2 = min(w - 1, x1 + text_w + 10)

            cv2.rectangle(annotated, (x1, banner_y1), (banner_x2, banner_y2), RED_RGB, -1)
            cv2.putText(
                annotated,
                label,
                (x1 + 4, banner_y2 - 6),
                cv2.FONT_HERSHEY_SIMPLEX,
                font_scale,
                (255, 255, 255),
                font_thickness,
                cv2.LINE_AA,
            )

        cv2.addWeighted(overlay, 0.16, annotated, 0.84, 0, annotated)

        asset_tag = str(infrastructure_type or "ROAD").upper()
        hud_label = (
            f" CIVIX-AI [{asset_tag}]: {len(detections)} DEFECT(S) DETECTED "
            if detections
            else f" CIVIX-AI [{asset_tag}]: SURFACE CLEAR "
        )
        hud_color = EMERALD_RGB if not detections else AMBER_RGB
        (hw, hh), _ = cv2.getTextSize(hud_label, cv2.FONT_HERSHEY_SIMPLEX, 0.45, 1)
        cv2.rectangle(annotated, (10, 10), (10 + hw + 10, 10 + hh + 12), (15, 23, 42), -1)
        cv2.putText(annotated, hud_label, (15, 10 + hh + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.45, hud_color, 1, cv2.LINE_AA)

        if location_text:
            loc_str = f" {location_text[:50]} "
            (lw, lh), _ = cv2.getTextSize(loc_str, cv2.FONT_HERSHEY_SIMPLEX, 0.40, 1)
            cv2.rectangle(annotated, (10, h - lh - 20), (10 + lw + 10, h - 8), (15, 23, 42), -1)
            cv2.putText(annotated, loc_str, (15, h - 12), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 255, 255), 1, cv2.LINE_AA)

        return annotated
