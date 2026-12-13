from pathlib import Path
import shutil
from ultralytics import YOLO


def main():
    base_dir = Path(__file__).resolve().parent

    data_yaml = base_dir / "dataset" / "data.yaml"
    initial_weights = base_dir / "weights" / "civic_yolo.pt"

    print("Loading our previously trained pothole detector...", flush=True)

    model = YOLO(str(initial_weights))

    print("Starting 20-epoch fine-tuning...", flush=True)

    model.train(
        data=str(data_yaml),
        epochs=20,
        imgsz=512,
        batch=4,
        device=0,
        workers=0,
        patience=8,
        lr0=0.001,
        close_mosaic=5,
        project=str(base_dir / "runs"),
        name="pothole_finetune",
        exist_ok=True,
        plots=True
    )

    best = base_dir / "runs" / "pothole_finetune" / "weights" / "best.pt"
    output = base_dir / "weights" / "civic_yolo_finetuned.pt"

    if not best.exists():
        raise FileNotFoundError(f"Checkpoint missing: {best}")

    shutil.copy2(best, output)

    print(f"FINE-TUNING COMPLETE: {output}", flush=True)


if __name__ == "__main__":
    main()
