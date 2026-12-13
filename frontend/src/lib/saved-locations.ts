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
const API = "/api/addresses";

export const STORE_NAME = "بن الزين";
export const STORE_ADDRESS = "حلب — الفرقان — شارع الفتال";

/**
 * عناوين التوصيل: تُحفظ في حساب العميل عبر الـ API.
 * ذاكرة المتصفح تبقى نسخة فورية للعرض (وتُستخدم للزائر غير المسجّل).
 */
let accountActive = false;
let syncing: Promise<void> | null = null;

function isSavedLocation(item: any): item is SavedLocation {
  return !!item && typeof item.id === "string" && typeof item.label === "string" && typeof item.details === "string";
}

function normalize(item: any): SavedLocation | null {
  if (!isSavedLocation(item)) return null;
  const location: SavedLocation = { id: item.id, label: item.label, details: item.details };
  if (typeof item.lat === "number" && Number.isFinite(item.lat)) location.lat = item.lat;
  if (typeof item.lng === "number" && Number.isFinite(item.lng)) location.lng = item.lng;
  return location;
}

function read(): SavedLocation[] {
  try {
    const raw = localStorage.getItem(LOCATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalize).filter((item): item is SavedLocation => item !== null);
  } catch {
    return [];
  }
}

function write(list: SavedLocation[]) {
  try {
    localStorage.setItem(LOCATIONS_KEY, JSON.stringify(list));
  } catch {
    // التخزين ممتلئ أو محجوب — الحساب يبقى المصدر
  }
  window.dispatchEvent(new Event(EVENT));
}

function push(location: SavedLocation): Promise<unknown> {
  return fetch(`${API}/${encodeURIComponent(location.id)}`, {
    method: "PUT",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      label: location.label,
      details: location.details,
      lat: location.lat,
      lng: location.lng,
    }),
  }).catch(() => undefined);
}

function drop(id: string): Promise<unknown> {
  return fetch(`${API}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "include",
  }).catch(() => undefined);
}

/** يجلب عناوين الحساب إن كان العميل مسجلاً، وإلا يبقى على ذاكرة الجهاز. */
export function syncWithAccount(): Promise<void> {
  if (syncing) return syncing;

  syncing = (async () => {
    try {
      const me = await fetch("/api/auth/me", { credentials: "include" });
      if (!me.ok) {
        accountActive = false;
        return;
      }
      const customer = await me.json().catch(() => null);
      if (!customer?.id) {
        accountActive = false;
        return;
      }
      accountActive = true;

      const res = await fetch(API, { credentials: "include" });
      if (!res.ok) return;
      const rows = await res.json().catch(() => null);
      if (!Array.isArray(rows)) return;
      const serverList = rows.map(normalize).filter((item): item is SavedLocation => item !== null);
      const local = read();

      if (serverList.length === 0 && local.length > 0) {
        // أول دخول على هذا الجهاز: ارفع العناوين المحلية إلى الحساب
        await Promise.all(local.map(push));
        write(local);
        return;
      }

      const sameOrder = serverList.length === local.length && serverList.every((item, i) => item.id === local[i].id);
      if (!sameOrder) write(serverList);

      // جهاز جديد: لا يوجد عنوان مختار محلياً — نختار أحدث عنوان من الحساب
      const currentActive = getActiveLocationId();
      if (!currentActive || !serverList.some((item) => item.id === currentActive)) {
        if (serverList.length > 0) setActiveLocationId(serverList[0].id);
      }
    } catch {
      // بلا شبكة: نُبقي نسخة الجهاز
    }
  })();

  void syncing.finally(() => {
    syncing = null;
  });
  return syncing;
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
  if (accountActive) void push(location);
  else void syncWithAccount();
}

export function removeLocation(id: string) {
  write(read().filter((item) => item.id !== id));
  if (getActiveLocationId() === id) setActiveLocationId(null);
  if (accountActive) void drop(id);
}

export function getActiveLocationId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveLocationId(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    // تجاهل: الاختيار يبقى لهذه الجلسة
  }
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

    void syncWithAccount();
    const onFocus = () => void syncWithAccount();
    window.addEventListener("focus", onFocus);

    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return {
    locations,
    activeId,
    active: locations.find((item) => item.id === activeId) ?? null,
  };
}
