/**
 * Leaflet map for the profile page (TASKS langkah B3). Leaflet touches `window`, so it is loaded
 * only in the browser with a dynamic import inside useEffect (never during server rendering).
 * A click sets the marker and reports the point. If Leaflet fails to load, the status becomes
 * "failed" and the form still works without coordinates.
 */
import { useEffect, useRef, useState } from "react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";

export type MapStatus = "loading" | "ready" | "failed";

/** OpenStreetMap tiles; the attribution is required by the tile usage policy. */
export const OSM_TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

/** Center of Indonesia, used when no point is set yet. */
const DEFAULT_CENTER: [number, number] = [-2.5, 118];
const DEFAULT_ZOOM = 5;
const POINT_ZOOM = 16;

/**
 * `enabled` turns the map on once its container is rendered (for example after the profile has
 * loaded); the map is created then, centered on the point the form holds at that moment.
 */
export function useLeafletMap(
  enabled: boolean,
  point: { lat: number; lng: number } | null,
  onPick: (lat: number, lng: number) => void,
) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<CircleMarker | null>(null);
  const leafletRef = useRef<typeof import("leaflet").default | null>(null);
  const pickRef = useRef(onPick);
  const pointRef = useRef(point);
  const [status, setStatus] = useState<MapStatus>("loading");
  const [tilesFailed, setTilesFailed] = useState(false);

  useEffect(() => {
    pickRef.current = onPick;
    pointRef.current = point;
  });

  // Create the map once it is enabled.
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const mod = await import("leaflet");
        const L = (mod as { default?: typeof mod.default }).default ?? (mod as unknown as typeof mod.default);
        const el = containerRef.current;
        if (cancelled || !el) return;
        const start = pointRef.current;
        const map = L.map(el, {
          center: start ? [start.lat, start.lng] : DEFAULT_CENTER,
          zoom: start ? POINT_ZOOM : DEFAULT_ZOOM,
          scrollWheelZoom: false,
        });
        let loaded = 0;
        let failed = 0;
        L.tileLayer(OSM_TILES, { attribution: OSM_ATTRIBUTION, maxZoom: 19 })
          .on("tileload", () => {
            loaded += 1;
            setTilesFailed(false);
          })
          .on("tileerror", () => {
            failed += 1;
            if (loaded === 0 && failed >= 3) setTilesFailed(true);
          })
          .addTo(map);
        map.on("click", (e) => pickRef.current(e.latlng.lat, e.latlng.lng));
        leafletRef.current = L;
        mapRef.current = map;
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("failed");
      }
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [enabled]);

  // Keep the marker in step with the form value.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (status !== "ready" || !L || !map) return;
    if (!point) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    const at: [number, number] = [point.lat, point.lng];
    if (markerRef.current) markerRef.current.setLatLng(at);
    else markerRef.current = L.circleMarker(at, { radius: 9, weight: 3, color: "#7a3e12", fillColor: "#e0892f", fillOpacity: 0.9 }).addTo(map);
    map.setView(at, Math.max(map.getZoom(), 13));
  }, [point?.lat, point?.lng, status]); // eslint-disable-line react-hooks/exhaustive-deps

  return { containerRef, status, tilesFailed };
}
