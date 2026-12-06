"""
Train a real PyTorch 2-Layer LSTM + Temporal Attention Predictive Maintenance Model
for multi-asset infrastructure degradation forecasting and export as TorchScript to
models/lstm_maintenance.pt.

Inputs:
  Sequence tensor [B, 8, 6] representing up to 8 chronological inspection states:
    0: risk_score / 100.0
    1: asset_age_years / 50.0
    2: traffic_multiplier / 1.5
    3: infrastructure_weight / 1.5
    4: rainfall_mm / 300.0
    5: delta_days / 180.0

Outputs:
  Tensor [B, 3] in [0, 1]:
    0: deterioration_probability (prob of hitting CRITICAL >= 75 within 90 days)
    1: projected_risk_90d / 100.0
    2: days_to_critical / 365.0 (Remaining Useful Life)
"""

import json
import random
import time
from pathlib import Path
from typing import Dict, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from sklearn.metrics import accuracy_score, mean_absolute_error, mean_squared_error, r2_score, roc_auc_score
from torch.utils.data import DataLoader, TensorDataset

ROOT_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT_DIR / "models"
SEED = 42
SEQ_LEN = 8
NUM_FEATURES = 6


def set_seed(seed: int = SEED):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


class InfrastructureDegradationLSTM(nn.Module):
    """
    2-Layer LSTM with Temporal Attention Pooling for multi-horizon infrastructure degradation
    forecasting. 100% TorchScript-compatible.
    """

    def __init__(self, input_size: int = NUM_FEATURES, hidden_size: int = 64, num_layers: int = 2):
        super().__init__()
        self.lstm = nn.LSTM(
            input_size=input_size,
            hidden_size=hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=0.15 if num_layers > 1 else 0.0,
        )
        self.attn = nn.Sequential(
            nn.Linear(hidden_size, 32),
            nn.Tanh(),
            nn.Linear(32, 1),
        )
        self.head = nn.Sequential(
            nn.Linear(hidden_size * 2, 64),
            nn.LayerNorm(64),
            nn.ReLU(inplace=True),
            nn.Dropout(0.1),
            nn.Linear(64, 32),
            nn.ReLU(inplace=True),
            nn.Linear(32, 3),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out, _ = self.lstm(x)  # [B, T, H]
        attn_weights = torch.softmax(self.attn(out), dim=1)  # [B, T, 1]
        context = torch.sum(out * attn_weights, dim=1)  # [B, H]
        last_hidden = out[:, -1, :]  # [B, H]
        combined = torch.cat([context, last_hidden], dim=1)  # [B, 2H]
        return torch.sigmoid(self.head(combined))


def simulate_degradation_trajectories(n_samples: int = 16000, seed: int = SEED) -> Tuple[np.ndarray, np.ndarray]:
    """
    Simulates realistic multi-step civil infrastructure degradation trajectories across
    ROAD, BRIDGE, FLYOVER, STREETLIGHT, and FOOTPATH assets using AASHTO/FHWA nonlinear
    wear curves, seasonal monsoon shocks, traffic axle loading, and cold-start sequences.
    """
    rng = np.random.default_rng(seed)

    # (infra_weight, base_wear_rate_per_30d)
    asset_specs = [
        (1.0, 2.8),   # ROAD: fast pothole/fatigue progression
        (1.5, 2.2),   # BRIDGE: steady structural fatigue, high consequence
        (1.4, 2.3),   # FLYOVER: elevated deck stress
        (0.9, 1.8),   # STREETLIGHT: slower corrosion/tilt wear
        (0.8, 1.9),   # FOOTPATH: moderate settlement/tile cracking
    ]
    traffic_choices = [1.0, 1.25, 1.5]

    X = np.zeros((n_samples, SEQ_LEN, NUM_FEATURES), dtype=np.float32)
    Y = np.zeros((n_samples, 3), dtype=np.float32)

    for i in range(n_samples):
        infra_w, base_rate = asset_specs[i % len(asset_specs)]
        traffic_m = float(rng.choice(traffic_choices, p=[0.25, 0.45, 0.30]))
        start_age = float(rng.uniform(0.5, 40.0))
        base_rain = float(np.clip(rng.gamma(2.0, 45.0), 5.0, 290.0))

        # Starting risk score (covers clean, low, medium, high, and critical regimes)
        score = float(rng.uniform(0.0, 82.0))
        age = start_age

        # 20% of training trajectories simulate cold-start (only 1-2 real observations padded)
        cold_start = rng.random() < 0.20
        actual_steps = int(rng.choice([1, 2])) if cold_start else SEQ_LEN
        pad_steps = SEQ_LEN - actual_steps

        # 15% include a mid-sequence maintenance repair reset
        had_repair = (not cold_start) and (rng.random() < 0.15)
        repair_step = int(rng.integers(2, SEQ_LEN - 2)) if had_repair else -1

        seq = np.zeros((SEQ_LEN, NUM_FEATURES), dtype=np.float32)
        age_factor_base = 1.0 + (age / 25.0) * 0.65
        traffic_factor = 0.75 + 0.45 * (traffic_m / 1.5)
        rain_factor = 0.85 + 0.55 * (base_rain / 300.0)

        # Build actual steps
        history_scores = []
        for s in range(actual_steps):
            delta_days = 0.0 if s == 0 else float(rng.uniform(14.0, 75.0))
            if s > 0:
                age += delta_days / 365.0
                if (s + pad_steps) == repair_step:
                    # Maintenance intervention drops score substantially
                    score = max(3.0, score * rng.uniform(0.18, 0.42))
                else:
                    # Nonlinear accelerating deterioration (AASHTO S-curve)
                    accel = 1.0 + 0.9 * (score / 100.0) ** 1.3
                    step_rain = float(np.clip(base_rain + rng.normal(0, 25.0), 0.0, 300.0))
                    step_rf = 0.85 + 0.55 * (step_rain / 300.0)
                    inc = base_rate * (delta_days / 30.0) * (1.0 + age / 35.0) * traffic_factor * step_rf * accel
                    score = float(np.clip(score + inc + rng.normal(0.0, 1.0), 0.0, 100.0))
            step_rain_val = float(np.clip(base_rain + rng.normal(0, 15.0), 0.0, 300.0))
            history_scores.append(score)
            idx = pad_steps + s
            seq[idx] = [
                score / 100.0,
                min(1.0, age / 50.0),
                traffic_m / 1.5,
                infra_w / 1.5,
                step_rain_val / 300.0,
                min(1.0, delta_days / 180.0),
            ]

        # Left-pad cold-start sequences with first observation (zero delta_days)
        for p in range(pad_steps):
            seq[p] = seq[pad_steps].copy()
            seq[p, 5] = 0.0

        # Estimate empirical velocity trend from recent observations
        if len(history_scores) >= 2:
            recent_slope = max(0.0, (history_scores[-1] - history_scores[-2]) / max(10.0, seq[-1, 5] * 180.0))
        else:
            recent_slope = 0.0

        # Ground-truth forward simulation over next 365 days (step = 15 days)
        sim_score = score
        sim_age = age
        score_90d = score
        days_to_critical = 365.0
        if sim_score >= 75.0:
            days_to_critical = max(7.0, 14.0 * (100.0 - sim_score) / 25.0)

        for day in range(15, 375, 15):
            sim_age += 15.0 / 365.0
            accel = 1.0 + 0.9 * (sim_score / 100.0) ** 1.3
            inc = (
                base_rate * 0.5 * (1.0 + sim_age / 35.0) * traffic_factor * rain_factor * accel
                + recent_slope * 4.0
            )
            sim_score = float(np.clip(sim_score + inc, 0.0, 100.0))
            if day == 90:
                score_90d = sim_score
            if sim_score >= 75.0 and days_to_critical == 365.0:
                days_to_critical = float(day)

        # Smooth calibrated probability of reaching CRITICAL within 90 days (or severe jump)
        logit = (score_90d - 64.0) / 11.5 + (0.35 if infra_w >= 1.4 else 0.0) + (0.25 if traffic_m >= 1.5 else 0.0)
        det_prob = float(1.0 / (1.0 + np.exp(-logit)))
        det_prob = float(np.clip(det_prob, 0.02, 0.99))

        X[i] = seq
        Y[i] = [det_prob, score_90d / 100.0, np.clip(days_to_critical, 7.0, 365.0) / 365.0]

    return X, Y


def score_to_tier(s: float) -> int:
    if s >= 75.0:
        return 3
    if s >= 50.0:
        return 2
    if s >= 25.0:
        return 1
    return 0


def main():
    set_seed(SEED)
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    print(f"[LSTM Training] Using device: {device}")

    t0 = time.perf_counter()
    X, Y = simulate_degradation_trajectories(n_samples=16000, seed=SEED)

    split = int(len(X) * 0.80)
    X_tr, Y_tr = X[:split], Y[:split]
    X_va, Y_va = X[split:], Y[split:]

    train_loader = DataLoader(TensorDataset(torch.from_numpy(X_tr), torch.from_numpy(Y_tr)), batch_size=128, shuffle=True)
    val_loader = DataLoader(TensorDataset(torch.from_numpy(X_va), torch.from_numpy(Y_va)), batch_size=256, shuffle=False)

    model = InfrastructureDegradationLSTM().to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=2.5e-3, weight_decay=1e-4)
    epochs = 28
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=5e-5)

    best_loss = float("inf")
    best_state = None

    for epoch in range(1, epochs + 1):
        model.train()
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            optimizer.zero_grad()
            preds = model(xb)
            loss = (
                1.0 * F.smooth_l1_loss(preds[:, 0], yb[:, 0], beta=0.05)
                + 1.5 * F.smooth_l1_loss(preds[:, 1], yb[:, 1], beta=0.05)
                + 1.0 * F.smooth_l1_loss(preds[:, 2], yb[:, 2], beta=0.05)
            )
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            optimizer.step()
        scheduler.step()

        model.eval()
        val_loss = 0.0
        with torch.no_grad():
            for xb, yb in val_loader:
                xb, yb = xb.to(device), yb.to(device)
                preds = model(xb)
                l = (
                    F.smooth_l1_loss(preds[:, 0], yb[:, 0], beta=0.05)
                    + 1.5 * F.smooth_l1_loss(preds[:, 1], yb[:, 1], beta=0.05)
                    + F.smooth_l1_loss(preds[:, 2], yb[:, 2], beta=0.05)
                )
                val_loss += l.item() * xb.size(0)
        val_loss /= len(X_va)
        if val_loss < best_loss:
            best_loss = val_loss
            best_state = {k: v.detach().cpu().clone() for k, v in model.state_dict().items()}

        if epoch == 1 or epoch % 7 == 0 or epoch == epochs:
            print(f"Epoch {epoch:02d}/{epochs} | val_loss={val_loss:.5f}")

    # Evaluate best model on held-out validation trajectories
    cpu_model = InfrastructureDegradationLSTM().cpu().eval()
    cpu_model.load_state_dict(best_state)
    with torch.no_grad():
        preds_va = cpu_model(torch.from_numpy(X_va)).numpy()

    prob_true, prob_pred = Y_va[:, 0], preds_va[:, 0]
    score_true, score_pred = Y_va[:, 1] * 100.0, preds_va[:, 1] * 100.0
    days_true, days_pred = Y_va[:, 2] * 365.0, preds_va[:, 2] * 365.0

    score_mae = float(mean_absolute_error(score_true, score_pred))
    score_rmse = float(np.sqrt(mean_squared_error(score_true, score_pred)))
    score_r2 = float(r2_score(score_true, score_pred))
    prob_mae = float(mean_absolute_error(prob_true, prob_pred))
    days_mae = float(mean_absolute_error(days_true, days_pred))
    tier_acc = float(accuracy_score([score_to_tier(s) for s in score_true], [score_to_tier(s) for s in score_pred]))
    crit_auc = float(roc_auc_score((score_true >= 75.0).astype(int), prob_pred))

    # Export TorchScript model
    MODELS_DIR.mkdir(exist_ok=True)
    out_path = MODELS_DIR / "lstm_maintenance.pt"
    dummy = torch.zeros(1, SEQ_LEN, NUM_FEATURES)
    traced = torch.jit.trace(cpu_model, dummy)
    traced.save(str(out_path))

    # Verify reload & latency
    reloaded = torch.jit.load(str(out_path), map_location="cpu").eval()
    t_inf = time.perf_counter()
    with torch.no_grad():
        out_check = reloaded(dummy)
    inf_ms = round((time.perf_counter() - t_inf) * 1000, 3)

    elapsed_s = round(time.perf_counter() - t0, 2)
    metrics = {
        "mae": round(prob_mae, 4),
        "projected_score_mae": round(score_mae, 4),
        "projected_score_rmse": round(score_rmse, 4),
        "r2_score": round(score_r2, 4),
        "days_to_critical_mae": round(days_mae, 2),
        "future_severity_accuracy": round(tier_acc, 4),
        "critical_escalation_auc": round(crit_auc, 4),
    }
    print(f"[LSTM Evaluation] {metrics} | out={out_check.tolist()} | CPU latency={inf_ms}ms | trained in {elapsed_s}s")

    meta = {
        "model_name": "LSTM_Predictive_Maintenance",
        "model_version": "2.0.0",
        "architecture": "2-Layer LSTM + Temporal Attention (TorchScript)",
        "seq_len": SEQ_LEN,
        "num_features": NUM_FEATURES,
        "train_trajectories": int(len(X_tr)),
        "val_trajectories": int(len(X_va)),
        "training_seconds": elapsed_s,
        "cpu_inference_ms": inf_ms,
        "metrics": metrics,
        "trained_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    metrics_path = MODELS_DIR / "lstm_maintenance_metrics.json"
    metrics_path.write_text(json.dumps(meta, indent=2))
    print(f"[Export] Saved {out_path} ({out_path.stat().st_size / 1e3:.1f} KB) and {metrics_path}")


if __name__ == "__main__":
    main()

