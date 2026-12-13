import { useCallback, useEffect, useMemo, useState } from "react";
import { api, CATEGORIES, STATUS_LABEL } from "../api.js";
import { useAuth } from "../auth.jsx";
import ReportCard from "../components/ReportCard.jsx";

const NEXT = ["verified", "in_progress", "resolved", "rejected", "needs_review"];

function Breakdown({ title, data, labelMap }) {
  const entries = Object.entries(data || {});
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <div className="card breakdown-card">
      <h3>{title}</h3>
      {!entries.length ? (
        <p className="muted small">No data yet</p>
      ) : (
        <div className="bar-list">
          {entries.map(([key, val]) => (
            <div key={key} className="bar-item">
              <div className="row between small">
                <span>{labelMap?.[key] || key}</span>
                <strong className="mono">{val}</strong>
              </div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${(val / max) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [filter, setFilter] = useState({ status: "", category: "", q: "" });
  const [err, setErr] = useState("");
  const [savingId, setSavingId] = useState(null);

  const load = useCallback(() => {
    const params = {};
    if (filter.status) params.status = filter.status;
    if (filter.category) params.category = filter.category;
    Promise.all([api.stats(), api.reports(params)])
      .then(([s, r]) => {
        setStats(s);
        setRows(r);
        setErr("");
      })
      .catch((e) => setErr(e.message));
  }, [filter.status, filter.category]);

  useEffect(load, [load]);

  async function update(id, status, note) {
    setSavingId(id);
    try {
      await api.setStatus(id, status, note);
      load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSavingId(null);
    }
  }

  const visibleRows = useMemo(() => {
    const q = filter.q.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        String(r.id).includes(q) ||
        r.description?.toLowerCase().includes(q) ||
        r.ward_name?.toLowerCase().includes(q) ||
        r.department?.toLowerCase().includes(q) ||
        r.reporter?.toLowerCase().includes(q)
    );
  }, [rows, filter.q]);

  const catLabels = Object.fromEntries(Object.entries(CATEGORIES).map(([k, v]) => [k, v.short]));

  return (
    <section className="stack">
      <div className="row between wrap">
        <div>
          <div className="eyebrow">{user?.role === "admin" ? "City Command" : "Ward Operations"}</div>
          <h1>Ward Desk</h1>
        </div>
        <button
          type="button"
          className={`chip ${filter.status === "needs_review" ? "active" : ""}`}
          onClick={() =>
            setFilter((f) => ({ ...f, status: f.status === "needs_review" ? "" : "needs_review" }))
          }
        >
          Needs Review Queue ({stats?.by_status?.needs_review || 0})
        </button>
      </div>

      {err && (
        <p className="error" role="alert">
          {err}
        </p>
      )}

      {stats && (
        <>
          <div className="stats">
            <div>
              <b>{stats.open}</b>
              <span>Open issues</span>
            </div>
            <div>
              <b>{stats.total}</b>
              <span>Unique reports</span>
            </div>
            <div>
              <b>{stats.by_status?.needs_review || 0}</b>
              <span>Need manual check</span>
            </div>
            <div>
              <b>{stats.avg_resolution_hours ?? "–"}</b>
              <span>Avg. resolution hrs</span>
            </div>
          </div>

          <div className="breakdown-grid">
            <Breakdown title="By Status" data={stats.by_status} labelMap={STATUS_LABEL} />
            <Breakdown title="By Issue Type" data={stats.by_category} labelMap={catLabels} />
            <Breakdown title="Open by Ward" data={stats.by_ward} />
          </div>
        </>
      )}

      <div className="card filter-panel">
        <div className="filter-bar">
          <input
            type="search"
            className="search-input"
            placeholder="Search #id, description, ward, department, resident..."
            value={filter.q}
            onChange={(e) => setFilter({ ...filter, q: e.target.value })}
          />
          <select
            className="compact-select"
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value })}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            className="compact-select"
            value={filter.category}
            onChange={(e) => setFilter({ ...filter, category: e.target.value })}
            aria-label="Filter by category"
          >
            <option value="">All categories</option>
            {Object.entries(CATEGORIES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!visibleRows.length && <p className="muted">No reports match these filters.</p>}

      <div className="grid">
        {visibleRows.map((r) => (
          <Row key={r.id} r={r} busy={savingId === r.id} onUpdate={update} />
        ))}
      </div>
    </section>
  );
}

function Row({ r, busy, onUpdate }) {
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const quality = r.quality?.notes?.length ? r.quality.notes.join("; ") : null;

  return (
    <ReportCard r={r}>
      {r.reporter && <p className="muted small">Reporter: {r.reporter}</p>}
      {quality && <p className="warn small">{quality}</p>}
      {r.status !== "duplicate" && (
        <div className="update">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label={`Set status for report ${r.id}`}
          >
            <option value="">Update status...</option>
            {NEXT.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <input
            placeholder="Dispatch note for resident"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
          />
          <button
            className="primary"
            disabled={!status || busy}
            onClick={() => {
              onUpdate(r.id, status, note);
              setStatus("");
              setNote("");
            }}
          >
            {busy ? "Saving..." : "Save update"}
          </button>
        </div>
      )}
    </ReportCard>
  );
}
