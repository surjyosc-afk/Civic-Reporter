"""Creates sample wards (4 rough zones over Kolkata) and demo accounts.
Replace the boundaries with your city's real ward GeoJSON for production:
    Ward(code=..., name=..., boundary=<GeoJSON Polygon geometry, [lng, lat]>)
Run:  python seed.py
"""
from app.database import Base, SessionLocal, engine
from app.seed_data import ensure_seed_data

Base.metadata.create_all(bind=engine)

with SessionLocal() as db:
    ensure_seed_data(db)

print("Seeded wards and demo users.")
