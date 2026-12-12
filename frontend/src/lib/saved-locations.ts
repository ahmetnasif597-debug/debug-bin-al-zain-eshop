import { useEffect, useState } from "react";

export interface SavedLocation {
  id: string;
  label: string;
  details: string;
  lat?: number;
  lng?: number;
}

const LOCATIONS_KEY = "binalzain_saved_locations";
const ACTIVE_KEY = "binalzain_active_location_id";
const EVENT = "binalzain:locations";

export const STORE_NAME = "بن الزين";
export const STORE_ADDRESS = "حلب — الفرقان — شارع الفتال";

function read(): SavedLocation[] {
  try {
    const raw = localStorage.getItem(LOCATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedLocation =>
        !!item && typeof item.id === "string" && typeof item.label === "string" && typeof item.details === "string"
    );
  } catch {
    return [];
  }
}

function write(list: SavedLocation[]) {
  localStorage.setItem(LOCATIONS_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

export function getLocations(): SavedLocation[] {
  return read();
}

export function newLocationId(): string {
  return `loc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function upsertLocation(location: SavedLocation) {
  const list = read();
  const index = list.findIndex((item) => item.id === location.id);
  if (index >= 0) list[index] = location;
  else list.push(location);
  write(list);
}

export function removeLocation(id: string) {
  write(read().filter((item) => item.id !== id));
  if (getActiveLocationId() === id) setActiveLocationId(null);
}

export function getActiveLocationId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveLocationId(id: string | null) {
  if (id) localStorage.setItem(ACTIVE_KEY, id);
  else localStorage.removeItem(ACTIVE_KEY);
  window.dispatchEvent(new Event(EVENT));
}

export function getActiveLocation(): SavedLocation | null {
  const id = getActiveLocationId();
  if (!id) return null;
  return read().find((item) => item.id === id) ?? null;
}

/** موقع التوصيل المختار كنص للطلب: رابط خرائط إن وُجدت إحداثيات، وإلا العنوان المكتوب. */
export function activeLocationText(): string | null {
  const active = getActiveLocation();
  if (!active) return null;
  if (typeof active.lat === "number" && typeof active.lng === "number") {
    return `https://maps.google.com/?q=${active.lat},${active.lng}`;
  }
  return `${active.label} — ${active.details}`;
}

export function useSavedLocations() {
  const [locations, setLocations] = useState<SavedLocation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => {
      setLocations(read());
      setActiveId(getActiveLocationId());
    };
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return {
    locations,
    activeId,
    active: locations.find((item) => item.id === activeId) ?? null,
  };
}
