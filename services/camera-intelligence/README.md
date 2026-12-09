# KINETIC Camera Intelligence

Privacy-preserving zone-level crowd observation using Ultralytics YOLOv8n person detection, OpenCV video decoding/annotation and Ultralytics ByteTrack (`bytetrack.yaml`). No face recognition, identity inference, saved footage, or retained IDs. Track IDs exist only within one processing session.

## Run

```bash
cd services/camera-intelligence
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
# Place official lightweight yolov8n.pt weights here, or set YOLO_MODEL_PATH.
uvicorn app:app --reload --port 8001
```

Missing weights or model dependencies return HTTP 503; the service does not silently invent detections or download weights automatically. Configure CORS_ORIGINS for the frontend. Maximum upload defaults to 200 MB (CAMERA_MAX_UPLOAD_BYTES).

## API

POST `/analyze` multipart fields: `file`, `zone_id`, `region_json` (`x,y,width,height` normalized), `line_json` (`y` normalized; direction `both|up|down`), `confidence` (0.05–0.95), `sample_every` and `area_m2`. MP4, MOV, M4V, AVI, MKV and WebM (for browsers recording webcam clips) are accepted. Response includes annotated JPEG frames, anonymous temporary track counts, occupancy estimate, line crossings and telemetry.

The source file is staged only in a temporary file for decoding and deleted in `finally`. No original or annotated video is persisted.

## Shared telemetry contract and caveats

The `telemetry` object uses simulator/forecast field names: `zone_id`, `current_occupancy`, `occupancy_lags`, `inflow_per_min`, `outflow_per_min`, `area_m2`, `queue_length`, `average_speed_mps`, `neighbours`. It adds `data_source: camera_observed_estimates` and observation metadata. Synthetic simulation data is labelled separately as `synthetic_simulation_telemetry`.

The operator supplies zone area. Historical lags are repeated current occupancy because a single uploaded clip does not provide verified one-, three- and five-minute prior samples. Monocular pixel tracks are not calibrated to metres/second, so speed is 0; queue length is 0 until queue geometry is defined. Counts are detections in a 2D region, not guaranteed unique people under occlusion. Line direction is image top-to-bottom / bottom-to-top, not real-world ingress/egress unless camera orientation is calibrated. Treat output as an estimate, not a safety-certified count.

Unsupported extensions/codecs, invalid metadata, oversize uploads, empty frames, low/no confident detections and unavailable weights produce explicit errors or warnings.
