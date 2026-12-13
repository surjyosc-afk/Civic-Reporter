import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, STATUS_LABEL } from "../api.js";
import ReportCard from "../components/ReportCard.jsx";

export default function MyReports() {
  const [rows, setRows] = useState(null);
  const [open, setOpen] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    api
      .reports({ mine: true })
      .then(setRows)
      .catch((e) => setErr(e.message));
  }, []);

  async function toggle(id) {
    if (open?.id === id) return setOpen(null);
    try {
      setOpen(await api.report(id));
    } catch (e) {
      setErr(e.message);
    }
  }

  const filtered = useMemo(() => {
    if (!rows) return [];
    if (!statusFilter) return rows;
    return rows.filter((r) => r.status === statusFilter);
  }, [rows, statusFilter]);

  if (err) return <p className="error">{err}</p>;
  if (!rows) return <p className="muted">Loading your reports...</p>;
  if (!rows.length) {
    return (
      <section className="card narrow">
        <div className="eyebrow">My Reports</div>
        <h1>No reports submitted yet</h1>
        <p className="muted">Spot a pothole, broken streetlight, or overflowing bin in your ward?</p>
        <Link to="/report" className="btn-primary">
          Report your first issue
        </Link>
      </section>
    );
  }

  return (
    <section className="stack">
      <div className="row between wrap">
        <div>
          <div className="eyebrow">Citizen Tracker</div>
          <h1>My reports ({rows.length})</h1>
        </div>
        <div className="row wrap">
          <select
            className="compact-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter my reports by status"
          >
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <Link to="/report" className="btn-primary">
            + New report
          </Link>
        </div>
      </div>

      {!filtered.length && <p className="muted">No reports match this status.</p>}

      <div className="grid">
        {filtered.map((r) => (
          <ReportCard key={r.id} r={r}>
            <div className="card-actions">
              <button type="button" className="link small" onClick={() => toggle(r.id)}>
                {open?.id === r.id ? "Hide timeline" : "View status timeline"}
              </button>
            </div>
            {open?.id === r.id && (
              <ol className="timeline">
                {open.logs.map((l, i) => (
                  <li key={i}>
                    <div className="row between">
                      <strong>{STATUS_LABEL[l.status] || l.status}</strong>
                      <span className="muted small">{new Date(l.created_at).toLocaleString()}</span>
                    </div>
                    <div className="muted small">By {l.actor}</div>
                    {l.note && <div className="small timeline-note">{l.note}</div>}
                  </li>
                ))}
              </ol>
            )}
          </ReportCard>
        ))}
      </div>
    </section>
  );
}
