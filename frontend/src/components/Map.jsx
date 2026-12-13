import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import L from "leaflet";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polygon,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";

export { MapContainer, TileLayer, Marker, Popup, Polygon, Tooltip };

export const WARD_COLORS = ["#0d9488", "#2563eb", "#7c3aed", "#d97706", "#db2777"];

export function pinIcon(color = "#2563eb", scale = 8, pulse = false) {
  const size = scale <= 5 ? 12 : scale >= 9 ? 20 : 16;

  return L.divIcon({
    className: "",
    html: `<div style="
      width:${size}px;
      height:${size}px;
      background:${color};
      border:2.5px solid #ffffff;
      border-radius:50%;
      box-shadow:0 2px 8px rgba(15,23,42,.45)${pulse ? `, 0 0 0 5px ${color}33` : ""};
    "></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export function wardPolygonLatLngs(boundary) {
  const ring = boundary?.coordinates?.[0] || [];
  return ring.map(([lng, lat]) => [lat, lng]);
}

export function pointInRing(lat, lng, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]; // [lng, lat]
    const [xj, yj] = ring[j];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function matchWard(wards, lat, lng) {
  if (!wards?.length || lat == null || lng == null) return null;
  for (const w of wards) {
    const ring = w.boundary?.coordinates?.[0];
    if (ring && pointInRing(lat, lng, ring)) return w;
  }
  return null;
}

export function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click(event) {
      onMapClick(event.latlng);
    },
  });
  return null;
}

export function MapRecenter({ position, zoom = 16 }) {
  const map = useMap();

  useEffect(() => {
    if (position) {
      map.setView([position.lat, position.lng], zoom, { animate: true });
    }
  }, [position?.lat, position?.lng, zoom, map]);

  return null;
}
