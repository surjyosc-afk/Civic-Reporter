# FixMyWard: Geotagged Civic Issue Reporting with AI Routing

Residents photograph a pothole, broken streetlight, or overflowing bin. The app pins the GPS location,
YOLOv8 + OpenCV verify the photo, and the report is routed to the right ward and municipal department.

## Architecture
- **Frontend:** React (Vite) + React Router + Leaflet / OpenStreetMap (`frontend/`)
- **Backend:** FastAPI + SQLAlchemy + Shapely + OpenCV + Ultralytics YOLOv8 (`backend/`)
- **Database:** SQLite (`backend/civic.db`) automatically for local dev, or PostgreSQL in production (`DATABASE_URL`)
- **Uploads:** Stored in `backend/uploads/` (swap for S3/GCS/Cloudinary for multi-instance production)

## Report Pipeline (`backend/app/routes.py::create_report`)
1. Validate photo type (JPEG/PNG/WebP) & size (<= 10 MB); read GPS from device or EXIF metadata.
2. OpenCV quality checks: Laplacian blur score, mean brightness, resolution (`width x height`).
3. YOLOv8 classification (`backend/weights/civic_yolo.pt`).
4. Ward lookup: point-in-polygon on ward GeoJSON (`Shapely`), nearest ward fallback.
5. Department routing: Roads & Infrastructure, Electrical & Lighting, Solid Waste Management, or General Administration.
6. Duplicate check: open report of same category within 30 m merges as `+1` upvote.
7. Status `verified` when AI agrees and quality passes, otherwise `needs_review`.
8. Every status change records a `status_logs` entry.

## Run Locally (Zero Docker Required)
```powershell
# 1. Backend (auto-creates backend/civic.db and seeds wards + demo users on startup)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload --port 8000

# 2. Frontend
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. API docs at `http://localhost:8000/docs`.

## Demo Logins (auto-seeded)
- **Resident:** `resident@example.com` / `Resident@1234`
- **Ward Officer:** `officer.w1@city.gov` / `Officer@1234` (`w1`–`w4`)
- **City Admin:** `admin@city.gov` / `Admin@1234`

## Deploy Fast
- **Frontend (`frontend/`):** Deploy to **Vercel** (`vercel.json` SPA rewrites included). Set `VITE_API_URL` to your live backend URL.
- **Backend (`backend/`):** Deploy to **Render** (`render.yaml` included) or **Railway** using `backend/Dockerfile`, with a managed PostgreSQL database and `CORS_ORIGINS` set to your Vercel domain.
