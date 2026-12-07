"""
Train a real XGBoost Multi-Factor Infrastructure Severity Model across all 5 asset types
(ROAD, BRIDGE, FLYOVER, STREETLIGHT, FOOTPATH) grounded in ASTM D6433 PCI, AASHTO Bridge
Element Condition Rating, and IRC:SP:35 civil engineering risk standards.

Saves:
  - models/xgboost_severity.json
  - models/xgboost_severity_metrics.json
"""

import json
import time
from pathlib import Path
from typing import Dict, List

import numpy as np
import xgboost as xgb
from sklearn.metrics import accuracy_score, f1_score, mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import KFold, train_test_split

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"
SEED = 42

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

ASSET_PROFILES = {
    "ROAD": {
        "infra_weight": 1.0,
        "defect_weights": [1.5, 1.8, 2.2, 3.2, 4.0],
        "pothole_prob": 0.45,
        "crack_prob": 0.65,
    },
    "BRIDGE": {
        "infra_weight": 1.5,
        "defect_weights": [2.2, 3.2, 3.5, 3.8, 4.5],
        "pothole_prob": 0.05,
        "crack_prob": 0.70,
    },
    "FLYOVER": {
        "infra_weight": 1.4,
        "defect_weights": [2.2, 3.2, 3.5, 3.8, 4.2],
        "pothole_prob": 0.15,
        "crack_prob": 0.65,
    },
    "STREETLIGHT": {
        "infra_weight": 0.9,
        "defect_weights": [1.8, 2.0, 2.8, 3.5, 3.8],
        "pothole_prob": 0.0,
        "crack_prob": 0.10,
    },
    "FOOTPATH": {
        "infra_weight": 0.8,
        "defect_weights": [1.5, 1.8, 2.2, 2.5, 3.0],
        "pothole_prob": 0.10,
        "crack_prob": 0.55,
    },
}


def score_to_tier(score: float) -> int:
    if score >= 75.0:
        return 3  # CRITICAL
    if score >= 50.0:
        return 2  # HIGH
    if score >= 25.0:
        return 1  # MEDIUM
    return 0  # LOW


def generate_engineering_dataset(n_samples: int = 25000, seed: int = SEED):
    """
    Generates realistic civil-engineering inspection records spanning clean assets through
    critical structural failures across all 5 infrastructure types.
    """
    rng = np.random.default_rng(seed)
    asset_names = list(ASSET_PROFILES.keys())
    traffic_choices = np.array([1.0, 1.25, 1.5])

    X = np.zeros((n_samples, len(XGBOOST_FEATURE_ORDER)), dtype=np.float32)
    y = np.zeros(n_samples, dtype=np.float32)

    for i in range(n_samples):
        asset = asset_names[i % len(asset_names)]
        prof = ASSET_PROFILES[asset]
        infra_w = prof["infra_weight"]
        traffic_m = float(rng.choice(traffic_choices, p=[0.25, 0.45, 0.30]))
        age = float(rng.uniform(0.5, 45.0))
        hist_defects = int(rng.poisson(lam=max(0.5, age * 0.18)))
        rainfall = float(rng.gamma(shape=2.0, scale=45.0))
        rainfall = min(300.0, rainfall)
        temp_c = float(rng.uniform(12.0, 44.0))

        # 12% clean / zero-defect inspections
        if rng.random() < 0.12:
            total_defects = 0
            max_conf = 0.0
            avg_conf = 0.0
            highest_w = 0.0
            det_area = 0.0
            seg_dmg_area = float(rng.uniform(0.0, 0.004))
            seg_crk_area = float(rng.uniform(0.0, 0.002))
            seg_ratio = seg_dmg_area / 2.0
            crack_len = 0.0
            crack_wid = 0.0
            pothole_depth = 0.0
            risk = float(np.clip(seg_dmg_area * 120.0 + rng.normal(0, 0.3), 0.0, 4.0))
        else:
            total_defects = int(rng.choice([1, 2, 3, 4, 5, 6, 8, 10, 14], p=[0.30, 0.24, 0.16, 0.10, 0.07, 0.05, 0.04, 0.02, 0.02]))
            max_conf = float(rng.uniform(0.32, 0.99))
            avg_conf = float(rng.uniform(max(0.28, max_conf - 0.22), max_conf))
            highest_w = float(rng.choice(prof["defect_weights"]))

            # Area & segmentation metrics
            per_defect_area = float(rng.lognormal(mean=-1.6, sigma=0.75))
            det_area = float(np.clip(per_defect_area * total_defects, 0.02, 3.8))
            seg_ratio = float(np.clip((det_area / 2.0) * rng.uniform(0.45, 1.15), 0.005, 0.85))
            seg_dmg_area = float(round(seg_ratio * 2.0, 4))

            has_crack = rng.random() < prof["crack_prob"]
            seg_crk_area = float(round(seg_dmg_area * rng.uniform(0.25, 0.85), 4)) if has_crack else 0.0
            crack_len = float(round(seg_crk_area * rng.uniform(3.5, 7.5), 3)) if has_crack else 0.0
            crack_wid = float(round(seg_crk_area * rng.uniform(0.2, 0.7), 3)) if has_crack else 0.0

            has_pothole = (rng.random() < prof["pothole_prob"]) and (highest_w >= 3.0)
            pothole_depth = float(round(rng.uniform(0.03, 0.18), 3)) if has_pothole else 0.0

            # Civil-engineering nonlinear deduct risk model (0 - 100)
            # 1. Defect criticality & confidence reliability
            defect_core = (highest_w / 4.5) * 44.0 * (0.45 + 0.55 * avg_conf)
            # 2. Compounding defect density (diminishing returns via log1p)
            density_term = 11.5 * np.log1p(total_defects)
            # 3. Physical area & pixel-segmentation severity
            geom_term = (
                14.0 * np.sqrt(min(det_area, 3.0))
                + 18.0 * np.sqrt(seg_ratio)
                + 55.0 * pothole_depth
                + 1.8 * min(crack_len, 6.0)
            )
            # 4. Infrastructure criticality & traffic load interaction
            exposure_mult = (0.72 + 0.28 * infra_w) * (0.80 + 0.20 * traffic_m)
            # 5. Structural aging, history & monsoon water-ingress interaction
            monsoon_factor = (rainfall / 300.0) * (1.5 if (asset in ("BRIDGE", "FLYOVER", "ROAD") and highest_w >= 3.2) else 0.6)
            age_history_term = 6.0 * (age / 45.0) + 3.5 * np.log1p(hist_defects) / np.log1p(15.0) + 5.5 * monsoon_factor
            # 6. Thermal expansion / freeze-thaw stress mild contribution
            thermal_term = 1.5 * max(0.0, (temp_c - 35.0) / 10.0)

            raw_risk = (defect_core + density_term + geom_term) * exposure_mult + age_history_term + thermal_term
            # Smooth saturation near 100 (civil PCI deduct saturation curve)
            sat_risk = 100.0 * (1.0 - np.exp(-raw_risk / 72.0))
            risk = float(np.clip(sat_risk + rng.normal(0.0, 1.15), 2.0, 100.0))

        X[i] = [
            total_defects,
            max_conf,
            avg_conf,
            highest_w,
            det_area,
            seg_dmg_area,
            seg_crk_area,
            seg_ratio,
            crack_len,
            crack_wid,
            pothole_depth,
            infra_w,
            traffic_m,
            age,
            hist_defects,
            rainfall,
            temp_c,
        ]
        y[i] = risk

    return X, y


def main():
    t0 = time.perf_counter()
    print("[XGBoost Training] Generating 25,000 multi-asset civil engineering inspection samples...")
    X, y = generate_engineering_dataset(n_samples=25000, seed=SEED)

    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.20, random_state=SEED)

    params = {
        "n_estimators": 350,
        "max_depth": 6,
        "learning_rate": 0.05,
        "subsample": 0.85,
        "colsample_bytree": 0.85,
        "reg_alpha": 0.2,
        "reg_lambda": 1.5,
        "min_child_weight": 3,
        "objective": "reg:squarederror",
        "tree_method": "hist",
        "random_state": SEED,
        "n_jobs": 4,
    }

    # 5-fold cross-validation on training split
    kf = KFold(n_splits=5, shuffle=True, random_state=SEED)
    cv_rmses = []
    for fold, (tr_idx, va_idx) in enumerate(kf.split(X_train), 1):
        m = xgb.XGBRegressor(**params)
        m.fit(X_train[tr_idx], y_train[tr_idx], eval_set=[(X_train[va_idx], y_train[va_idx])], verbose=False)
        preds = np.clip(m.predict(X_train[va_idx]), 0.0, 100.0)
        rmse = float(np.sqrt(mean_squared_error(y_train[va_idx], preds)))
        cv_rmses.append(rmse)
    print(f"[XGBoost Training] 5-Fold CV RMSE: {np.mean(cv_rmses):.3f} +/- {np.std(cv_rmses):.3f}")

    # Train final model
    model = xgb.XGBRegressor(**params)
    model.fit(X_train, y_train, eval_set=[(X_test, y_test)], verbose=False)

    y_pred = np.clip(model.predict(X_test), 0.0, 100.0)
    rmse = float(np.sqrt(mean_squared_error(y_test, y_pred)))
    mae = float(mean_absolute_error(y_test, y_pred))
    r2 = float(r2_score(y_test, y_pred))

    y_true_tier = [score_to_tier(v) for v in y_test]
    y_pred_tier = [score_to_tier(v) for v in y_pred]
    tier_acc = float(accuracy_score(y_true_tier, y_pred_tier))
    tier_f1 = float(f1_score(y_true_tier, y_pred_tier, average="macro"))

    # Save native XGBoost Booster JSON
    MODELS_DIR.mkdir(exist_ok=True)
    out_path = MODELS_DIR / "xgboost_severity.json"
    booster = model.get_booster()
    booster.feature_names = XGBOOST_FEATURE_ORDER
    booster.save_model(str(out_path))

    # Reload verification & latency check
    reloaded = xgb.Booster()
    reloaded.load_model(str(out_path))
    dtest = xgb.DMatrix(X_test[:1], feature_names=XGBOOST_FEATURE_ORDER)
    t_inf = time.perf_counter()
    _ = reloaded.predict(dtest)
    inf_ms = round((time.perf_counter() - t_inf) * 1000, 3)

    # Top feature importances
    importances = model.feature_importances_
    top_features = sorted(
        [(name, round(float(imp), 4)) for name, imp in zip(XGBOOST_FEATURE_ORDER, importances)],
        key=lambda x: x[1],
        reverse=True,
    )

    elapsed_s = round(time.perf_counter() - t0, 2)
    metrics = {
        "rmse": round(rmse, 4),
        "mae": round(mae, 4),
        "r2_score": round(r2, 4),
        "cv_rmse_mean": round(float(np.mean(cv_rmses)), 4),
        "severity_tier_accuracy": round(tier_acc, 4),
        "f1_score": round(tier_f1, 4),
    }
    print(f"[XGBoost Evaluation] {metrics} | latency={inf_ms}ms | trained in {elapsed_s}s")
    print(f"[XGBoost Top Features] {top_features[:6]}")

    meta = {
        "model_name": "XGBoost_Infrastructure_Severity",
        "model_version": "2.0.0",
        "framework": "XGBoost",
        "feature_order": XGBOOST_FEATURE_ORDER,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "training_seconds": elapsed_s,
        "cpu_inference_ms": inf_ms,
        "metrics": metrics,
        "feature_importances": dict(top_features),
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    metrics_path = MODELS_DIR / "xgboost_severity_metrics.json"
    metrics_path.write_text(json.dumps(meta, indent=2))
    print(f"[Export] Saved {out_path} ({out_path.stat().st_size / 1e6:.2f} MB) and {metrics_path}")


if __name__ == "__main__":
    main()

