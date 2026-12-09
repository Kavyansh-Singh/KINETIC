# KINETIC crowd forecasting service

## Run locally
```bash
cd services/forecast
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python generate_demo_telemetry.py
python train.py --csv data/simulation_telemetry.csv
uvicorn app:app --reload --port 8000
```

The demo generator creates explicitly synthetic, deterministic multi-run telemetry. Replace it with the simulation export using the CSV schema below for project evaluation. The uploaded ShanghaiTech archive is only a dataset README/licence and is not used for training.

## Telemetry CSV contract
One row per zone per simulation minute: `run_id,timestamp,zone_id,occupancy,inflow,outflow,area_m2,queue_length,avg_speed,neighbor_occupancy,neighbor_area_m2,neighbor_inflow`.
Keep each simulation seed/scenario under a distinct `run_id`. Training holds out complete runs for test and uses a second grouped validation split. Within each run, rows are time-sorted and targets are shifted forward by 1, 3 or 5 samples (minutes).

## API
POST `/predict` with current occupancy, three lagged occupancies ordered [t-1,t-3,t-5], rates in people/minute, zone area, queue, speed and optional neighbour summaries. Returns one result per horizon with method, model version and data source. If a horizon artifact is absent, the API returns the deterministic flow baseline for that horizon.

```json
{"zone_id":"plaza","current_occupancy":120,"occupancy_lags":[116,108,99],"inflow_per_min":8,"outflow_per_min":5,"area_m2":1200,"queue_length":12,"average_speed_mps":1.1,"neighbours":[{"occupancy":60,"area_m2":800,"inflow":3}]}
```

Set `NEXT_PUBLIC_FORECAST_API_URL=http://localhost:8000` in the Next.js environment. Configure `CORS_ORIGINS` for deployed frontend origins. Do not expose the service publicly without authentication/rate limiting.

## Use the trained model with a saved venue

Run the forecast service and Next.js in separate terminals. On macOS, use
Python 3.11 or 3.12 for the pinned scientific dependencies. If the ML teammate
already trained the three models, copy their trusted model_1m.joblib,
model_3m.joblib, and model_5m.joblib files to services/forecast/models/ (or
configure MODEL_DIR). Artifacts are gitignored, so git pull alone does not
install trained weights. Only load trusted joblib files.

Check http://localhost:8000/health. available_horizons should be [1,3,5].
If no trained artifacts exist, the demo generator/training steps above create
a model trained on synthetic telemetry, not real-world crowd observations.
Use the teammate's actual training export when available.

Set NEXT_PUBLIC_FORECAST_API_URL=http://localhost:8000 in .env.local at
the repository root, restart Next.js, open a saved venue and press Play.
The live forecast appears below that venue's simulation canvas. The chart
uses whole-venue simulated telemetry (rolling one-minute flow rates, 1/3/5
minute occupancy lags, area, queues, speed). During warm-up missing lag
history uses the initial observation. Neighbour features are zero because
zone-level integration is pending. The model was designed for zone samples;
whole-venue forecasts may be out of the training distribution. The model
does not steer pedestrians. Forecasts are exploratory, not safety guidance.
A missing service/artifact is clearly labeled as mathematical baseline,
never as trained ML. Requests are serialized and coalesced; reset clears
old results. The dashboard demo is separate from live venue forecasts.
