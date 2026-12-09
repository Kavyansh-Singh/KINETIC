from __future__ import annotations
import os
from pathlib import Path
from typing import Literal
import joblib
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, ConfigDict

VERSION = os.getenv("MODEL_VERSION", "kinetic-crowd-v1")
MODEL_DIR = Path(os.getenv("MODEL_DIR", Path(__file__).parent / "models"))
FEATURES = ["occupancy", "lag_1", "lag_3", "lag_5", "inflow", "outflow",
            "area_m2", "queue_length", "avg_speed", "neighbor_occupancy",
            "neighbor_density", "neighbor_inflow"]
HORIZONS = (1, 3, 5)

app = FastAPI(title="KINETIC Crowd Forecast API", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
                   allow_credentials=False, allow_methods=["GET", "POST"], allow_headers=["*"])

class Neighbour(BaseModel):
    occupancy: float = Field(ge=0)
    area_m2: float = Field(gt=0)
    inflow: float = Field(default=0, ge=0)

class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    run_id: str | None = None
    zone_id: str = Field(min_length=1, max_length=100)
    current_occupancy: float = Field(ge=0)
    occupancy_lags: list[float] = Field(min_length=3, max_length=3)
    inflow_per_min: float = Field(ge=0)
    outflow_per_min: float = Field(ge=0)
    area_m2: float = Field(gt=0)
    queue_length: float = Field(ge=0)
    average_speed_mps: float = Field(ge=0, le=10)
    neighbours: list[Neighbour] = Field(default_factory=list, max_length=12)

class Forecast(BaseModel):
    horizon_minutes: Literal[1, 3, 5]
    predicted_occupancy: float
    predicted_density_per_m2: float
    model_version: str
    data_source: str
    method: str

class PredictionResponse(BaseModel):
    zone_id: str
    forecasts: list[Forecast]

def _features(payload: PredictionRequest) -> np.ndarray:
    neighbour_occ = sum(n.occupancy for n in payload.neighbours)
    neighbour_area = sum(n.area_m2 for n in payload.neighbours)
    neighbour_inflow = sum(n.inflow for n in payload.neighbours)
    neighbour_density = neighbour_occ / neighbour_area if neighbour_area else 0.0
    row = [payload.current_occupancy, *payload.occupancy_lags,
           payload.inflow_per_min, payload.outflow_per_min, payload.area_m2,
           payload.queue_length, payload.average_speed_mps, neighbour_occ,
           neighbour_density, neighbour_inflow]
    return np.asarray(row, dtype=float).reshape(1, -1)

def _baseline(p: PredictionRequest, horizon: int) -> float:
    # Deterministic conservation-of-flow baseline; rates are people/minute.
    return max(0.0, p.current_occupancy + horizon * (p.inflow_per_min - p.outflow_per_min))

@app.get("/health")
def health():
    available = [h for h in HORIZONS if (MODEL_DIR / f"model_{h}m.joblib").exists()]
    return {"status": "ok", "model_version": VERSION, "available_horizons": available}

@app.post("/predict", response_model=PredictionResponse)
def predict(payload: PredictionRequest):
    x = _features(payload)
    forecasts = []
    for horizon in HORIZONS:
        model_path = MODEL_DIR / f"model_{horizon}m.joblib"
        if model_path.exists():
            try:
                artifact = joblib.load(model_path)
                prediction = float(artifact["model"].predict(x)[0])
                method = "scikit-learn"
                model_version = artifact.get("model_version", VERSION)
                source = artifact.get("data_source", "synthetic_simulation_telemetry")
            except Exception as exc:
                raise HTTPException(status_code=503, detail=f"Model {horizon}m unavailable: {exc}") from exc
        else:
            prediction = _baseline(payload, horizon)
            method, model_version, source = "mathematical_baseline", VERSION, "live_request_telemetry"
        prediction = max(0.0, prediction)
        forecasts.append(Forecast(horizon_minutes=horizon, predicted_occupancy=round(prediction, 2),
            predicted_density_per_m2=round(prediction / payload.area_m2, 4),
            model_version=model_version, data_source=source, method=method))
    return PredictionResponse(zone_id=payload.zone_id, forecasts=forecasts)
