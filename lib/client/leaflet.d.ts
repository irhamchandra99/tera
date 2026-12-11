/**
 * Minimal types for the part of Leaflet 1.9 that Tera uses (use-leaflet-map.ts in this folder).
 * Written by hand so the project adds only the `leaflet` package (no @types/leaflet).
 */
declare module "leaflet" {
  export interface LatLng {
    lat: number;
    lng: number;
  }
  export interface LeafletMouseEvent {
    latlng: LatLng;
  }
  export interface MapOptions {
    center?: [number, number];
    zoom?: number;
    scrollWheelZoom?: boolean;
    attributionControl?: boolean;
  }
  export interface Map {
    on(type: "click", fn: (event: LeafletMouseEvent) => void): this;
    setView(center: [number, number], zoom?: number): this;
    getZoom(): number;
    invalidateSize(): this;
    remove(): this;
  }
  export interface TileLayer {
    addTo(map: Map): this;
    on(type: "tileerror" | "tileload", fn: () => void): this;
  }
  export interface CircleMarker {
    addTo(map: Map): this;
    setLatLng(latlng: [number, number]): this;
    remove(): this;
  }
  export interface Leaflet {
    map(element: HTMLElement, options?: MapOptions): Map;
    tileLayer(url: string, options?: { attribution?: string; maxZoom?: number }): TileLayer;
    circleMarker(
      latlng: [number, number],
      options?: { radius?: number; color?: string; weight?: number; fillColor?: string; fillOpacity?: number },
    ): CircleMarker;
  }
  const L: Leaflet;
  export default L;
}
