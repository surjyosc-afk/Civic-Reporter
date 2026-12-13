
from pathlib import Path
from collections import defaultdict
from ultralytics import YOLO
from PIL import Image
import csv

BASE = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE / "backend" / "weights" / "civic_yolo.pt"
IMAGE_DIR = BASE / "backend" / "dataset" / "images" / "val"
LABEL_DIR = BASE / "backend" / "dataset" / "labels" / "val"

CONFIDENCE_THRESHOLDS = [0.15, 0.25, 0.35, 0.50]
IOU_THRESHOLD = 0.50
IMAGE_SIZE = 512

def calculate_iou(a, b):
    x1 = max(a[0], b[0])
    y1 = max(a[1], b[1])
    x2 = min(a[2], b[2])
    y2 = min(a[3], b[3])

    intersection = max(0, x2-x1) * max(0, y2-y1)

    area_a = max(0, a[2]-a[0]) * max(0, a[3]-a[1])
    area_b = max(0, b[2]-b[0]) * max(0, b[3]-b[1])

    union = area_a + area_b - intersection
    return intersection / union if union else 0.0


def load_ground_truth(label_path, width, height):
    boxes = []

    if not label_path.exists():
        return boxes

    for line in label_path.read_text().splitlines():
        if not line.strip():
            continue

        cls, cx, cy, w, h = map(float, line.split())

        x1 = (cx - w / 2) * width
        y1 = (cy - h / 2) * height
        x2 = (cx + w / 2) * width
        y2 = (cy + h / 2) * height

        boxes.append([x1, y1, x2, y2])

    return boxes


def match_detections(predictions, ground_truth):
    candidates = []

    for pi, pred in enumerate(predictions):
        for gi, gt in enumerate(ground_truth):
            iou = calculate_iou(pred["box"], gt)
            if iou >= IOU_THRESHOLD:
                candidates.append((iou, pi, gi))

    candidates.sort(reverse=True)

    used_predictions = set()
    used_ground_truth = set()
    matched = []

    for iou, pi, gi in candidates:
        if pi not in used_predictions and gi not in used_ground_truth:
            used_predictions.add(pi)
            used_ground_truth.add(gi)
            matched.append((pi, gi, iou))

    tp = len(matched)
    fp = len(predictions) - tp
    fn = len(ground_truth) - tp

    return tp, fp, fn, matched


def main():
    model = YOLO(str(MODEL_PATH))
    image_paths = sorted(
        list(IMAGE_DIR.glob("*.jpg")) +
        list(IMAGE_DIR.glob("*.jpeg")) +
        list(IMAGE_DIR.glob("*.png"))
    )

    if not image_paths:
        raise RuntimeError(f"No images found in {IMAGE_DIR}")

    print(f"Evaluating {len(image_paths)} images...")
    print("Running model inference once at confidence 0.001")

    # Low confidence inference lets us reuse predictions
    # for every threshold without rerunning the model.
    all_predictions = {}

    for index, image_path in enumerate(image_paths, start=1):
        result = model.predict(
            source=str(image_path),
            conf=0.001,
            imgsz=IMAGE_SIZE,
            device=0,
            verbose=False
        )[0]

        boxes = result.boxes.xyxy.cpu().tolist()
        scores = result.boxes.conf.cpu().tolist()

        all_predictions[image_path.name] = [
            {"box": box, "confidence": score}
            for box, score in zip(boxes, scores)
        ]

        if index % 50 == 0 or index == len(image_paths):
            print(f"Processed {index}/{len(image_paths)} images")

    rows = []
    summaries = {}

    for threshold in CONFIDENCE_THRESHOLDS:
        total_tp = total_fp = total_fn = 0
        difficult_images = []

        for image_path in image_paths:
            with Image.open(image_path) as image:
                width, height = image.size

            label_path = LABEL_DIR / (image_path.stem + ".txt")
            gt = load_ground_truth(label_path, width, height)

            predictions = [
                p for p in all_predictions[image_path.name]
                if p["confidence"] >= threshold
            ]

            tp, fp, fn, matched = match_detections(predictions, gt)

            total_tp += tp
            total_fp += fp
            total_fn += fn

            if fp or fn:
                difficult_images.append({
                    "image": image_path.name,
                    "tp": tp,
                    "fp": fp,
                    "fn": fn
                })

        precision = total_tp / (total_tp + total_fp) if total_tp + total_fp else 0
        recall = total_tp / (total_tp + total_fn) if total_tp + total_fn else 0
        f1 = (
            2 * precision * recall / (precision + recall)
            if precision + recall else 0
        )

        summaries[threshold] = {
            "TP": total_tp,
            "FP": total_fp,
            "FN": total_fn,
            "Precision": precision,
            "Recall": recall,
            "F1": f1
        }

        for image in difficult_images:
            rows.append({
                "threshold": threshold,
                **image
            })

    print("\n========== DATASET RESULTS ==========")
    print(f"Images evaluated: {len(image_paths)}")
    print(f"IoU threshold: {IOU_THRESHOLD}")

    print(
        f"\n{'Conf':<8}{'TP':<8}{'FP':<8}{'FN':<8}"
        f"{'Precision':<13}{'Recall':<13}{'F1':<10}"
    )

    for threshold, metrics in summaries.items():
        print(
            f"{threshold:<8.2f}"
            f"{metrics['TP']:<8}"
            f"{metrics['FP']:<8}"
            f"{metrics['FN']:<8}"
            f"{metrics['Precision']:<13.4f}"
            f"{metrics['Recall']:<13.4f}"
            f"{metrics['F1']:<10.4f}"
        )

    best_threshold = max(
        summaries,
        key=lambda t: summaries[t]["F1"]
    )

    print(f"\nBest F1 threshold: {best_threshold:.2f}")
    print("Best metrics:", summaries[best_threshold])

    output_path = BASE / "backend" / "evaluation_errors.csv"

    with output_path.open("w", newline="") as file:
        writer = csv.DictWriter(
            file,
            fieldnames=["threshold", "image", "tp", "fp", "fn"]
        )
        writer.writeheader()
        writer.writerows(rows)

    print(f"\nError report saved to: {output_path}")


if __name__ == "__main__":
    main()
