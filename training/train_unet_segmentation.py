"""
Train a real PyTorch ResNet18-UNet Defect Segmentation model on real road & concrete
crack/spalling pixel masks and export as TorchScript to models/UNet_Defect_Segmentation.pth.

Datasets combined:
  1. fcakyon/crack-instance-segmentation (concrete cracks & spalling polygons -> rasterized masks)
  2. lukepitstick/crack_segmentation (matched road/concrete pixel masks: CRACK500, DeepCrack, CFD,
     Rissbilder, Volker, GAPS384, plus negative noncrack images to prevent false positives)
"""

import json
import math
import os
import random
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Dict, List, Tuple

import cv2
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from huggingface_hub import HfApi, hf_hub_download
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import models

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"
DATASET_DIR = ROOT_DIR / "training" / "dataset"
CRACK_COCO_DIR = DATASET_DIR / "crack_seg"
CRACK_MASKS_DIR = DATASET_DIR / "crack_seg_masks"

IMG_SIZE = 256
SEED = 42


def set_seed(seed: int = SEED):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


# ---------------------------------------------------------------------------
# 1. TorchScript-Compatible ResNet18-UNet Architecture
# ---------------------------------------------------------------------------
class ConvBNReLU(nn.Module):
    def __init__(self, in_ch: int, out_ch: int):
        super().__init__()
        self.block = nn.Sequential(
            nn.Conv2d(in_ch, out_ch, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_ch, out_ch, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.block(x)


class DecoderBlock(nn.Module):
    def __init__(self, in_ch: int, skip_ch: int, out_ch: int):
        super().__init__()
        self.conv = ConvBNReLU(in_ch + skip_ch, out_ch)

    def forward(self, x: torch.Tensor, skip: torch.Tensor) -> torch.Tensor:
        x = F.interpolate(x, size=skip.shape[-2:], mode="bilinear", align_corners=False)
        x = torch.cat([x, skip], dim=1)
        return self.conv(x)


class ResNet18UNet(nn.Module):
    """
    Production U-Net with ImageNet-pretrained ResNet18 encoder and multi-scale skip decoder.
    Accepts normalized RGB tensor [B, 3, H, W] in [0, 1] (internal ImageNet normalization baked in
    so inference callers only pass float32 RGB in [0, 1]).
    Outputs sigmoid probability mask [B, 1, H, W] in [0, 1].
    """

    def __init__(self, pretrained: bool = True):
        super().__init__()
        weights = models.ResNet18_Weights.DEFAULT if pretrained else None
        backbone = models.resnet18(weights=weights)

        self.register_buffer("mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1))
        self.register_buffer("std", torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1))

        # Encoder stages
        self.stem = nn.Sequential(backbone.conv1, backbone.bn1, backbone.relu)  # 64, H/2
        self.maxpool = backbone.maxpool
        self.enc1 = backbone.layer1  # 64, H/4
        self.enc2 = backbone.layer2  # 128, H/8
        self.enc3 = backbone.layer3  # 256, H/16
        self.enc4 = backbone.layer4  # 512, H/32

        # Decoder stages
        self.dec4 = DecoderBlock(512, 256, 256)
        self.dec3 = DecoderBlock(256, 128, 128)
        self.dec2 = DecoderBlock(128, 64, 64)
        self.dec1 = DecoderBlock(64, 64, 48)
        self.head = nn.Sequential(
            nn.Conv2d(48, 32, kernel_size=3, padding=1, bias=False),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
            nn.Conv2d(32, 1, kernel_size=1),
        )

    def forward_logits(self, x: torch.Tensor) -> torch.Tensor:
        orig_h, orig_w = x.shape[-2], x.shape[-1]
        x_norm = (x - self.mean) / self.std

        s0 = self.stem(x_norm)       # 64, H/2
        s1 = self.enc1(self.maxpool(s0))  # 64, H/4
        s2 = self.enc2(s1)           # 128, H/8
        s3 = self.enc3(s2)           # 256, H/16
        s4 = self.enc4(s3)           # 512, H/32

        d4 = self.dec4(s4, s3)
        d3 = self.dec3(d4, s2)
        d2 = self.dec2(d3, s1)
        d1 = self.dec1(d2, s0)
        out = F.interpolate(self.head(d1), size=(orig_h, orig_w), mode="bilinear", align_corners=False)
        return out

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return torch.sigmoid(self.forward_logits(x))


class TraceWrapper(nn.Module):
    def __init__(self, net: ResNet18UNet):
        super().__init__()
        self.net = net

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


# ---------------------------------------------------------------------------
# 2. Real Dataset Assembly (COCO Concrete Cracks + Pixel-Mask Road/Concrete Cracks)
# ---------------------------------------------------------------------------
def load_local_lukepitstick_pairs() -> List[Tuple[Path, Path]]:
    """Loads locally downloaded matched (image, mask) pairs and synthesizes clean background negatives
    from mask-free patches of real road/concrete images so clean surfaces stay false-positive free."""
    img_out = CRACK_MASKS_DIR / "images"
    mask_out = CRACK_MASKS_DIR / "masks"
    img_out.mkdir(parents=True, exist_ok=True)
    mask_out.mkdir(parents=True, exist_ok=True)

    pairs: List[Tuple[Path, Path]] = []
    for mask_p in sorted(mask_out.glob("*.png")):
        img_p = img_out / f"{mask_p.stem}.jpg"
        if img_p.exists():
            pairs.append((img_p, mask_p))

    # Extract clean crack-free negative crops from real images to prevent false positives on smooth surfaces
    neg_dir = CRACK_MASKS_DIR / "clean_negatives"
    neg_img_dir = neg_dir / "images"
    neg_mask_dir = neg_dir / "masks"
    neg_img_dir.mkdir(parents=True, exist_ok=True)
    neg_mask_dir.mkdir(parents=True, exist_ok=True)

    neg_pairs: List[Tuple[Path, Path]] = []
    target_negs = 70
    existing_negs = sorted(neg_img_dir.glob("*.jpg"))
    if len(existing_negs) < target_negs:
        count = 0
        for img_p, mask_p in pairs:
            if count >= target_negs:
                break
            img = cv2.imread(str(img_p))
            mask = cv2.imread(str(mask_p), cv2.IMREAD_GRAYSCALE)
            if img is None or mask is None:
                continue
            h, w = mask.shape[:2]
            if h < 128 or w < 128:
                continue
            # Try quadrants for completely crack-free real road/concrete patches
            ph, pw = h // 2, w // 2
            for y0, x0 in [(0, 0), (0, pw), (ph, 0), (ph, pw)]:
                m_patch = mask[y0:y0 + ph, x0:x0 + pw]
                if m_patch.sum() == 0:
                    i_patch = img[y0:y0 + ph, x0:x0 + pw]
                    ni = neg_img_dir / f"clean_{count:03d}.jpg"
                    nm = neg_mask_dir / f"clean_{count:03d}.png"
                    cv2.imwrite(str(ni), i_patch)
                    cv2.imwrite(str(nm), np.zeros(i_patch.shape[:2], dtype=np.uint8))
                    count += 1
                    break

    for ni in sorted(neg_img_dir.glob("*.jpg")):
        nm = neg_mask_dir / f"{ni.stem}.png"
        if nm.exists():
            neg_pairs.append((ni, nm))

    print(f"[Dataset] Loaded {len(pairs)} real crack pixel-mask pairs + {len(neg_pairs)} clean negative patches.")
    return pairs + neg_pairs


def rasterize_coco_split(split_dir: Path) -> List[Tuple[Path, Path]]:
    """Converts COCO polygon annotations into binary PNG masks."""
    ann_file = split_dir / "_annotations.coco.json"
    if not ann_file.exists():
        return []
    mask_dir = split_dir / "_raster_masks"
    mask_dir.mkdir(exist_ok=True)

    coco = json.loads(ann_file.read_text())
    anns_by_img: Dict[int, List[dict]] = {}
    for ann in coco.get("annotations", []):
        anns_by_img.setdefault(ann["image_id"], []).append(ann)

    pairs: List[Tuple[Path, Path]] = []
    for img_info in coco.get("images", []):
        img_path = split_dir / img_info["file_name"]
        if not img_path.exists():
            continue
        mask_path = mask_dir / f"{img_path.stem}.png"
        if not mask_path.exists():
            h, w = int(img_info["height"]), int(img_info["width"])
            mask = np.zeros((h, w), dtype=np.uint8)
            for ann in anns_by_img.get(img_info["id"], []):
                segs = ann.get("segmentation", [])
                if isinstance(segs, list) and len(segs) > 0:
                    for poly in segs:
                        if isinstance(poly, list) and len(poly) >= 6:
                            pts = np.array(poly, dtype=np.float32).reshape(-1, 2)
                            cv2.fillPoly(mask, [np.round(pts).astype(np.int32)], 255)
                elif "bbox" in ann:
                    x, y, bw, bh = [int(v) for v in ann["bbox"]]
                    cv2.rectangle(mask, (x, y), (x + bw, y + bh), 255, -1)
            cv2.imwrite(str(mask_path), mask)
        pairs.append((img_path, mask_path))
    return pairs


class CrackSegDataset(Dataset):
    def __init__(self, pairs: List[Tuple[Path, Path]], img_size: int = IMG_SIZE, augment: bool = False):
        self.pairs = pairs
        self.img_size = img_size
        self.augment = augment

    def __len__(self) -> int:
        return len(self.pairs)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        img_path, mask_path = self.pairs[idx]
        img = cv2.imread(str(img_path))
        img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        mask = cv2.imread(str(mask_path), cv2.IMREAD_GRAYSCALE)
        if mask is None:
            mask = np.zeros(img.shape[:2], dtype=np.uint8)

        img = cv2.resize(img, (self.img_size, self.img_size), interpolation=cv2.INTER_AREA)
        mask = cv2.resize(mask, (self.img_size, self.img_size), interpolation=cv2.INTER_NEAREST)
        mask = (mask > 127).astype(np.float32)

        if self.augment:
            # Horizontal & vertical flips
            if random.random() < 0.5:
                img = np.ascontiguousarray(img[:, ::-1])
                mask = np.ascontiguousarray(mask[:, ::-1])
            if random.random() < 0.5:
                img = np.ascontiguousarray(img[::-1, :])
                mask = np.ascontiguousarray(mask[::-1, :])
            # Random 90-degree rotations
            k = random.randint(0, 3)
            if k > 0:
                img = np.ascontiguousarray(np.rot90(img, k))
                mask = np.ascontiguousarray(np.rot90(mask, k))
            # Brightness / contrast jitter
            if random.random() < 0.6:
                alpha = random.uniform(0.8, 1.2)
                beta = random.uniform(-20, 20)
                img = np.clip(img.astype(np.float32) * alpha + beta, 0, 255).astype(np.uint8)
            # Slight Gaussian blur / noise
            if random.random() < 0.2:
                img = cv2.GaussianBlur(img, (3, 3), 0)

        img_t = torch.from_numpy(img).permute(2, 0, 1).float() / 255.0
        mask_t = torch.from_numpy(mask).unsqueeze(0).float()
        return img_t, mask_t


# ---------------------------------------------------------------------------
# 3. Loss & Metrics
# ---------------------------------------------------------------------------
def bce_dice_loss(logits: torch.Tensor, targets: torch.Tensor) -> torch.Tensor:
    # Mild pos_weight helps recall on thin 2-5px cracks without exploding false positives
    pos_weight = torch.tensor([3.0], device=logits.device)
    bce = F.binary_cross_entropy_with_logits(logits, targets, pos_weight=pos_weight)
    probs = torch.sigmoid(logits)
    smooth = 1.0
    inter = (probs * targets).sum(dim=(1, 2, 3))
    denom = probs.sum(dim=(1, 2, 3)) + targets.sum(dim=(1, 2, 3))
    dice_loss = 1.0 - ((2.0 * inter + smooth) / (denom + smooth)).mean()
    return 0.45 * bce + 0.55 * dice_loss


@torch.no_grad()
def evaluate(model: ResNet18UNet, loader: DataLoader, device: torch.device, threshold: float = 0.5) -> Dict[str, float]:
    model.eval()
    tp = fp = fn = tn = 0.0
    clean_fp_rates = []
    pos_dices = []
    pos_ious = []

    for imgs, masks in loader:
        imgs = imgs.to(device)
        masks = masks.to(device)
        probs = model(imgs)
        preds = (probs >= threshold).float()

        for i in range(imgs.shape[0]):
            p = preds[i]
            t = masks[i]
            t_sum = t.sum().item()
            p_sum = p.sum().item()
            inter = (p * t).sum().item()
            if t_sum == 0:
                clean_fp_rates.append(p_sum / p.numel())
            else:
                union = p_sum + t_sum - inter
                pos_dices.append((2.0 * inter + 1e-6) / (p_sum + t_sum + 1e-6))
                pos_ious.append((inter + 1e-6) / (union + 1e-6))

        tp += (preds * masks).sum().item()
        fp += (preds * (1.0 - masks)).sum().item()
        fn += ((1.0 - preds) * masks).sum().item()
        tn += ((1.0 - preds) * (1.0 - masks)).sum().item()

    precision = tp / max(1e-6, tp + fp)
    recall = tp / max(1e-6, tp + fn)
    global_dice = (2.0 * tp) / max(1e-6, 2.0 * tp + fp + fn)
    global_iou = tp / max(1e-6, tp + fp + fn)
    pixel_acc = (tp + tn) / max(1e-6, tp + tn + fp + fn)

    return {
        "global_dice": round(global_dice, 4),
        "global_iou": round(global_iou, 4),
        "mean_positive_dice": round(float(np.mean(pos_dices)) if pos_dices else 0.0, 4),
        "mean_positive_iou": round(float(np.mean(pos_ious)) if pos_ious else 0.0, 4),
        "precision": round(precision, 4),
        "recall": round(recall, 4),
        "pixel_accuracy": round(pixel_acc, 4),
        "clean_image_fp_rate": round(float(np.mean(clean_fp_rates)) if clean_fp_rates else 0.0, 5),
    }


def main():
    set_seed(SEED)
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    print(f"[U-Net Training] Using device: {device}")

    coco_train = rasterize_coco_split(CRACK_COCO_DIR / "train")
    coco_test = rasterize_coco_split(CRACK_COCO_DIR / "test")
    mask_pairs = load_local_lukepitstick_pairs()

    random.shuffle(mask_pairs)
    split_idx = int(len(mask_pairs) * 0.82)
    train_pairs = coco_train + mask_pairs[:split_idx]
    val_pairs = coco_test + mask_pairs[split_idx:]
    random.shuffle(train_pairs)

    print(f"[Dataset] Train pairs: {len(train_pairs)} | Val/Test pairs: {len(val_pairs)}")

    train_loader = DataLoader(CrackSegDataset(train_pairs, IMG_SIZE, augment=True), batch_size=16, shuffle=True, num_workers=0)
    val_loader = DataLoader(CrackSegDataset(val_pairs, IMG_SIZE, augment=False), batch_size=16, shuffle=False, num_workers=0)

    model = ResNet18UNet(pretrained=True).to(device)
    optimizer = torch.optim.AdamW([
        {"params": list(model.stem.parameters()) + list(model.enc1.parameters()) + list(model.enc2.parameters()) + list(model.enc3.parameters()) + list(model.enc4.parameters()), "lr": 2e-4},
        {"params": list(model.dec4.parameters()) + list(model.dec3.parameters()) + list(model.dec2.parameters()) + list(model.dec1.parameters()) + list(model.head.parameters()), "lr": 1e-3},
    ], weight_decay=1e-4)

    epochs = 22
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=1e-5)

    best_score = -1.0
    best_state = None
    best_metrics = None
    t0 = time.perf_counter()

    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        for imgs, masks in train_loader:
            imgs = imgs.to(device)
            masks = masks.to(device)
            optimizer.zero_grad()
            logits = model.forward_logits(imgs)
            loss = bce_dice_loss(logits, masks)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            optimizer.step()
            running_loss += loss.item() * imgs.size(0)
        scheduler.step()

        avg_loss = running_loss / len(train_pairs)
        metrics = evaluate(model, val_loader, device, threshold=0.5)
        score = 0.5 * metrics["global_dice"] + 0.5 * metrics["mean_positive_dice"]
        if score > best_score:
            best_score = score
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}
            best_metrics = metrics
        if epoch == 1 or epoch % 5 == 0 or epoch == epochs:
            print(
                f"Epoch {epoch:02d}/{epochs} | loss={avg_loss:.4f} | "
                f"global_dice={metrics['global_dice']:.4f} | global_iou={metrics['global_iou']:.4f} | "
                f"pos_dice={metrics['mean_positive_dice']:.4f} | prec={metrics['precision']:.4f} | "
                f"rec={metrics['recall']:.4f} | clean_fp={metrics['clean_image_fp_rate']:.4f}"
            )

    # Restore best weights & find optimal probability threshold
    model.load_state_dict(best_state)
    best_th = 0.5
    best_th_dice = -1.0
    for th in [0.40, 0.45, 0.50, 0.55, 0.60, 0.65]:
        m = evaluate(model, val_loader, device, threshold=th)
        if m["global_dice"] > best_th_dice:
            best_th_dice = m["global_dice"]
            best_th = th
            best_metrics = m

    elapsed_s = round(time.perf_counter() - t0, 1)
    print(f"\n[Best Validation @ threshold={best_th}] {best_metrics} (trained in {elapsed_s}s)")

    # Export CPU-compatible TorchScript model so torch.jit.load() works everywhere
    cpu_model = ResNet18UNet(pretrained=False).cpu().eval()
    cpu_model.load_state_dict(best_state)
    wrapper = TraceWrapper(cpu_model).eval()
    dummy = torch.randn(1, 3, IMG_SIZE, IMG_SIZE)
    traced = torch.jit.trace(wrapper, dummy)

    MODELS_DIR.mkdir(exist_ok=True)
    out_path = MODELS_DIR / "UNet_Defect_Segmentation.pth"
    traced.save(str(out_path))

    # Sanity-check reload & latency
    reloaded = torch.jit.load(str(out_path), map_location="cpu").eval()
    t_inf = time.perf_counter()
    with torch.no_grad():
        y = reloaded(dummy)
    inf_ms = round((time.perf_counter() - t_inf) * 1000, 2)
    print(f"[Export] Saved {out_path} ({out_path.stat().st_size / 1e6:.1f} MB) | output shape={tuple(y.shape)} | CPU latency={inf_ms}ms")

    meta = {
        "model_name": "UNet_Defect_Segmentation",
        "model_version": "2.0.0",
        "architecture": "ResNet18-UNet (TorchScript)",
        "input_size": IMG_SIZE,
        "recommended_threshold": best_th,
        "train_samples": len(train_pairs),
        "val_samples": len(val_pairs),
        "training_seconds": elapsed_s,
        "cpu_inference_ms": inf_ms,
        "metrics": best_metrics,
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    metrics_path = MODELS_DIR / "unet_segmentation_metrics.json"
    metrics_path.write_text(json.dumps(meta, indent=2))
    print(f"[Export] Saved metrics to {metrics_path}")


if __name__ == "__main__":
    main()
