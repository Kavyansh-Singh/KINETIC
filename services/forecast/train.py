"""Train one occupancy regressor per horizon from exported simulation telemetry.

CSV schema: run_id, timestamp, zone_id, occupancy, inflow, outflow, area_m2,
queue_length, avg_speed, neighbor_occupancy, neighbor_area_m2, neighbor_inflow.
Each row is one zone observation at one simulation timestamp.
"""
from __future__ import annotations
import argparse, json
from pathlib import Path
import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error
from sklearn.model_selection import GroupShuffleSplit

FEATURES = ["occupancy", "lag_1", "lag_3", "lag_5", "inflow", "outflow",
            "area_m2", "queue_length", "avg_speed", "neighbor_occupancy",
            "neighbor_density", "neighbor_inflow"]
REQUIRED = ["run_id", "timestamp", "zone_id", "occupancy", "inflow", "outflow",
            "area_m2", "queue_length", "avg_speed", "neighbor_occupancy",
            "neighbor_area_m2", "neighbor_inflow"]

def build_examples(raw: pd.DataFrame, horizon: int) -> pd.DataFrame:
    missing = set(REQUIRED) - set(raw.columns)
    if missing:
        raise ValueError(f"Missing telemetry columns: {sorted(missing)}")
    raw = raw.copy()
    raw["timestamp"] = pd.to_numeric(raw["timestamp"], errors="raise")
    raw = raw.sort_values(["run_id", "zone_id", "timestamp"])
    grouped = raw.groupby(["run_id", "zone_id"], sort=False)
    for lag in (1, 3, 5):
        raw[f"lag_{lag}"] = grouped["occupancy"].shift(lag)
    raw["neighbor_density"] = raw["neighbor_occupancy"] / raw["neighbor_area_m2"].replace(0, np.nan)
    raw["target"] = grouped["occupancy"].shift(-horizon)
    raw = raw.replace([np.inf, -np.inf], np.nan)
    return raw.dropna(subset=FEATURES + ["target"])

def evaluate(y, pred):
    return {"mae": round(float(mean_absolute_error(y, pred)), 4),
            "rmse": round(float(np.sqrt(mean_squared_error(y, pred))), 4)}

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", default="data/simulation_telemetry.csv")
    parser.add_argument("--out", default="models")
    args = parser.parse_args()
    raw = pd.read_csv(args.csv)
    if raw["run_id"].nunique() < 4:
        raise SystemExit("Need at least four independent run_id values for grouped train/validation/test.")
    # Hold out complete runs for final test; no run can leak across partitions.
    test_split = GroupShuffleSplit(n_splits=1, test_size=.2, random_state=41)
    trainval_idx, test_idx = next(test_split.split(raw, groups=raw["run_id"]))
    trainval = raw.iloc[trainval_idx].copy()
    test_runs = raw.iloc[test_idx].copy()
    # Grouped validation split on remaining independent runs; ordering within each run is preserved.
    val_split = GroupShuffleSplit(n_splits=1, test_size=.2, random_state=17)
    train_idx, val_idx = next(val_split.split(trainval, groups=trainval["run_id"]))
    train_raw, val_raw = trainval.iloc[train_idx], trainval.iloc[val_idx]
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    report = {"data_source": "exported_synthetic_simulation_telemetry", "run_counts": {
        "train": int(train_raw.run_id.nunique()), "validation": int(val_raw.run_id.nunique()),
        "test": int(test_runs.run_id.nunique())}, "horizons": {}}
    for horizon in (1, 3, 5):
        tr, va, te = (build_examples(frame, horizon) for frame in (train_raw, val_raw, test_runs))
        if min(len(tr), len(va), len(te)) == 0:
            raise SystemExit(f"Not enough contiguous observations for {horizon}-minute horizon.")
        model = HistGradientBoostingRegressor(max_iter=160, learning_rate=.06,
            max_leaf_nodes=15, l2_regularization=1.0, random_state=42)
        model.fit(tr[FEATURES], tr["target"])
        val_pred = model.predict(va[FEATURES])
        test_pred = model.predict(te[FEATURES])
        # Flow baseline is the same deterministic occupancy conservation equation.
        base = np.maximum(0, te["occupancy"].to_numpy() +
            horizon * (te["inflow"].to_numpy() - te["outflow"].to_numpy()))
        report["horizons"][str(horizon)] = {
            "validation": evaluate(va["target"], val_pred),
            "test_model": evaluate(te["target"], test_pred),
            "test_flow_baseline": evaluate(te["target"], base),
            "test_rows": len(te)}
        joblib.dump({"model": model, "model_version": "kinetic-crowd-v1",
            "data_source": "exported_synthetic_simulation_telemetry",
            "features": FEATURES, "horizon_minutes": horizon}, out / f"model_{horizon}m.joblib")
    (out / "evaluation.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))

if __name__ == "__main__":
    main()
