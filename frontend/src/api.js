export const BASE = import.meta.env.VITE_API_URL || "";
export const imgUrl = (p) => (p?.startsWith("http") ? p : `${BASE}${p}`);

export const CATEGORIES = {
  pothole: { label: "Pothole", short: "Pothole", color: "#ea580c", dept: "Roads & Infrastructure" },
  broken_streetlight: { label: "Broken streetlight", short: "Streetlight", color: "#eab308", dept: "Electrical & Lighting" },
  garbage_overflow: { label: "Overflowing garbage bin", short: "Garbage", color: "#16a34a", dept: "Solid Waste Management" },
  other: { label: "Other issue", short: "Other", color: "#64748b", dept: "General Administration" },
};

export const STATUS_LABEL = {
  submitted: "Submitted",
  verified: "AI Verified",
  needs_review: "Needs Review",
  in_progress: "In Progress",
  resolved: "Resolved",
  rejected: "Rejected",
  duplicate: "Duplicate",
};

const token = () => localStorage.getItem("token");

async function request(path, { method = "GET", json, form } = {}) {
  const headers = {};
  if (token()) headers.Authorization = `Bearer ${token()}`;
  if (json) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: form || (json && JSON.stringify(json)),
  });

  if (res.status === 401 && token()) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    if (window.location.pathname !== "/login") {
      window.location.href = "/login";
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data.detail;
    throw new Error(
      typeof d === "string"
        ? d
        : Array.isArray(d)
        ? d.map((e) => e.msg).join(", ")
        : "Something went wrong"
    );
  }
  return data;
}

export const api = {
  health: () => request("/health"),
  login: (b) => request("/api/auth/login", { method: "POST", json: b }),
  register: (b) => request("/api/auth/register", { method: "POST", json: b }),
  me: () => request("/api/me"),
  wards: () => request("/api/wards"),
  createReport: (form) => request("/api/reports", { method: "POST", form }),
  reports: (params = {}) => request("/api/reports?" + new URLSearchParams(params)),
  report: (id) => request(`/api/reports/${id}`),
  pins: () => request("/api/reports/public"),
  setStatus: (id, status, note) =>
    request(`/api/reports/${id}/status`, { method: "PATCH", json: { status, note } }),
  stats: () => request("/api/stats"),
};
