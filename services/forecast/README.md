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
