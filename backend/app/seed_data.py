from sqlalchemy.orm import Session

from .models import User, Ward
from .security import hash_password


def _rect(s: float, w: float, n: float, e: float) -> dict:
    return {"type": "Polygon", "coordinates": [[[w, s], [e, s], [e, n], [w, n], [w, s]]]}


DEFAULT_WARDS = [
    ("W1", "Ward 1 - North Kolkata", _rect(22.55, 88.28, 22.70, 88.365)),
    ("W2", "Ward 2 - North East & Salt Lake", _rect(22.55, 88.365, 22.70, 88.50)),
    ("W3", "Ward 3 - South Kolkata", _rect(22.40, 88.28, 22.55, 88.365)),
    ("W4", "Ward 4 - South East & EM Bypass", _rect(22.40, 88.365, 22.55, 88.50)),
]


def ensure_seed_data(db: Session) -> None:
    """Seed initial wards and demo accounts when the database is empty."""
    if db.query(Ward).count() == 0:
        for code, name, boundary in DEFAULT_WARDS:
            db.add(Ward(code=code, name=name, boundary=boundary))
        db.flush()

    wards = {w.code: w for w in db.query(Ward).all()}

    def ensure_user(email: str, name: str, pw: str, role: str, ward_code: str | None = None):
        if not db.query(User).filter_by(email=email).first():
            db.add(
                User(
                    email=email,
                    name=name,
                    password_hash=hash_password(pw),
                    role=role,
                    ward_id=wards[ward_code].id if ward_code and ward_code in wards else None,
                )
            )

    ensure_user("admin@city.gov", "City Admin", "Admin@1234", "admin")
    for code in wards:
        ensure_user(f"officer.{code.lower()}@city.gov", f"Officer {code}", "Officer@1234", "officer", code)
    ensure_user("resident@example.com", "Demo Resident", "Resident@1234", "citizen")
    db.commit()
