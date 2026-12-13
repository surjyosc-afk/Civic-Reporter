"""Image verification: OpenCV quality checks, perceptual hashing, EXIF GPS, and YOLO classification.

The YOLO model must be trained on three classes named exactly:
    pothole, broken_streetlight, garbage_overflow
See train_yolo.py. Without weights the service still works: reports are accepted,
flagged "needs_review", and routed using the category the citizen picked.
"""
import logging
import os
from functools import lru_cache

import cv2
import numpy as np
from PIL import ExifTags, Image

from .config import settings

log = logging.getLogger("civic.ai")
KNOWN = {"pothole", "broken_streetlight", "garbage_overflow"}


# ---------- OpenCV quality checks ----------
def quality_check(path: str) -> dict:
    img = cv2.imread(path)
    if img is None:
        return {"ok": False, "issues": ["Image could not be read"], "blur": 0, "brightness": 0}
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    brightness = float(gray.mean())
    issues = []
    if min(h, w) < 240:
        issues.append("Image resolution is too low")
    if blur < settings.min_blur_score:
        issues.append("Photo is blurry")
    if brightness < settings.min_brightness:
        issues.append("Photo is too dark")
    if brightness > 245:
        issues.append("Photo is overexposed")
    return {"ok": not issues, "issues": issues, "blur": round(blur, 1),
            "brightness": round(brightness, 1), "width": w, "height": h}


def average_hash(path: str) -> str:
    """64-bit perceptual hash as 16 hex chars; used to spot re-uploads of the same photo."""
    img = cv2.imread(path, cv2.IMREAD_GRAYSCALE)
    if img is None:
        return "0" * 16
    small = cv2.resize(img, (8, 8), interpolation=cv2.INTER_AREA)
    bits = (small > small.mean()).flatten()
    return f"{int(''.join('1' if b else '0' for b in bits), 2):016x}"


def hamming(a: str, b: str) -> int:
    return bin(int(a, 16) ^ int(b, 16)).count("1")


# ---------- EXIF GPS ----------
def exif_gps(path: str) -> tuple[float, float] | None:
    try:
        exif = Image.open(path)._getexif() or {}
        gps_tag = next(k for k, v in ExifTags.TAGS.items() if v == "GPSInfo")
        info = exif.get(gps_tag)
        if not info:
            return None
        gps = {ExifTags.GPSTAGS.get(k, k): v for k, v in info.items()}

        def to_deg(v):
            d, m, s = (float(x) for x in v)
            return d + m / 60 + s / 3600

        lat = to_deg(gps["GPSLatitude"]) * (-1 if gps.get("GPSLatitudeRef") == "S" else 1)
        lng = to_deg(gps["GPSLongitude"]) * (-1 if gps.get("GPSLongitudeRef") == "W" else 1)
        return lat, lng
    except Exception:
        return None


# ---------- YOLO ----------
@lru_cache(maxsize=1)
def _model():
    weights_path = settings.resolved_yolo_weights
    if not os.path.exists(weights_path):
        log.warning("YOLO weights not found at %s; AI classification disabled", weights_path)
        return None
    from ultralytics import YOLO
    return YOLO(weights_path)


def classify(path: str) -> dict:
    """Returns {category, confidence, detections}. category is None when nothing is detected."""
    model = _model()
    if model is None:
        return {"category": None, "confidence": None, "detections": [], "model_loaded": False}
    result = model.predict(path, conf=settings.yolo_conf, verbose=False)[0]
    detections, score = [], {}
    for box in result.boxes:
        name = result.names[int(box.cls)]
        conf = float(box.conf)
        x1, y1, x2, y2 = (round(float(v), 1) for v in box.xyxy[0])
        detections.append({"label": name, "confidence": round(conf, 3), "box": [x1, y1, x2, y2]})
        if name in KNOWN:
            score[name] = score.get(name, 0.0) + conf
    if not score:
        return {"category": None, "confidence": None, "detections": detections, "model_loaded": True}
    best = max(score, key=score.get)
    top = max(d["confidence"] for d in detections if d["label"] == best)
    return {"category": best, "confidence": round(top, 3), "detections": detections, "model_loaded": True}
