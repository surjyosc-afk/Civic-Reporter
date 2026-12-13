import math

from shapely.geometry import Point, shape
from sqlalchemy.orm import Session

from .config import CATEGORIES, settings
from .models import Report, Ward


def find_ward(db: Session, lat: float, lng: float) -> Ward | None:
    """Point-in-polygon against ward boundaries; falls back to the nearest ward."""
    wards = db.query(Ward).all()
    if not wards:
        return None
    pt = Point(lng, lat)
    shapes = [(w, shape(w.boundary)) for w in wards]
    for ward, poly in shapes:
        if poly.contains(pt):
            return ward
    return min(shapes, key=lambda s: s[1].distance(pt))[0]


def department_for(category: str) -> str:
    return CATEGORIES.get(category, CATEGORIES["other"])[1]


def haversine_m(lat1, lon1, lat2, lon2) -> float:
    r = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def find_duplicate(db: Session, category: str, lat: float, lng: float, exclude_id: int | None = None) -> Report | None:
    """Open report of the same category within the duplicate radius."""
    box = settings.duplicate_radius_m / 111_000 * 1.5
    candidates = (
        db.query(Report)
        .filter(Report.category == category, Report.duplicate_of.is_(None),
                Report.status.notin_(["resolved", "rejected"]), Report.id != (exclude_id or -1),
                Report.latitude.between(lat - box, lat + box),
                Report.longitude.between(lng - box, lng + box))
        .all()
    )
    nearby = [(haversine_m(lat, lng, c.latitude, c.longitude), c) for c in candidates]
    nearby = [n for n in nearby if n[0] <= settings.duplicate_radius_m]
    return min(nearby, key=lambda n: n[0])[1] if nearby else None
