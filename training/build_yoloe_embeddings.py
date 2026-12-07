"""
Precomputes and caches MobileCLIP text prompt embeddings for YOLOE-11s-seg across
all non-road infrastructure asset types (BRIDGE, FLYOVER, STREETLIGHT, FOOTPATH).

Caching text prompt embeddings (~10 KB tensor file) avoids loading the 572 MB
mobileclip_blt.ts encoder into RAM at API runtime on memory-constrained machines.
"""

import json
import os
from pathlib import Path
import torch
from ultralytics import YOLOE

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"

ASSET_TEXT_PROMPTS = {
    "BRIDGE": {
        "prompts": [
            "concrete spalling damage",
            "exposed steel rebar",
            "concrete crack",
            "structural surface damage",
            "water seepage stain on concrete",
        ],
        "canonical_map": {
            "concrete spalling damage": "Spalling",
            "exposed steel rebar": "Exposed Reinforcement",
            "concrete crack": "Crack",
            "structural surface damage": "Structural Surface Damage",
            "water seepage stain on concrete": "Structural Surface Damage",
        },
    },
    "FLYOVER": {
        "prompts": [
            "concrete spalling damage",
            "exposed steel rebar",
            "concrete crack",
            "damaged bridge pillar concrete",
            "structural surface damage",
        ],
        "canonical_map": {
            "concrete spalling damage": "Spalling",
            "exposed steel rebar": "Exposed Reinforcement",
            "concrete crack": "Concrete Crack",
            "damaged bridge pillar concrete": "Structural Surface Damage",
            "structural surface damage": "Structural Surface Damage",
        },
    },
    "STREETLIGHT": {
        "prompts": [
            "broken street lamp",
            "damaged street light pole",
            "tilted leaning light pole",
            "missing street lamp head",
            "rusty metal light pole",
        ],
        "canonical_map": {
            "broken street lamp": "Broken Lamp",
            "damaged street light pole": "Damaged Pole",
            "tilted leaning light pole": "Leaning Pole",
            "missing street lamp head": "Missing Lamp",
            "rusty metal light pole": "Damaged Pole",
        },
    },
    "FOOTPATH": {
        "prompts": [
            "broken sidewalk pavement",
            "missing paving tile",
            "uneven cracked sidewalk",
            "garbage trash pile blocking sidewalk",
            "fallen tree branch obstruction",
            "construction debris barrier",
        ],
        "canonical_map": {
            "broken sidewalk pavement": "Broken Pavement",
            "missing paving tile": "Missing Tile",
            "uneven cracked sidewalk": "Uneven Surface",
            "garbage trash pile blocking sidewalk": "Obstruction",
            "fallen tree branch obstruction": "Obstruction",
            "construction debris barrier": "Obstruction",
        },
    },
}


def main():
    # Ensure Ultralytics finds cached mobileclip_blt.ts without re-downloading
    orig_cwd = os.getcwd()
    os.chdir(MODELS_DIR)
    try:
        model = YOLOE(str(MODELS_DIR / "yoloe-11s-seg.pt"))
        payload = {}
        for asset_type, cfg in ASSET_TEXT_PROMPTS.items():
            prompts = cfg["prompts"]
            pe = model.get_text_pe(prompts).detach().cpu()
            payload[asset_type] = {
                "prompts": prompts,
                "canonical_map": cfg["canonical_map"],
                "text_pe": pe,
            }
            print(f"[YOLOE PE] {asset_type}: {len(prompts)} prompts -> tensor {tuple(pe.shape)}")

        out_path = MODELS_DIR / "yoloe_text_pe.pt"
        torch.save(payload, str(out_path))
        print(f"[Export] Saved precomputed YOLOE text embeddings to {out_path} ({out_path.stat().st_size / 1e3:.1f} KB)")
    finally:
        os.chdir(orig_cwd)


if __name__ == "__main__":
    main()

