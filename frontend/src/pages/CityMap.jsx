import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, CATEGORIES, STATUS_LABEL } from "../api.js";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Tooltip,
  pinIcon,
  WARD_COLORS,
  wardPolygonLatLngs,
} from "../components/Map.jsx";

const DEFAULT_CENTER = [22.5726, 88.3639];

export default function CityMap({ hero = false }) {
  const [pins, setPins] = useState([]);
  const [wards, setWards] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [wardFilter, setWardFilter] = useState("");
  const [showResolved, setShowResolved] = useState(false);
  const [showWards, setShowWards] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([api.pins(), api.wards()])
      .then(([p, w]) => {
        setPins(p);
        setWards(w);
      })
      .catch((e) => setErr(e.message || "Could not load city map data."));
  }, []);

  const shown = useMemo(
    () =>
      pins.filter((p) => {
        if (!showResolved && p.status === "resolved") return false;
        if (categoryFilter && p.category !== categoryFilter) return false;
        if (wardFilter && p.ward_name !== wardFilter) return false;
        return true;
      }),
    [pins, showResolved, categoryFilter, wardFilter]
  );

  const openCount = pins.filter((p) => p.status !== "resolved").length;

  return (
    <section className="stack">
      {hero && (
        <div className="hero-banner">
          <div>
            <div className="eyebrow">AI-Verified Civic Dispatch</div>
            <h1>Spot a pothole, dead streetlight, or overflowing bin? Pin it in 20 seconds.</h1>
            <p className="muted">
              Photos are verified with OpenCV quality checks + YOLOv8 detection, matched to ward boundaries via Shapely,
              and deduplicated within 30 meters automatically.
            </p>
          </div>
          <div className="hero-actions">
            <Link to="/login" className="btn-primary">
              Sign in & Report Issue
            </Link>
            <span className="hero-stat">
              <b>{openCount}</b> open pins live across {wards.length || 4} wards
            </span>
          </div>
        </div>
      )}

      <div className="card">
        <div className="row between wrap">
          <div>
            <h1>{hero ? "Live City Issue Map" : "Open issues across the city"}</h1>
            <p className="muted small">
              Showing <b>{shown.length}</b> of {pins.length} public reports · Click any ward polygon or pin to inspect.
            </p>
          </div>

          <div className="row wrap">
            <label className="check">
              <input type="checkbox" checked={showWards} onChange={(e) => setShowWards(e.target.checked)} />
              Ward boundaries
            </label>
            <label className="check">
              <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} />
              Show resolved
            </label>
          </div>
        </div>

        <div className="filter-bar">
          <div className="chip-row">
            <button
              type="button"
              className={`chip ${categoryFilter === "" ? "active" : ""}`}
              onClick={() => setCategoryFilter("")}
            >
              All issues
            </button>
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <button
                key={k}
                type="button"
                className={`chip ${categoryFilter === k ? "active" : ""}`}
                onClick={() => setCategoryFilter(categoryFilter === k ? "" : k)}
              >
                <i className="dot" style={{ background: v.color }} />
                {v.short}
              </button>
            ))}
          </div>

          {wards.length > 0 && (
            <select
              className="compact-select"
              value={wardFilter}
              onChange={(e) => setWardFilter(e.target.value)}
              aria-label="Filter by ward"
            >
              <option value="">All wards ({wards.length})</option>
              {wards.map((w) => (
                <option key={w.id} value={w.name}>
                  {w.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {err && <p className="error">{err}</p>}

        <div className="map-box tall">
          <MapContainer className="map" center={DEFAULT_CENTER} zoom={12} scrollWheelZoom={true}>
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {showWards &&
              wards.map((w, idx) => {
                const positions = wardPolygonLatLngs(w.boundary);
                const color = WARD_COLORS[idx % WARD_COLORS.length];
                const selected = wardFilter === w.name;
                return (
                  <Polygon
                    key={w.id}
                    positions={positions}
                    pathOptions={{
                      color,
                      weight: selected ? 3 : 1.5,
                      fillColor: color,
                      fillOpacity: selected ? 0.16 : 0.06,
                      dashArray: selected ? undefined : "5 5",
                    }}
                    eventHandlers={{
                      click: () => setWardFilter((prev) => (prev === w.name ? "" : w.name)),
                    }}
                  >
                    <Tooltip sticky>{w.name}</Tooltip>
                  </Polygon>
                );
              })}

            {shown.map((p) => (
              <Marker
                key={p.id}
                position={[p.latitude, p.longitude]}
                icon={pinIcon(CATEGORIES[p.category]?.color || "#64748b", p.status === "resolved" ? 5 : 8)}
              >
                <Popup>
                  <div className="map-popup">
                    <div className="row between">
                      <strong>{p.category_label || CATEGORIES[p.category]?.label || p.category}</strong>
                      <span className="mono">#{p.id}</span>
                    </div>
                    <div className="small muted">{p.ward_name || "Unassigned ward"}</div>
                    <div className="small">{p.department}</div>
                    <div className="small">
                      Status: <b>{STATUS_LABEL[p.status] || p.status}</b>
                      {p.upvotes > 0 ? ` · +${p.upvotes} nearby` : ""}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>
    </section>
  );
}
