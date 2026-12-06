"""
Downloads all pretrained Hugging Face / Ultralytics vision model weights (>100 MB weights
excluded from Git due to GitHub's 100 MB file size limit) into models/.
"""

import shutil
from pathlib import Path
from huggingface_hub import hf_hub_download

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"

DOWNLOADS = [
    ("OpenSistemas/YOLOv8-crack-seg", "yolov8s/weights/best.pt", "yolov8s_crack_seg.pt"),
    ("Decizez/yolov-corrosion-detection", "Basic_YOLO11_v1.pt", "yolo11_corrosion_seg.pt"),
    ("keremberke/yolov8s-pothole-segmentation", "best.pt", "yolov8s_pothole_seg.pt"),
    ("cpnlab/YOLOR-Streetlights", "last.pt", "yolor_streetlights.pt"),
]


def main():
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    for repo, remote_file, local_name in DOWNLOADS:
        dest = MODELS_DIR / local_name
        if dest.exists():
            print(f"[OK] Already exists: {dest} ({dest.stat().st_size / 1e6:.1f} MB)")
            continue
        print(f"[Download] {repo}/{remote_file} -> {dest}")
        cached = hf_hub_download(repo_id=repo, filename=remote_file)
        shutil.copy2(cached, dest)
        print(f"[Saved] {dest} ({dest.stat().st_size / 1e6:.1f} MB)")

    yoloe_path = MODELS_DIR / "yoloe-11s-seg.pt"
    if not yoloe_path.exists():
        from ultralytics import YOLOE
        print(f"[Download] YOLOE-11s-seg -> {yoloe_path}")
        YOLOE(str(yoloe_path))
    print("All multi-asset model weights are ready.")


if __name__ == "__main__":
    main()

