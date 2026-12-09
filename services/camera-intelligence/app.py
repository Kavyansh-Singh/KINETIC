from __future__ import annotations

import base64
import os
import tempfile
from pathlib import Path
from typing import Literal

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

APP_VERSION = "camera-intelligence-v1"
MAX_UPLOAD_BYTES = int(os.getenv("CAMERA_MAX_UPLOAD_BYTES", 200 * 1024 * 1024))
MODEL_PATH = os.getenv("YOLO_MODEL_PATH", "yolov8n.pt")

app = FastAPI(title="KINETIC Camera Intelligence", version=APP_VERSION)
app.add_middleware(CORSMiddleware, allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
                   allow_credentials=False, allow_methods=["GET", "POST"], allow_headers=["*"])

class RectRegion(BaseModel):
    # Normalised coordinates in [0, 1], relative to original frame dimensions.
    x: float = Field(ge=0, le=1)
    y: float = Field(ge=0, le=1)
    width: float = Field(gt=0, le=1)
    height: float = Field(gt=0, le=1)

class CountingLine(BaseModel):
    # A horizontal line at normalised y. Direction is measured top-to-bottom.
    y: float = Field(ge=0, le=1)
    direction: Literal["both", "down", "up"] = "both"

@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_PATH, "model_version": APP_VERSION,
            "weights_available": Path(MODEL_PATH).is_file()}

def _load_detector():
    if not Path(MODEL_PATH).is_file():
        raise HTTPException(status_code=503, detail=(
            f"YOLO weights not found at {MODEL_PATH}. Download the lightweight yolov8n.pt weights "
            "and set YOLO_MODEL_PATH to the local file. Weights are not downloaded automatically."))
    try:
        from ultralytics import YOLO
        return YOLO(MODEL_PATH)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=(
            f"YOLO weights/model unavailable ({MODEL_PATH}). Install ultralytics and place "
            "the lightweight yolov8n.pt weights at YOLO_MODEL_PATH. " + str(exc))) from exc

def _inside(cx: float, cy: float, region: RectRegion) -> bool:
    return region.x <= cx <= region.x + region.width and region.y <= cy <= region.y + region.height

def _jpeg_data_url(frame: np.ndarray) -> str:
    ok, encoded = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 78])
    if not ok:
        return ""
    return "data:image/jpeg;base64," + base64.b64encode(encoded.tobytes()).decode("ascii")

@app.post("/analyze")
async def analyze_video(
    file: UploadFile = File(...),
    zone_id: str = Form(..., min_length=1, max_length=100),
    region_json: str = Form('{"x":0.1,"y":0.1,"width":0.8,"height":0.8}'),
    line_json: str = Form('{"y":0.5,"direction":"both"}'),
    confidence: float = Form(0.35, ge=0.05, le=0.95),
    sample_every: int = Form(12, ge=1, le=120),
    area_m2: float = Form(1.0, gt=0),
):
    if not file.filename or Path(file.filename).suffix.lower() not in {".mp4", ".mov", ".m4v", ".avi", ".mkv", ".webm"}:
        raise HTTPException(415, "Unsupported video type. Upload MP4, MOV, M4V, AVI or MKV.")
    try:
        region, line = RectRegion.model_validate_json(region_json), CountingLine.model_validate_json(line_json)
    except Exception as exc:
        raise HTTPException(422, f"Invalid counting region or line: {exc}") from exc

    detector = _load_detector()
    temp_path = None
    cap = None
    try:
        # The uploaded footage is held only in a temporary file for decoding and is
        # deleted in finally; neither source nor annotated video is persisted.
        total = 0
        with tempfile.NamedTemporaryFile(suffix=Path(file.filename).suffix, delete=False) as tmp:
            temp_path = tmp.name
            while chunk := await file.read(1024 * 1024):
                total += len(chunk)
                if total > MAX_UPLOAD_BYTES:
                    raise HTTPException(413, f"Video exceeds {MAX_UPLOAD_BYTES // (1024*1024)} MB limit.")
                tmp.write(chunk)
        cap = cv2.VideoCapture(temp_path)
        if not cap.isOpened():
            raise HTTPException(415, "OpenCV could not decode this video. Check that it is a supported MP4/codec.")
        fps = cap.get(cv2.CAP_PROP_FPS) or 0
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        if fps <= 0 or frame_count <= 0:
            raise HTTPException(422, "Video metadata is invalid or the video contains no readable frames.")

        previous_y: dict[int, float] = {}
        active_ids: set[int] = set()
        seen_ids: set[int] = set()
        entered = exited = frames_read = low_conf_detections = 0
        occupancy_samples: list[tuple[float, int]] = []
        annotated_samples: list[dict] = []
        last_annotated = None
        width = height = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            frames_read += 1
            height, width = frame.shape[:2]
            result = detector.track(frame, persist=True, tracker="bytetrack.yaml", classes=[0],
                                    conf=confidence, verbose=False)[0]
            current: set[int] = set()
            if result.boxes is not None and result.boxes.xyxy is not None:
                boxes = result.boxes.xyxy.cpu().numpy()
                confs = result.boxes.conf.cpu().numpy() if result.boxes.conf is not None else np.ones(len(boxes))
                ids = result.boxes.id.int().cpu().tolist() if result.boxes.id is not None else []
                for idx, box in enumerate(boxes):
                    if idx >= len(ids):
                        continue
                    track_id = int(ids[idx])
                    score = float(confs[idx])
                    if score < confidence:
                        low_conf_detections += 1
                        continue
                    x1, y1, x2, y2 = map(float, box)
                    cx, cy = (x1 + x2) / 2 / width, y2 / height
                    if not _inside(cx, cy, region):
                        continue
                    current.add(track_id)
                    seen_ids.add(track_id)
                    old_y = previous_y.get(track_id)
                    if old_y is not None:
                        crossed_down = old_y < line.y <= cy
                        crossed_up = old_y > line.y >= cy
                        if crossed_down and line.direction in ("both", "down"):
                            entered += 1
                        elif crossed_up and line.direction in ("both", "up"):
                            exited += 1
                    previous_y[track_id] = cy
                    cv2.rectangle(frame, (int(x1), int(y1)), (int(x2), int(y2)), (38, 220, 180), 2)
                    cv2.putText(frame, f"ID {track_id} {score:.2f}", (int(x1), max(18, int(y1)-7)),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (38, 220, 180), 2)
            active_ids = current
            occupancy_samples.append((frames_read / fps, len(active_ids)))
            rx, ry = int(region.x * width), int(region.y * height)
            rw, rh = int(region.width * width), int(region.height * height)
            cv2.rectangle(frame, (rx, ry), (rx+rw, ry+rh), (255, 190, 40), 2)
            ly = int(line.y * height)
            cv2.line(frame, (rx, ly), (rx+rw, ly), (80, 150, 255), 2)
            cv2.putText(frame, f"{zone_id} | occupancy {len(active_ids)} | in {entered} out {exited}",
                        (16, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255,255,255), 2)
            last_annotated = frame
            if frames_read % sample_every == 0:
                annotated_samples.append({"frame": frames_read, "image": _jpeg_data_url(frame),
                                          "occupancy": len(active_ids)})
        if frames_read == 0 or last_annotated is None:
            raise HTTPException(422, "No frames could be decoded from this video.")
        if not seen_ids:
            warning = "No confident person tracks found. Try a clearer video or lower the confidence threshold slightly."
        else:
            warning = None
        duration_minutes = max(frames_read / fps / 60, 1 / 60)
        occupancy = len(active_ids)
        # Telemetry shape matches /predict and simulation events. Historical lags
        # are not inferred from sparse frames; current occupancy is repeated explicitly.
        inflow_rate, outflow_rate = entered / duration_mintes, exited / duration_minutes
        mean_speed = 0.0  # Monocular pixel tracks are not calibrated to metres/second.
        telemetry = {"zone_id": zone_id, "current_occupancy": occupancy,
                      "occupancy_lags": [occupancy, occupancy, occupancy],
                     "inflow_per_min": round(inflow_rate, 3), "outflow_per_min": round(outflow_rate, 3),
                     "area_m2": area_m2, "queue_length": 0, "average_speed_mps": mean_speed,
                     "neighbours": [], "data_source": "camera_observed_estimates",
                     "observation_confidence": "low" if warning else "detector_thresholded",
                     "observed_duration_seconds": round(frames_read / fps, 2)}
        return {"zone_id": zone_id, "model_version": APP_VERSION,
                "data_source": "camera_observed_estimates", "video_persisted": False,
                "frames_processed": frames_read, "duration_seconds": round(frames_read / fps, 2),
                "current_estimated_occupancy": occupancy, "unique_anonymous_track_ids": len(seen_ids),
                "line_crossings": {"entered": entered, "exited": exited},
                "confidence_threshold": confidence, "warning": warning,
                "annotated_frame": _jpeg_data_url(last_annotated),
                "sampled_frames": annotated_samples[-8:], "telemetry": telemetry}
    finally:
        if cap is not None:
            cap.release()
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)
        await file.close()
