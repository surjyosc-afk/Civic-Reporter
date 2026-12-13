from pathlib import Path
import shutil
from ultralytics import YOLO


def main():
    base_dir = Path(__file__).resolve().parent
    data_yaml = base_dir / "dataset" / "data.yaml"
    weights_dir = base_dir / "weights"
    weights_dir.mkdir(exist_ok=True)

    print("Loading pretrained YOLOv8n model...", flush=True)
    model = YOLO("yolov8n.pt")

    print("Starting pothole training on NVIDIA GPU...", flush=True)

    model.train(
        data=str(data_yaml),
        epochs=5,
        imgsz=416,
        batch=4,
        device=0,
        workers=0,
        patience=3,
        project=str(base_dir / "runs"),
        name="pothole",
        exist_ok=True,
        plots=True
    )

    best_weights = base_dir / "runs" / "pothole" / "weights" / "best.pt"
    final_weights = weights_dir / "civic_yolo.pt"

    if not best_weights.exists():
        raise FileNotFoundError(f"Checkpoint missing: {best_weights}")

    shutil.copy2(best_weights, final_weights)
    print(f"SUCCESS! Model saved to: {final_weights}", flush=True)


if __name__ == "__main__":
    main()
