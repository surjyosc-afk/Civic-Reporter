import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import Base, SessionLocal, engine
from .routes import router
from .seed_data import ensure_seed_data

os.makedirs(settings.resolved_upload_dir, exist_ok=True)
Base.metadata.create_all(bind=engine)
with SessionLocal() as db:
    ensure_seed_data(db)

app = FastAPI(title="Civic Issue Reporter", version="1.0.0")
origins = [o.strip() for o in settings.cors_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
app.mount("/uploads", StaticFiles(directory=settings.resolved_upload_dir), name="uploads")


@app.get("/health")
def health():
    return {
        "ok": True,
        "yolo_loaded": os.path.exists(settings.resolved_yolo_weights),
    }
