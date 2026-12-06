import math
import time
import logging
from collections import OrderedDict
from pathlib import Path
from typing import Dict, Any, List, Optional, Tuple
import cv2
import numpy as np
from PIL import Image

from app.core.config import settings
from app.ai.detection.yolov8_adapter import YOLOv8Adapter

logger = logging.getLogger("civix_backend")

# Non-defect classes to filter out from auxiliary detectors
CORROSION_IGNORE_CLASSES = {"car", "cars", "vehicle", "person"}

CORROSION_CLASS_MAP = {
    "rust": "Corrosion",
    "iron rust": "Corrosion",
    "copper corrosion": "Corrosion",
    "corroded-part": "Corrosion",
    "corrosion": "Corrosion",
    "mild-corrosion": "Corrosion",
    "moderate-corrosion": "Corrosion",
    "severe-corrosion": "Corrosion",
}

FOOTPATH_RDD_CLASS_MAP = {
    "Potholes": "Broken Pavement",
    "Alligator Crack": "Broken Pavement",
    "Longitudinal Crack": "Uneven Surface",
    "Transverse Crack": "Uneven Surface",
}


def _compute_iou(box_a: Dict[str, float], box_b: Dict[str, float]) -> float:
    x1 = max(box_a["x1"], box_b["x1"])
    y1 = max(box_a["y1"], box_b["y1"])
    x2 = min(box_a["x2"], box_b["x2"])
    y2 = min(box_a["y2"], box_b["y2"])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    if inter <= 0.0:
        return 0.0
    area_a = max(1e-6, (box_a["x2"] - box_a["x1"]) * (box_a["y2"] - box_a["y1"]))
    area_b = max(1e-6, (box_b["x2"] - box_b["x1"]) * (box_b["y2"] - box_b["y1"]))
    return inter / (area_a + area_b - inter)


def _deduplicate_detections(detections: List[Dict[str, Any]], iou_threshold: float = 0.55) -> List[Dict[str, Any]]:
    """Class-aware NMS across ensemble outputs so overlapping detectors do not double-count."""
    sorted_dets = sorted(detections, key=lambda d: d.get("confidence", 0.0), reverse=True)
    kept: List[Dict[str, Any]] = []
    for det in sorted_dets:
        dup = False
        for k in kept:
            same_group = (
                det["class_name"].lower() == k["class_name"].lower()
                or ("crack" in det["class_name"].lower() and "crack" in k["class_name"].lower())
            )
            if same_group and _compute_iou(det["bbox"], k["bbox"]) >= iou_threshold:
                dup = True
                break
        if not dup:
            kept.append(det)
    return kept


def _estimate_pole_tilt_angle(img_np: np.ndarray, bbox: Dict[str, float]) -> float:
    """
    Measures dominant pole deviation angle from vertical (0° = vertical, 90° = horizontal)
    inside a streetlight bounding box using Canny edges + Probabilistic Hough Line Transform.
    """
    h, w = img_np.shape[:2]
    x1 = max(0, int(bbox["x1"]))
    y1 = max(0, int(bbox["y1"]))
    x2 = min(w, int(bbox["x2"]))
    y2 = min(h, int(bbox["y2"]))
    crop = img_np[y1:y2, x1:x2]
    if crop.size == 0 or crop.shape[0] < 32 or crop.shape[1] < 12:
        return 0.0

    gray = cv2.cvtColor(crop, cv2.COLOR_RGB2GRAY) if len(crop.shape) == 3 else crop
    blurred = cv2.GaussianBlur(gray, (3, 3), 0)
    edges = cv2.Canny(blurred, 50, 150)

    min_len = max(20, int(crop.shape[0] * 0.28))
    lines = cv2.HoughLinesP(edges, 1, np.pi / 180.0, threshold=25, minLineLength=min_len, maxLineGap=15)
    if lines is None:
        return 0.0

    angles = []
    weights = []
    for line in lines:
        lx1, ly1, lx2, ly2 = line[0]
        dx = float(lx2 - lx1)
        dy = float(ly2 - ly1)
        length = math.hypot(dx, dy)
        if length < min_len:
            continue
        # Deviation from vertical (0° = straight vertical pole)
        dev_deg = abs(math.degrees(math.atan2(abs(dx), max(1e-6, abs(dy)))))
        # Ignore nearly horizontal lamp arms (> 45°)
        if dev_deg <= 45.0:
            angles.append(dev_deg)
            weights.append(length)

    if not angles:
        return 0.0
    return round(float(np.average(angles, weights=weights)), 2)


class MultiAssetDetectorRouter:
    """
    Asset-Aware Multi-Model Detection & Instance Segmentation Router.

    Routes each inspection image to specialized pretrained models based on infrastructure_type:
      - ROAD:        YOLOv8_Small_RDD.pt (+ optional yolov8s_pothole_seg.pt / yolov8s_crack_seg.pt masks)
      - BRIDGE:      yolov8s_crack_seg.pt + yolo11_corrosion_seg.pt + yoloe-11s-seg.pt (spalling/rebar)
      - FLYOVER:     yolov8s_crack_seg.pt + yolo11_corrosion_seg.pt + yoloe-11s-seg.pt (spalling/rebar)
      - STREETLIGHT: yolor_streetlights.pt (+ Hough pole-tilt analyzer) + yoloe-11s-seg.pt + corrosion check
      - FOOTPATH:    yolov8s_crack_seg.pt + YOLOv8_Small_RDD.pt + yoloe-11s-seg.pt (missing tile/obstruction)

    Uses an LRU model cache (max_aux_models=3) and precomputed YOLOE text embeddings (46 KB)
    to keep RAM bounded on 8 GB edge/desktop hosts.
    """

    def __init__(self, road_detector: Optional[YOLOv8Adapter] = None, max_aux_models: int = 3):
        self.models_dir = Path(settings.MODELS_DIR)
        self.road_detector = road_detector or YOLOv8Adapter()
        self.max_aux_models = max_aux_models
        self._aux_cache: "OrderedDict[str, Any]" = OrderedDict()
        self._yoloe_pe_cache: Optional[Dict[str, Any]] = None
        self._active_yoloe_asset: Optional[str] = None

        self.weight_paths = {
            "crack_seg": self.models_dir / "yolov8s_crack_seg.pt",
            "pothole_seg": self.models_dir / "yolov8s_pothole_seg.pt",
            "corrosion_seg": self.models_dir / "yolo11_corrosion_seg.pt",
            "streetlights": self.models_dir / "yolor_streetlights.pt",
            "yoloe_seg": self.models_dir / "yoloe-11s-seg.pt",
            "yoloe_pe": self.models_dir / "yoloe_text_pe.pt",
        }
        # Hugging Face Hub sources for weights >100MB excluded from Git
        self.hf_sources = {
            "crack_seg": ("OpenSistemas/YOLOv8-crack-seg", "yolov8s/weights/best.pt"),
            "pothole_seg": ("keremberke/yolov8s-pothole-segmentation", "best.pt"),
            "corrosion_seg": ("Decizez/yolov-corrosion-detection", "Basic_YOLO11_v1.pt"),
            "streetlights": ("cpnlab/YOLOR-Streetlights", "last.pt"),
        }

    def _ensure_weight_available(self, key: str) -> Optional[Path]:
        path = self.weight_paths.get(key)
        if not path:
            return None
        if path.exists():
            return path
        if key in self.hf_sources:
            repo_id, filename = self.hf_sources[key]
            try:
                import shutil
                from huggingface_hub import hf_hub_download

                logger.info(f"Auto-downloading missing weight '{key}' from Hugging Face ({repo_id}/{filename})...")
                path.parent.mkdir(parents=True, exist_ok=True)
                cached = hf_hub_download(repo_id=repo_id, filename=filename)
                shutil.copy2(cached, path)
                logger.info(f"Downloaded '{key}' -> {path}")
                return path
            except Exception as e:
                logger.warning(f"Could not auto-download weight '{key}' from {repo_id}: {e}")
        return path if path.exists() else None

    def get_available_models_summary(self) -> Dict[str, Dict[str, Any]]:
        summary = {
            "road_detector": {
                "path": str(self.road_detector.model_path),
                "exists": self.road_detector.model_path.exists(),
                "loaded": self.road_detector.model is not None,
                "assets": ["ROAD", "FOOTPATH"],
            }
        }
        asset_map = {
            "crack_seg": ["ROAD", "BRIDGE", "FLYOVER", "FOOTPATH"],
            "pothole_seg": ["ROAD"],
            "corrosion_seg": ["BRIDGE", "FLYOVER", "STREETLIGHT"],
            "streetlights": ["STREETLIGHT"],
            "yoloe_seg": ["BRIDGE", "FLYOVER", "STREETLIGHT", "FOOTPATH"],
        }
        for key, assets in asset_map.items():
            p = self.weight_paths[key]
            summary[key] = {
                "path": str(p),
                "exists": p.exists(),
                "loaded": key in self._aux_cache,
                "assets": assets,
            }
        return summary

    def _get_aux_model(self, key: str):
        if key in self._aux_cache:
            self._aux_cache.move_to_end(key)
            return self._aux_cache[key]

        path = self._ensure_weight_available(key)
        if not path or not path.exists():
            logger.warning(f"Auxiliary model '{key}' not found at {self.weight_paths.get(key)}")
            return None

        try:
            if key == "yoloe_seg":
                from ultralytics import YOLOE
                model = YOLOE(str(path))
            else:
                from ultralytics import YOLO
                model = YOLO(str(path))

            # Evict least-recently-used auxiliary model if cache is full
            while len(self._aux_cache) >= self.max_aux_models:
                evicted_k, _ = self._aux_cache.popitem(last=False)
                if evicted_k == "yoloe_seg":
                    self._active_yoloe_asset = None
                logger.info(f"LRU evicted auxiliary vision model '{evicted_k}' to conserve RAM")

            self._aux_cache[key] = model
            logger.info(f"Loaded auxiliary vision model '{key}' from {path}")
            return model
        except Exception as e:
            logger.error(f"Failed loading auxiliary model '{key}' from {path}: {e}")
            return None

    def _load_yoloe_pe(self) -> Dict[str, Any]:
        if self._yoloe_pe_cache is not None:
            return self._yoloe_pe_cache
        pe_path = self.weight_paths["yoloe_pe"]
        if pe_path.exists():
            try:
                import torch
                self._yoloe_pe_cache = torch.load(str(pe_path), map_location="cpu", weights_only=False)
                return self._yoloe_pe_cache
            except Exception as e:
                logger.warning(f"Failed loading cached YOLOE text embeddings: {e}")
        self._yoloe_pe_cache = {}
        return self._yoloe_pe_cache

    def _extract_yolo_results(
        self,
        results,
        frame_shape: Tuple[int, int],
        source_model: str,
        class_mapper=None,
        allowed_class_ids: Optional[set] = None,
        ignore_names: Optional[set] = None,
        area_scale_sq_m: float = 2.0,
    ) -> Tuple[List[Dict[str, Any]], Optional[np.ndarray]]:
        """Extracts standardized detection dicts and union binary mask from an Ultralytics Result."""
        h, w = frame_shape
        frame_area = max(1, w * h)
        dets: List[Dict[str, Any]] = []
        union_mask: Optional[np.ndarray] = None

        if not results or len(results) == 0:
            return dets, union_mask

        res = results[0]
        boxes = getattr(res, "boxes", None)
        masks = getattr(res, "masks", None)
        names = getattr(res, "names", {}) or {}

        if boxes is None or len(boxes) == 0:
            return dets, union_mask

        mask_data = None
        if masks is not None and getattr(masks, "data", None) is not None:
            try:
                mask_data = masks.data.detach().cpu().numpy()
            except Exception:
                mask_data = None

        for idx, box in enumerate(boxes):
            cls_id = int(box.cls[0].item())
            if allowed_class_ids is not None and cls_id not in allowed_class_ids:
                continue

            raw_name = str(names.get(cls_id, f"Class_{cls_id}")).strip()
            if ignore_names and raw_name.lower() in ignore_names:
                continue

            mapped_name = class_mapper(raw_name, cls_id) if class_mapper else raw_name.title()
            if not mapped_name:
                continue

            conf = float(box.conf[0].item())
            xyxy = box.xyxy[0].tolist()
            box_w = max(0.0, xyxy[2] - xyxy[0])
            box_h = max(0.0, xyxy[3] - xyxy[1])

            # Prefer exact mask pixel area when instance segmentation mask is available
            mask_area_ratio = None
            if mask_data is not None and idx < len(mask_data):
                m_raw = mask_data[idx]
                m_bin = (cv2.resize(m_raw.astype(np.float32), (w, h), interpolation=cv2.INTER_NEAREST) > 0.5).astype(np.uint8)
                if union_mask is None:
                    union_mask = np.zeros((h, w), dtype=np.uint8)
                union_mask = np.maximum(union_mask, m_bin)
                mask_area_ratio = float(m_bin.sum()) / frame_area

            area_ratio = mask_area_ratio if (mask_area_ratio is not None and mask_area_ratio > 0) else ((box_w * box_h) / frame_area)
            area_sq_m = round(area_ratio * area_scale_sq_m, 4)

            dets.append({
                "class_id": cls_id,
                "class_name": mapped_name,
                "raw_class_name": raw_name,
                "source_model": source_model,
                "confidence": round(conf, 4),
                "bbox": {
                    "x1": round(float(xyxy[0]), 2),
                    "y1": round(float(xyxy[1]), 2),
                    "x2": round(float(xyxy[2]), 2),
                    "y2": round(float(xyxy[3]), 2),
                },
                "segmentation": {"has_mask": mask_area_ratio is not None, "mask_ratio": round(mask_area_ratio or 0.0, 4)},
                "area_sq_m": area_sq_m,
            })

        return dets, union_mask

    def _run_yoloe_for_asset(
        self,
        img_np: np.ndarray,
        asset_type: str,
        confidence: float,
    ) -> Tuple[List[Dict[str, Any]], Optional[np.ndarray]]:
        pe_store = self._load_yoloe_pe()
        cfg = pe_store.get(asset_type)
        if not cfg:
            return [], None

        model = self._get_aux_model("yoloe_seg")
        if model is None:
            return [], None

        prompts = cfg["prompts"]
        canonical_map = cfg["canonical_map"]
        text_pe = cfg["text_pe"]

        try:
            if self._active_yoloe_asset != asset_type:
                model.set_classes(prompts, text_pe)
                self._active_yoloe_asset = asset_type

            # Open-vocabulary scores are slightly more conservative; floor softly at 0.25 if user asks higher
            eff_conf = max(0.22, min(confidence, 0.35))
            results = model.predict(img_np, conf=eff_conf, verbose=False)

            def _mapper(raw_name: str, cls_id: int) -> str:
                if raw_name in canonical_map:
                    return canonical_map[raw_name]
                if 0 <= cls_id < len(prompts):
                    return canonical_map.get(prompts[cls_id], prompts[cls_id].title())
                return raw_name.title()

            return self._extract_yolo_results(
                results,
                frame_shape=img_np.shape[:2],
                source_model="YOLOE-11s-Seg",
                class_mapper=_mapper,
            )
        except Exception as e:
            logger.warning(f"YOLOE open-vocab inference failed for {asset_type}: {e}")
            return [], None

    def _merge_masks(self, *masks: Optional[np.ndarray]) -> Optional[np.ndarray]:
        valid = [m for m in masks if m is not None]
        if not valid:
            return None
        out = np.zeros_like(valid[0], dtype=np.uint8)
        for m in valid:
            if m.shape != out.shape:
                m = cv2.resize(m, (out.shape[1], out.shape[0]), interpolation=cv2.INTER_NEAREST)
            out = np.maximum(out, m)
        return out

    def predict(
        self,
        image: Any,
        infrastructure_type: str = "ROAD",
        confidence: float = 0.40,
    ) -> Tuple[Dict[str, Any], Optional[np.ndarray]]:
        """
        Executes asset-specific detection & instance segmentation.
        Returns: (standardized_detection_dict, combined_instance_binary_mask_or_None)
        """
        t0 = time.perf_counter()
        asset = str(infrastructure_type or "ROAD").upper()

        if isinstance(image, np.ndarray):
            img_np = image
        elif isinstance(image, Image.Image):
            img_np = np.array(image.convert("RGB"))
        else:
            raise ValueError("Unsupported image type for MultiAssetDetectorRouter")

        h, w = img_np.shape[:2]
        all_dets: List[Dict[str, Any]] = []
        masks_collected: List[Optional[np.ndarray]] = []
        models_invoked: List[str] = []

        if asset == "ROAD":
            # 1. Primary specialized Road Damage Detector (4 classes)
            road_out = self.road_detector.predict(img_np, confidence=confidence)
            models_invoked.append(road_out.get("model_name", "YOLOv8_Small_RDD"))
            for d in road_out.get("detections", []):
                d.setdefault("source_model", road_out.get("model_name", "YOLOv8_Small_RDD"))
                all_dets.append(d)

            # 2. Pixel-level Pothole & Crack instance segmentation masks
            pothole_seg = self._get_aux_model("pothole_seg")
            if pothole_seg is not None:
                models_invoked.append("YOLOv8s_Pothole_Seg")
                p_res = pothole_seg.predict(img_np, conf=max(0.35, confidence), verbose=False)
                p_dets, p_mask = self._extract_yolo_results(
                    p_res, (h, w), "YOLOv8s_Pothole_Seg", class_mapper=lambda r, i: "Potholes"
                )
                masks_collected.append(p_mask)
                # Augment if primary RDD missed a clear pothole
                all_dets.extend(p_dets)

            crack_seg = self._get_aux_model("crack_seg")
            if crack_seg is not None:
                models_invoked.append("YOLOv8s_Crack_Seg")
                c_res = crack_seg.predict(img_np, conf=max(0.35, confidence), verbose=False)
                c_dets, c_mask = self._extract_yolo_results(
                    c_res, (h, w), "YOLOv8s_Crack_Seg", class_mapper=lambda r, i: "Alligator Crack"
                )
                masks_collected.append(c_mask)
                if not any("crack" in d["class_name"].lower() for d in all_dets):
                    all_dets.extend(c_dets)

            model_label = f"{self.road_detector.model_name} + SegEnsemble"

        elif asset in ("BRIDGE", "FLYOVER"):
            crack_label = "Concrete Crack" if asset == "FLYOVER" else "Crack"
            # 1. Concrete / structural crack segmentation
            crack_seg = self._get_aux_model("crack_seg")
            if crack_seg is not None:
                models_invoked.append("YOLOv8s_Crack_Seg")
                c_res = crack_seg.predict(img_np, conf=max(0.28, confidence * 0.85), verbose=False)
                c_dets, c_mask = self._extract_yolo_results(
                    c_res, (h, w), "YOLOv8s_Crack_Seg", class_mapper=lambda r, i: crack_label
                )
                all_dets.extend(c_dets)
                masks_collected.append(c_mask)

            # 2. Metal / rebar corrosion & rust segmentation (excluding 'car')
            corr_seg = self._get_aux_model("corrosion_seg")
            if corr_seg is not None:
                models_invoked.append("YOLO11_Corrosion_Seg")
                r_res = corr_seg.predict(img_np, conf=max(0.30, confidence * 0.85), verbose=False)
                r_dets, r_mask = self._extract_yolo_results(
                    r_res,
                    (h, w),
                    "YOLO11_Corrosion_Seg",
                    class_mapper=lambda r, i: CORROSION_CLASS_MAP.get(r.lower(), "Corrosion"),
                    ignore_names=CORROSION_IGNORE_CLASSES,
                )
                all_dets.extend(r_dets)
                masks_collected.append(r_mask)

            # 3. Open-vocabulary Spalling / Exposed Reinforcement / Structural Damage
            ye_dets, ye_mask = self._run_yoloe_for_asset(img_np, asset, confidence)
            if ye_dets or ye_mask is not None:
                models_invoked.append("YOLOE-11s-Seg")
            all_dets.extend(ye_dets)
            masks_collected.append(ye_mask)

            model_label = f"Civix_{asset.title()}_Structural_Ensemble"

        elif asset == "STREETLIGHT":
            # 1. Dedicated Streetlight Detector + Hough Pole Tilt Analysis
            sl_model = self._get_aux_model("streetlights")
            if sl_model is not None:
                models_invoked.append("YOLOR_Streetlights_v11")
                s_res = sl_model.predict(img_np, conf=max(0.30, confidence * 0.8), verbose=False)
                sl_dets, _ = self._extract_yolo_results(
                    s_res,
                    (h, w),
                    "YOLOR_Streetlights_v11",
                    class_mapper=lambda r, i: "Streetlight",
                    allowed_class_ids={80},  # custom streetlight class
                )
                for sdet in sl_dets:
                    tilt_deg = _estimate_pole_tilt_angle(img_np, sdet["bbox"])
                    if tilt_deg >= 10.0:
                        all_dets.append({
                            **sdet,
                            "class_name": "Leaning Pole",
                            "source_model": "YOLOR_Streetlights_v11+HoughTilt",
                            "confidence": round(min(0.96, max(sdet["confidence"], 0.65 + (tilt_deg - 10.0) * 0.02)), 4),
                            "tilt_angle_deg": tilt_deg,
                        })

            # 2. Open-vocabulary Lamp / Pole damage detection
            ye_dets, ye_mask = self._run_yoloe_for_asset(img_np, "STREETLIGHT", confidence)
            if ye_dets or ye_mask is not None:
                models_invoked.append("YOLOE-11s-Seg")
            all_dets.extend(ye_dets)
            masks_collected.append(ye_mask)

            # 3. Severe corrosion on metal streetlight poles
            corr_seg = self._get_aux_model("corrosion_seg")
            if corr_seg is not None:
                models_invoked.append("YOLO11_Corrosion_Seg")
                r_res = corr_seg.predict(img_np, conf=max(0.42, confidence), verbose=False)
                r_dets, r_mask = self._extract_yolo_results(
                    r_res,
                    (h, w),
                    "YOLO11_Corrosion_Seg",
                    class_mapper=lambda r, i: "Damaged Pole",
                    ignore_names=CORROSION_IGNORE_CLASSES,
                )
                all_dets.extend(r_dets)
                masks_collected.append(r_mask)

            model_label = "Civix_Streetlight_Diagnostic_Ensemble"

        elif asset == "FOOTPATH":
            # 1. Surface cracks on concrete/asphalt footpath
            crack_seg = self._get_aux_model("crack_seg")
            if crack_seg is not None:
                models_invoked.append("YOLOv8s_Crack_Seg")
                c_res = crack_seg.predict(img_np, conf=max(0.30, confidence * 0.85), verbose=False)
                c_dets, c_mask = self._extract_yolo_results(
                    c_res, (h, w), "YOLOv8s_Crack_Seg", class_mapper=lambda r, i: "Broken Pavement"
                )
                all_dets.extend(c_dets)
                masks_collected.append(c_mask)

            # 2. Potholes / severe surface breaks from Road RDD model mapped to Footpath taxonomy
            road_out = self.road_detector.predict(img_np, confidence=max(0.35, confidence))
            models_invoked.append(road_out.get("model_name", "YOLOv8_Small_RDD"))
            for d in road_out.get("detections", []):
                mapped = FOOTPATH_RDD_CLASS_MAP.get(d.get("class_name", ""), "Broken Pavement")
                all_dets.append({**d, "class_name": mapped, "source_model": road_out.get("model_name", "YOLOv8_Small_RDD")})

            # 3. Open-vocabulary Missing Tile / Uneven Surface / Obstruction
            ye_dets, ye_mask = self._run_yoloe_for_asset(img_np, "FOOTPATH", confidence)
            if ye_dets or ye_mask is not None:
                models_invoked.append("YOLOE-11s-Seg")
            all_dets.extend(ye_dets)
            masks_collected.append(ye_mask)

            model_label = "Civix_Footpath_Hazard_Ensemble"

        else:
            # Unknown asset type -> fall back safely to Road detector
            road_out = self.road_detector.predict(img_np, confidence=confidence)
            all_dets = road_out.get("detections", [])
            models_invoked.append(road_out.get("model_name", "YOLOv8_Small_RDD"))
            model_label = road_out.get("model_name", "YOLOv8_Small_RDD")

        deduped = _deduplicate_detections(all_dets, iou_threshold=0.55)
        merged_mask = self._merge_masks(*masks_collected)
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)

        output = {
            "model_name": model_label,
            "model_version": "2.0.0",
            "infrastructure_type": asset,
            "models_invoked": list(dict.fromkeys(models_invoked)),
            "inference_time_ms": elapsed_ms,
            "detections": deduped,
        }
        return output, merged_mask

