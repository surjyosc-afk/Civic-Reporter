import { useState } from "react";
import { CATEGORIES, imgUrl, STATUS_LABEL } from "../api.js";

export default function ReportCard({ r, children }) {
  const [showBoxes, setShowBoxes] = useState(true);
  const cat = CATEGORIES[r.category] || CATEGORIES.other;
  const hasBoxes =
    Array.isArray(r.ai_detections) &&
    r.ai_detections.length > 0 &&
    r.quality?.width &&
    r.quality?.height;

  return (
    <article className="rcard">
      <div className="rcard-media">
        <img
          src={imgUrl(r.image_url)}
          alt={`${r.category_label} reported by ${r.reporter || "resident"}`}
          loading="lazy"
        />
        {showBoxes && hasBoxes && (
          <svg
            className="bbox-overlay"
            viewBox={`0 0 ${r.quality.width} ${r.quality.height}`}
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            {r.ai_detections.map((d, idx) => {
              const [x1, y1, x2, y2] = d.box;
              const boxColor = CATEGORIES[d.label]?.color || "#f59e0b";
              return (
                <g key={idx}>
                  <rect
                    x={x1}
                    y={y1}
                    width={Math.max(4, x2 - x1)}
                    height={Math.max(4, y2 - y1)}
                    fill={`${boxColor}22`}
                    stroke={boxColor}
                    strokeWidth={Math.max(3, r.quality.width * 0.005)}
                    rx={4}
                  />
                  <text
                    x={x1 + 6}
                    y={Math.max(22, y1 - 8)}
                    fill="#fff"
                    stroke="#0f172a"
                    strokeWidth={Math.max(2, r.quality.width * 0.004)}
                    paintOrder="stroke"
                    fontSize={Math.max(16, r.quality.width * 0.028)}
                    fontWeight="700"
                  >
                    {d.label} {Math.round(d.confidence * 100)}%
                  </text>
                </g>
              );
            })}
          </svg>
        )}

        <div className="rcard-media-badges">
          <span className={`pill ${r.status}`}>{STATUS_LABEL[r.status] || r.status}</span>
          {hasBoxes && (
            <button
              type="button"
              className="badge-toggle"
              onClick={() => setShowBoxes((v) => !v)}
              title="Toggle AI bounding boxes"
            >
              {showBoxes ? "AI Boxes: ON" : "AI Boxes: OFF"}
            </button>
          )}
        </div>
      </div>

      <div className="rbody">
        <div className="row between">
          <strong className="rcard-title">
            <span className="dot" style={{ background: cat.color }} />
            {r.category_label}
          </strong>
          <span className="mono muted small">#{r.id}</span>
        </div>

        <p className="muted small">
          {r.ward_name || "Unassigned ward"} · {r.department}
          {r.upvotes > 0 && <span className="upvote-chip">+{r.upvotes} nearby</span>}
        </p>

        {r.description && <p className="rcard-desc">{r.description}</p>}

        <div className="meta-strip">
          {r.ai_category ? (
            <span className="meta-chip">
              AI: <b>{CATEGORIES[r.ai_category]?.short || r.ai_category}</b>{" "}
              <span className="mono">{Math.round((r.ai_confidence || 0) * 100)}%</span>
            </span>
          ) : (
            <span className="meta-chip muted">AI: No auto-match</span>
          )}
          {r.quality?.blur !== undefined && (
            <span className={`meta-chip ${r.quality.ok ? "ok" : "warn-chip"}`}>
              Quality: {r.quality.ok ? "Pass" : "Flagged"} · blur {r.quality.blur}
            </span>
          )}
        </div>

        <p className="muted small rcard-foot">
          <span>{new Date(r.created_at).toLocaleString()}</span>
          <a
            href={`https://www.google.com/maps?q=${r.latitude},${r.longitude}`}
            target="_blank"
            rel="noreferrer"
          >
            Maps ↗
          </a>
        </p>
        {children}
      </div>
    </article>
  );
}
