import "leaflet/dist/leaflet.css";

import type { LayerGroup, Map as LeafletMap } from "leaflet";
import { useEffect, useRef, useState } from "react";

import type { Room } from "@/lib/schedule";

type Leaflet = typeof import("leaflet");

export type MapSelection = { roomId: string; title: string; lines: string[] };

type Props = {
  rooms: Room[];
  selected?: MapSelection | null | undefined;
  pickPoint?: { lat: number; lng: number } | null | undefined;
  onPick?: ((lat: number, lng: number) => void) | undefined;
  className?: string | undefined;
};

const DEFAULT_CENTER: [number, number] = [27.6706, 85.3206];

function popupContent(title: string, lines: string[]) {
  const el = document.createElement("div");
  el.className = "campus-popup";
  const strong = document.createElement("strong");
  strong.textContent = title;
  el.appendChild(strong);
  for (const line of lines) {
    const row = document.createElement("div");
    row.textContent = line;
    el.appendChild(row);
  }
  return el;
}

// Leaflet touches window on import, so it is loaded inside an effect, never at module scope.
export function CampusMap({ rooms, selected, pickPoint, onPick, className }: Props) {
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<Leaflet | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);
  const onPickRef = useRef(onPick);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    void import("leaflet").then((mod) => {
      const L = (mod as Leaflet & { default?: Leaflet }).default ?? mod;
      const el = elRef.current;
      if (cancelled || !el || mapRef.current) return;
      const map = L.map(el).setView(DEFAULT_CENTER, 17);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      map.on("click", (e) => onPickRef.current?.(e.latlng.lat, e.latlng.lng));
      observer = new ResizeObserver(() => map.invalidateSize());
      observer.observe(el);
      mapRef.current = map;
      leafletRef.current = L;
      setReady(true);
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Fit all rooms when nothing is selected.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L || selected || pickPoint || rooms.length === 0) return;
    map.fitBounds(L.latLngBounds(rooms.map((r) => [r.lat, r.lng] as [number, number])), {
      padding: [50, 50],
      maxZoom: 18,
    });
  }, [ready, rooms, selected, pickPoint]);

  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    const layer = layerRef.current;
    if (!ready || !map || !L || !layer) return;
    layer.clearLayers();

    const pin = (active: boolean) =>
      L.divIcon({
        className: "",
        html: `<div class="campus-pin${active ? " campus-pin-active" : ""}"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        popupAnchor: [0, -10],
      });

    for (const room of rooms) {
      const active = selected?.roomId === room.id;
      const marker = L.marker([room.lat, room.lng], {
        icon: pin(active),
        title: room.name,
        zIndexOffset: active ? 1000 : 0,
      }).addTo(layer);
      if (active && selected) {
        marker.bindPopup(popupContent(selected.title, selected.lines), { autoPan: false });
        map.flyTo([room.lat, room.lng], 19, { duration: 0.8 });
        marker.openPopup();
      } else {
        marker.bindPopup(popupContent(room.name, room.building ? [room.building] : []));
      }
    }

    if (pickPoint) {
      L.marker([pickPoint.lat, pickPoint.lng], { icon: pin(true), zIndexOffset: 2000 }).addTo(layer);
      map.panTo([pickPoint.lat, pickPoint.lng]);
    }
  }, [ready, rooms, selected, pickPoint]);

  return (
    <div
      ref={elRef}
      role="application"
      aria-label="Campus map"
      className={`relative isolate z-0 overflow-hidden rounded-2xl ${className ?? ""}`}
    />
  );
}
