import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, CATEGORIES, STATUS_LABEL } from "../api.js";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polygon,
  MapClickHandler,
  MapRecenter,
  pinIcon,
  matchWard,
  wardPolygonLatLngs,
  WARD_COLORS,
} from "../components/Map.jsx";

const DEFAULT_CENTER = { lat: 22.5726, lng: 88.3639 };

export default function Report() {
  const fileRef = useRef();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [pos, setPos] = useState(null);
  const [locMsg, setLocMsg] = useState("Finding your location...");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [wards, setWards] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    api.wards().then(setWards).catch(() => {});
    locate();
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function locate() {
    setLocMsg("Finding your location...");
    if (!navigator.geolocation) {
      return setLocMsg("Geolocation unavailable. Click anywhere on the map to drop a pin.");
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude });
        setLocMsg(`GPS locked (±${Math.round(p.coords.accuracy)} m). Drag the pin if needed.`);
      },
      () => {
        setLocMsg("Location permission blocked. Click the map to drop a pin.");
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  function applyFile(f) {
    if (!f) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
      return setErr("Please upload a JPEG, PNG, or WebP photo.");
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setResult(null);
    setErr("");
  }

  function pick(e) {
    applyFile(e.target.files?.[0]);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    applyFile(e.dataTransfer.files?.[0]);
  }

  const matchedWard = useMemo(
    () => (pos ? matchWard(wards, pos.lat, pos.lng) : null),
    [wards, pos]
  );

  async function submit(e) {
    e.preventDefault();
    if (!file) return setErr("Add a photo of the problem first.");
    if (!pos) return setErr("Set a location by allowing GPS or clicking on the map.");

    const form = new FormData();
    form.append("image", file);
    form.append("latitude", pos.lat);
    form.append("longitude", pos.lng);
    form.append("description", description);
    if (category) form.append("category", category);

    setBusy(true);
    setErr("");
    try {
      setResult(await api.createReport(form));
      setFile(null);
      setPreview("");
      setDescription("");
      setCategory("");
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return <Result r={result} onAgain={() => setResult(null)} />;
  }

  return (
    <section className="stack">
      <div className="page-head">
        <div>
          <div className="eyebrow">Citizen Dispatch</div>
          <h1>Report a civic issue</h1>
        </div>
        <p className="muted small">
          Upload photo → OpenCV blur & light check → YOLO detection → Ward & department routing.
        </p>
      </div>

      <form className="report" onSubmit={submit}>
        <section className="card">
          <h2>1. Photo & Details</h2>

          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            onChange={pick}
            hidden
          />

          {preview ? (
            <div className="preview-wrap">
              <img className="preview" src={preview} alt="Your photo of the problem" />
              <div className="row between">
                <span className="muted small">{file?.name}</span>
                <button type="button" className="link" onClick={() => fileRef.current.click()}>
                  Change photo
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className={`dropzone ${dragging ? "dragging" : ""}`}
              onClick={() => fileRef.current.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
            >
              <strong>Click or drag a photo here</strong>
              <span className="small muted">JPEG, PNG, or WebP up to 10 MB</span>
            </button>
          )}

          <div className="field-block">
            <span className="field-label">
              Category <span className="muted">(optional — AI checks the image)</span>
            </span>
            <div className="cat-grid">
              <button
                type="button"
                className={`cat-pill ${category === "" ? "active" : ""}`}
                onClick={() => setCategory("")}
              >
                Auto-detect (AI)
              </button>
              {Object.entries(CATEGORIES).map(([k, v]) => (
                <button
                  key={k}
                  type="button"
                  className={`cat-pill ${category === k ? "active" : ""}`}
                  onClick={() => setCategory(k)}
                >
                  <i className="dot" style={{ background: v.color }} />
                  {v.short}
                </button>
              ))}
            </div>
          </div>

          <label>
            Landmark / details
            <textarea
              rows={3}
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Opposite Metro gate 2, ~2 ft wide pothole filling with rainwater"
            />
            <span className="muted small">{description.length}/1000</span>
          </label>
        </section>

        <section className="card">
          <div className="row between">
            <h2>2. Pin Location</h2>
            <button type="button" className="link small" onClick={locate}>
              Use my GPS
            </button>
          </div>
          <p className="muted small">{locMsg}</p>

          <div className="map-box">
            <MapContainer
              className="map"
              center={[DEFAULT_CENTER.lat, DEFAULT_CENTER.lng]}
              zoom={12}
              scrollWheelZoom={true}
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {wards.map((w, idx) => (
                <Polygon
                  key={w.id}
                  positions={wardPolygonLatLngs(w.boundary)}
                  pathOptions={{
                    color: WARD_COLORS[idx % WARD_COLORS.length],
                    weight: 1.5,
                    fillOpacity: 0.05,
                    dashArray: "4 4",
                  }}
                />
              ))}
              <MapClickHandler onMapClick={(latlng) => setPos({ lat: latlng.lat, lng: latlng.lng })} />
              <MapRecenter position={pos} zoom={pos ? 16 : 12} />
              {pos && (
                <Marker
                  position={[pos.lat, pos.lng]}
                  icon={pinIcon("#0d9488", 9, true)}
                  draggable={true}
                  eventHandlers={{
                    dragend: (e) => {
                      const pt = e.target.getLatLng();
                      setPos({ lat: pt.lat, lng: pt.lng });
                    },
                  }}
                />
              )}
            </MapContainer>
          </div>

          <div className="route-preview">
            <div>
              <span className="small muted">Coordinates:</span>{" "}
              <span className="mono small">
                {pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : "Click map to drop pin"}
              </span>
            </div>
            <div>
              <span className="small muted">Predicted ward:</span>{" "}
              <strong className="small">
                {pos ? (matchedWard ? matchedWard.name : "Nearest ward (fallback)") : "—"}
              </strong>
            </div>
          </div>

          {err && (
            <p className="error" role="alert">
              {err}
            </p>
          )}

          <button className="primary" disabled={busy}>
            {busy ? "Running AI quality & routing..." : "Submit Report"}
          </button>
        </section>
      </form>
    </section>
  );
}

function Result({ r, onAgain }) {
  const flagged = r.status === "needs_review";
  return (
    <section className="card narrow">
      <div className="eyebrow">Submission Complete</div>
      <h1>{r.status === "duplicate" ? "Merged with nearby report" : "Report routed successfully"}</h1>
      <p className="muted mono">Reference #{r.id}</p>

      <dl className="facts">
        <dt>Detected issue</dt>
        <dd>
          {r.category_label}
          {r.ai_confidence ? ` · AI ${Math.round(r.ai_confidence * 100)}%` : ""}
        </dd>
        <dt>Routed to</dt>
        <dd>
          {r.department} ({r.ward_name || "Unassigned ward"})
        </dd>
        <dt>Status</dt>
        <dd>
          <span className={`pill ${r.status}`}>{STATUS_LABEL[r.status] || r.status}</span>
        </dd>
        {r.quality?.blur !== undefined && (
          <>
            <dt>Photo check</dt>
            <dd className="mono small">
              {r.quality.width}×{r.quality.height}px · blur {r.quality.blur} · brightness {r.quality.brightness}
            </dd>
          </>
        )}
      </dl>

      {r.status === "duplicate" && (
        <p className="info-box">
          Someone already reported this issue within 30 m. We added your report as +1 support for #{r.duplicate_of}.
        </p>
      )}

      {flagged && (
        <p className="warn">
          Flagged for manual officer check: {r.quality?.notes?.join("; ") || "Needs verification"}
        </p>
      )}

      <div className="row wrap">
        <button className="primary" onClick={onAgain}>
          Report another issue
        </button>
        <Link to="/mine" className="btn-ghost">
          View my reports
        </Link>
      </div>
    </section>
  );
}
