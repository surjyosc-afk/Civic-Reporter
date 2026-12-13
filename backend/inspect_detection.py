
from pathlib import Path
from ultralytics import YOLO
from PIL import Image

# Project paths
BASE = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE / "backend" / "weights" / "civic_yolo.pt"
IMAGE_PATH = BASE / "backend" / "dataset" / "images" / "val" / "India_000914.jpg"
LABEL_PATH = BASE / "backend" / "dataset" / "labels" / "val" / "India_000914.txt"

# Load image dimensions
with Image.open(IMAGE_PATH) as image:
    img_w, img_h = image.size

# Load ground-truth YOLO labels and convert to pixel XYXY
ground_truth = []

for line in LABEL_PATH.read_text().splitlines():
    cls, cx, cy, w, h = map(float, line.split())

    x1 = (cx - w / 2) * img_w
    y1 = (cy - h / 2) * img_h
    x2 = (cx + w / 2) * img_w
    y2 = (cy + h / 2) * img_h

    ground_truth.append([x1, y1, x2, y2])

# Run model at the same confidence threshold as before
model = YOLO(str(MODEL_PATH))
result = model.predict(
    source=str(IMAGE_PATH),
    conf=0.25,
    imgsz=512,
    device=0,
    verbose=False
)[0]

predictions = result.boxes.xyxy.cpu().tolist()
confidences = result.boxes.conf.cpu().tolist()

def calculate_iou(box_a, box_b):
    x1 = max(box_a[0], box_b[0])
    y1 = max(box_a[1], box_b[1])
    x2 = min(box_a[2], box_b[2])
    y2 = min(box_a[3], box_b[3])

    intersection = max(0, x2 - x1) * max(0, y2 - y1)

    area_a = (box_a[2] - box_a[0]) * (box_a[3] - box_a[1])
    area_b = (box_b[2] - box_b[0]) * (box_b[3] - box_b[1])

    union = area_a + area_b - intersection
    return intersection / union if union > 0 else 0.0

# Build all possible prediction/ground-truth matches
matches = []

for pred_idx, pred in enumerate(predictions):
    for gt_idx, gt in enumerate(ground_truth):
        iou = calculate_iou(pred, gt)
        matches.append((iou, pred_idx, gt_idx))

# Greedy one-to-one matching, highest IoU first
matches.sort(reverse=True)

used_predictions = set()
used_ground_truth = set()
valid_matches = []

for iou, pred_idx, gt_idx in matches:
    if iou < 0.5:
        break

    if pred_idx not in used_predictions and gt_idx not in used_ground_truth:
        used_predictions.add(pred_idx)
        used_ground_truth.add(gt_idx)
        valid_matches.append((pred_idx, gt_idx, iou))

print("\n========== DETECTION EVALUATION ==========")
print(f"Image: India_000914.jpg")
print(f"Image dimensions: {img_w} x {img_h}")
print(f"Ground-truth potholes: {len(ground_truth)}")
print(f"Predicted potholes: {len(predictions)}")

print("\nMATCHED DETECTIONS (IoU >= 0.50)")
for pred_idx, gt_idx, iou in valid_matches:
    print(
        f"Prediction {pred_idx + 1} -> Ground truth {gt_idx + 1} | "
        f"IoU: {iou:.3f} | Confidence: {confidences[pred_idx]:.3f}"
    )

false_positives = len(predictions) - len(used_predictions)
false_negatives = len(ground_truth) - len(used_ground_truth)

print("\n========== SUMMARY ==========")
print(f"True positives:  {len(valid_matches)}")
print(f"False positives: {false_positives}")
print(f"False negatives: {false_negatives}")

print("\nUnmatched predictions:", 
      [i + 1 for i in range(len(predictions)) if i not in used_predictions])

print("Missed ground truths:",
      [i + 1 for i in range(len(ground_truth)) if i not in used_ground_truth])

print("\nEvaluation complete.")
