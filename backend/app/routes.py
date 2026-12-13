import os
import uuid
from collections import Counter

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from . import ai
from .config import CATEGORIES, STATUSES, settings
from .database import get_db
from .models import Report, StatusLog, User, Ward
from .routing import department_for, find_duplicate, find_ward
from .schemas import (LoginIn, LogOut, PublicPin, RegisterIn, ReportOut, StatusUpdateIn,
                      TokenOut, UserOut, WardOut)
from .security import create_token, current_user, hash_password, staff_only, verify_password

router = APIRouter(prefix="/api")
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}


# ---------------- auth ----------------
@router.post("/auth/register", response_model=TokenOut, status_code=201)
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == body.email.lower()).first():
        raise HTTPException(409, "An account with this email already exists")
    user = User(email=body.email.lower(), name=body.name, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    return TokenOut(access_token=create_token(user), user=UserOut.model_validate(user))


@router.post("/auth/login", response_model=TokenOut)
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect")
    return TokenOut(access_token=create_token(user), user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


# ---------------- helpers ----------------
def to_out(r: Report, with_logs=False) -> ReportOut:
    return ReportOut(
        id=r.id, category=r.category, category_label=CATEGORIES.get(r.category, CATEGORIES["other"])[0],
        department=r.department, description=r.description, latitude=r.latitude, longitude=r.longitude,
        image_url=f"/uploads/{r.image_path}", status=r.status, ward_id=r.ward_id,
        ward_name=r.ward.name if r.ward else None, user_category=r.user_category,
        ai_category=r.ai_category, ai_confidence=r.ai_confidence, ai_detections=r.ai_detections or [],
        quality=r.quality or {}, location_source=r.location_source, duplicate_of=r.duplicate_of,
        upvotes=r.upvotes, reporter=r.user.name if r.user else None,
        created_at=r.created_at, updated_at=r.updated_at,
        logs=[LogOut.model_validate(l) for l in r.logs] if with_logs else [],
    )


def log_status(db: Session, report: Report, status: str, note: str, actor: str):
    report.status = status
    db.add(StatusLog(report_id=report.id, status=status, note=note, actor=actor))


# ---------------- reports ----------------
@router.post("/reports", response_model=ReportOut, status_code=201)
async def create_report(
    image: UploadFile = File(...),
    latitude: str | None = Form(None),
    longitude: str | None = Form(None),
    description: str = Form("", max_length=1000),
    category: str | None = Form(None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    try:
        latitude = float(latitude) if latitude and latitude.strip() else None
        longitude = float(longitude) if longitude and longitude.strip() else None
    except ValueError:
        raise HTTPException(422, "Latitude and longitude must be valid numbers")

    if image.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Upload a JPEG, PNG or WebP photo")
    if category and category not in CATEGORIES:
        raise HTTPException(422, f"Unknown category. Use one of: {', '.join(CATEGORIES)}")
    data = await image.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"Photo is larger than {settings.max_upload_mb} MB")

    upload_dir = settings.resolved_upload_dir
    os.makedirs(upload_dir, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{image.content_type.split('/')[1].replace('jpeg', 'jpg')}"
    path = os.path.join(upload_dir, filename)
    with open(path, "wb") as f:
        f.write(data)

    # location: device GPS first, EXIF as backup. A report without a location can't be routed.
    source = "device"
    if latitude is None or longitude is None:
        gps = await run_in_threadpool(ai.exif_gps, path)
        if not gps:
            os.remove(path)
            raise HTTPException(422, "No location found. Turn on location access or drop a pin on the map")
        (latitude, longitude), source = gps, "exif"
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        os.remove(path)
        raise HTTPException(422, "Location is out of range")

    # AI verification (CPU-heavy, run off the event loop)
    quality = await run_in_threadpool(ai.quality_check, path)
    img_hash = await run_in_threadpool(ai.average_hash, path)
    verdict = await run_in_threadpool(ai.classify, path)

    ai_cat = verdict["category"]
    final_cat = ai_cat or category or "other"
    needs_review = (
        ai_cat is None
        or not quality["ok"]
        or (category and category != "other" and ai_cat and category != ai_cat)
    )
    notes = list(quality["issues"])
    if not verdict.get("model_loaded"):
        notes.append("AI model not loaded; category taken from citizen")
    elif ai_cat is None:
        notes.append("AI could not detect a known civic issue in the photo")
    elif category and category != "other" and category != ai_cat:
        notes.append(f"Citizen chose '{category}' but AI detected '{ai_cat}'")
    quality["notes"] = notes

    ward = find_ward(db, latitude, longitude)
    report = Report(
        user_id=user.id, ward_id=ward.id if ward else None, category=final_cat,
        department=department_for(final_cat), description=description.strip(),
        latitude=latitude, longitude=longitude, image_path=filename, image_hash=img_hash,
        user_category=category, ai_category=ai_cat, ai_confidence=verdict["confidence"],
        ai_detections=verdict["detections"], quality=quality, location_source=source,
    )
    db.add(report)
    db.flush()

    dup = find_duplicate(db, final_cat, latitude, longitude, exclude_id=report.id)
    if dup:
        report.duplicate_of = dup.id
        dup.upvotes += 1
        log_status(db, report, "duplicate", f"Merged into report #{dup.id} (same issue within "
                   f"{int(settings.duplicate_radius_m)} m)", "system")
    else:
        log_status(db, report, "submitted", "Report received", "system")
        if needs_review:
            log_status(db, report, "needs_review", "; ".join(notes) or "Flagged for manual check", "ai")
        else:
            log_status(db, report, "verified",
                       f"AI confirmed {final_cat} ({int((verdict['confidence'] or 0) * 100)}%). "
                       f"Routed to {report.department}, {ward.name if ward else 'unassigned ward'}", "ai")
    db.commit()
    report = db.query(Report).options(joinedload(Report.ward), joinedload(Report.user), joinedload(Report.logs)) \
        .get(report.id)
    return to_out(report, with_logs=True)


@router.get("/reports", response_model=list[ReportOut])
def list_reports(
    mine: bool = False,
    status: str | None = None,
    category: str | None = None,
    ward_id: int | None = None,
    limit: int = Query(100, le=500),
    offset: int = 0,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Report).options(joinedload(Report.ward), joinedload(Report.user))
    if user.role == "citizen" or mine:
        q = q.filter(Report.user_id == user.id)
    elif user.role == "officer":
        q = q.filter(Report.ward_id == user.ward_id)
        if user.department:
            q = q.filter(Report.department == user.department)
    if status:
        q = q.filter(Report.status == status)
    if category:
        q = q.filter(Report.category == category)
    if ward_id and user.role == "admin":
        q = q.filter(Report.ward_id == ward_id)
    rows = q.order_by(Report.created_at.desc()).offset(offset).limit(limit).all()
    return [to_out(r) for r in rows]


@router.get("/reports/public", response_model=list[PublicPin])
def public_pins(db: Session = Depends(get_db)):
    """Anonymous map pins: no photos, no reporter info."""
    rows = (
        db.query(Report)
        .options(joinedload(Report.ward))
        .filter(Report.duplicate_of.is_(None), Report.status.notin_(["rejected", "duplicate"]))
        .order_by(Report.created_at.desc())
        .limit(2000)
        .all()
    )
    return [
        PublicPin(
            id=r.id,
            category=r.category,
            category_label=CATEGORIES.get(r.category, CATEGORIES["other"])[0],
            department=r.department,
            status=r.status,
            latitude=r.latitude,
            longitude=r.longitude,
            ward_name=r.ward.name if r.ward else None,
            upvotes=r.upvotes,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.get("/reports/{report_id}", response_model=ReportOut)
def get_report(report_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    r = db.query(Report).options(joinedload(Report.ward), joinedload(Report.user), joinedload(Report.logs)) \
        .get(report_id)
    if not r:
        raise HTTPException(404, "Report not found")
    if user.role == "citizen" and r.user_id != user.id:
        raise HTTPException(403, "This report belongs to another resident")
    if user.role == "officer" and r.ward_id != user.ward_id:
        raise HTTPException(403, "This report is in another ward")
    return to_out(r, with_logs=True)


@router.patch("/reports/{report_id}/status", response_model=ReportOut)
def update_status(report_id: int, body: StatusUpdateIn, user: User = Depends(staff_only),
                  db: Session = Depends(get_db)):
    if body.status not in STATUSES or body.status in ("submitted", "duplicate"):
        raise HTTPException(422, "Choose verified, in_progress, resolved, rejected or needs_review")
    r = db.query(Report).options(joinedload(Report.ward), joinedload(Report.user)).get(report_id)
    if not r:
        raise HTTPException(404, "Report not found")
    if user.role == "officer" and r.ward_id != user.ward_id:
        raise HTTPException(403, "This report is in another ward")
    log_status(db, r, body.status, body.note, f"{user.name} ({user.role})")
    db.commit()
    r = (
        db.query(Report)
        .options(joinedload(Report.ward), joinedload(Report.user), joinedload(Report.logs))
        .get(report_id)
    )
    return to_out(r, with_logs=True)


# ---------------- wards & stats ----------------
@router.get("/wards", response_model=list[WardOut])
def wards(db: Session = Depends(get_db)):
    return db.query(Ward).order_by(Ward.code).all()


@router.get("/stats")
def stats(user: User = Depends(staff_only), db: Session = Depends(get_db)):
    q = db.query(Report).filter(Report.duplicate_of.is_(None))
    if user.role == "officer":
        q = q.filter(Report.ward_id == user.ward_id)
    rows = q.all()
    ward_names = {w.id: w.name for w in db.query(Ward).all()}
    open_rows = [r for r in rows if r.status not in ("resolved", "rejected")]
    resolved = [r for r in rows if r.status == "resolved"]
    avg_hours = (sum((r.updated_at - r.created_at).total_seconds() for r in resolved) / len(resolved) / 3600
                 if resolved else None)
    return {
        "total": len(rows),
        "open": len(open_rows),
        "avg_resolution_hours": round(avg_hours, 1) if avg_hours is not None else None,
        "by_status": dict(Counter(r.status for r in rows)),
        "by_category": dict(Counter(r.category for r in rows)),
        "by_ward": dict(Counter(ward_names.get(r.ward_id, "Unassigned") for r in open_rows)),
    }
