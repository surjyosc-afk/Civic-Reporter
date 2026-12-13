from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _resolve_backend_path(raw: str) -> Path:
    p = Path(raw)
    if p.is_absolute():
        return p
    direct = BACKEND_DIR / p
    if direct.exists():
        return direct
    if p.parts and p.parts[0] == "backend":
        stripped = BACKEND_DIR / Path(*p.parts[1:])
        if stripped.exists():
            return stripped
        return stripped
    return direct


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = f"sqlite:///{(BACKEND_DIR / 'civic.db').as_posix()}"
    secret_key: str = "change-me-in-production"
    access_token_minutes: int = 60 * 24
    upload_dir: str = "uploads"
    max_upload_mb: int = 10
    yolo_weights: str = "weights/civic_yolo.pt"
    yolo_conf: float = 0.35
    cors_origins: str = "http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174"
    duplicate_radius_m: float = 30.0
    min_blur_score: float = 60.0      # Laplacian variance; lower = blurrier
    min_brightness: float = 35.0      # 0-255 mean gray

    @property
    def resolved_upload_dir(self) -> str:
        p = Path(self.upload_dir)
        return str(p if p.is_absolute() else (BACKEND_DIR / p))

    @property
    def resolved_yolo_weights(self) -> str:
        return str(_resolve_backend_path(self.yolo_weights))


settings = Settings()

# category -> (label, municipal department that handles it)
CATEGORIES = {
    "pothole": ("Pothole", "Roads & Infrastructure"),
    "broken_streetlight": ("Broken streetlight", "Electrical & Lighting"),
    "garbage_overflow": ("Overflowing garbage bin", "Solid Waste Management"),
    "other": ("Other", "General Administration"),
}
STATUSES = ["submitted", "verified", "needs_review", "in_progress", "resolved", "rejected", "duplicate"]

