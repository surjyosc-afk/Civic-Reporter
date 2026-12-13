import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { api } from "./api.js";
import { Protected, useAuth } from "./auth.jsx";
import Auth from "./pages/Auth.jsx";
import CityMap from "./pages/CityMap.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import MyReports from "./pages/MyReports.jsx";
import Report from "./pages/Report.jsx";

export default function App() {
  const { user, signOut } = useAuth();
  const staff = user && user.role !== "citizen";
  const [status, setStatus] = useState({ checked: false, ok: false, yolo: false });

  useEffect(() => {
    api
      .health()
      .then((h) => setStatus({ checked: true, ok: Boolean(h?.ok), yolo: Boolean(h?.yolo_loaded) }))
      .catch(() => setStatus({ checked: true, ok: false, yolo: false }));
  }, []);

  return (
    <div className="shell">
      <header className="top">
        <div className="top-inner">
          <NavLink to="/" className="brand">
            <span className="brand-mark" aria-hidden="true">FM</span>
            <span>FixMyWard</span>
          </NavLink>

          <nav aria-label="Main navigation">
            {user && (
              <NavLink to="/report" end>
                Report issue
              </NavLink>
            )}
            <NavLink to="/map">City map</NavLink>
            {user && <NavLink to="/mine">My reports</NavLink>}
            {staff && <NavLink to="/dashboard">Ward desk</NavLink>}
          </nav>

          <div className="top-right">
            <span
              className={`sys-badge ${!status.checked ? "loading" : status.ok ? "online" : "offline"}`}
              title={
                status.ok
                  ? status.yolo
                    ? "Backend connected · YOLO AI active"
                    : "Backend connected · YOLO fallback mode"
                  : "Backend offline"
              }
            >
              <i className="sys-dot" />
              {!status.checked ? "Connecting" : status.ok ? (status.yolo ? "AI Live" : "API Live") : "API Offline"}
            </span>

            {user ? (
              <div className="user-pill">
                <span className="role-tag">{user.role}</span>
                <span className="user-name">{user.name.split(" ")[0]}</span>
                <button className="signout-btn" onClick={signOut}>
                  Sign out
                </button>
              </div>
            ) : (
              <NavLink className="nav-cta" to="/login">
                Sign in
              </NavLink>
            )}
          </div>
        </div>
      </header>
      <div className="lane" aria-hidden="true" />

      <main>
        <Routes>
          <Route path="/login" element={<Auth />} />
          <Route path="/map" element={<CityMap />} />
          <Route
            path="/"
            element={
              user ? (
                staff ? <Navigate to="/dashboard" replace /> : <Report />
              ) : (
                <CityMap hero />
              )
            }
          />
          <Route
            path="/report"
            element={
              <Protected>
                <Report />
              </Protected>
            }
          />
          <Route
            path="/mine"
            element={
              <Protected>
                <MyReports />
              </Protected>
            }
          />
          <Route
            path="/dashboard"
            element={
              <Protected staff>
                <Dashboard />
              </Protected>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
