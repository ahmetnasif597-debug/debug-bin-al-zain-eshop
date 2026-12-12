import { useState } from "react";
import { Check, MapPin, Plus, Trash2, X } from "lucide-react";
import {
  newLocationId,
  removeLocation,
  setActiveLocationId,
  upsertLocation,
  useSavedLocations,
  type SavedLocation,
} from "@/lib/saved-locations";

interface LocationSheetProps {
  open: boolean;
  onClose: () => void;
}

const GOLD = "#C68B3C";
const DARK = "#3b1f0e";
const CREAM = "#e8d5b0";

export function LocationSheet({ open, onClose }: LocationSheetProps) {
  const { locations, activeId } = useSavedLocations();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState("");
  const [locating, setLocating] = useState(false);

  if (!open) return null;

  const select = (id: string) => {
    setActiveLocationId(id);
    onClose();
  };

  const useCurrentLocation = () => {
    setMessage("");
    if (!navigator.geolocation) {
      setMessage("المتصفح لا يدعم تحديد الموقع");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const existing = locations.find((item) => item.label === "موقعي الحالي");
        const location: SavedLocation = {
          id: existing?.id ?? newLocationId(),
          label: "موقعي الحالي",
          details: `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`,
          ...coords,
        };
        upsertLocation(location);
        setActiveLocationId(location.id);
        setLocating(false);
        onClose();
      },
      () => {
        setLocating(false);
        setMessage("لم يتم السماح بالوصول للموقع. اسمح بإذن الموقع في المتصفح وحاول مرة أخرى.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const saveNew = () => {
    if (!label.trim() || !details.trim()) {
      setMessage("اكتب اسم العنوان وتفاصيله");
      return;
    }
    const location: SavedLocation = {
      id: newLocationId(),
      label: label.trim(),
      details: details.trim(),
    };
    upsertLocation(location);
    setActiveLocationId(location.id);
    setLabel("");
    setDetails("");
    setAdding(false);
    setMessage("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] md:hidden">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      <div
        className="absolute bottom-0 left-0 right-0 max-h-[85vh] overflow-y-auto rounded-t-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl"
        style={{ backgroundColor: "#faf4e6" }}
        dir="rtl"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-black" style={{ color: DARK }}>
            عناويني
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 flex items-center justify-center rounded-xl bg-white shadow-sm"
          >
            <X className="w-5 h-5" style={{ color: DARK }} />
          </button>
        </div>

        <button
          type="button"
          onClick={useCurrentLocation}
          disabled={locating}
          className="w-full flex items-center gap-3 rounded-2xl bg-white px-4 py-3 mb-3 shadow-sm text-right disabled:opacity-60"
        >
          <MapPin className="w-6 h-6 flex-shrink-0" style={{ color: GOLD }} />
          <span className="flex-1">
            <span className="block font-bold text-sm" style={{ color: DARK }}>
              {locating ? "جاري تحديد الموقع..." : "استخدم موقعي الحالي"}
            </span>
            <span className="block text-xs mt-0.5" style={{ color: "#7a5a3a" }}>
              نوصّل طلبك لموقعك الحالي
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setAdding((value) => !value);
            setMessage("");
          }}
          className="w-full flex items-center gap-3 rounded-2xl bg-white px-4 py-3 mb-3 shadow-sm text-right"
        >
          <Plus className="w-6 h-6 flex-shrink-0" style={{ color: GOLD }} />
          <span className="flex-1">
            <span className="block font-bold text-sm" style={{ color: DARK }}>
              إضافة عنوان جديد
            </span>
            <span className="block text-xs mt-0.5" style={{ color: "#7a5a3a" }}>
              احفظ عنواناً لاستخدامه لاحقاً
            </span>
          </span>
        </button>

        {adding && (
          <div className="rounded-2xl bg-white p-3 mb-3 shadow-sm space-y-2">
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="اسم العنوان (بيت، عمل، ...)"
              className="w-full rounded-xl border px-3 py-2.5 text-sm"
              style={{ borderColor: "#e0d3b8" }}
            />
            <input
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="تفاصيل العنوان"
              className="w-full rounded-xl border px-3 py-2.5 text-sm"
              style={{ borderColor: "#e0d3b8" }}
            />
            <button
              type="button"
              onClick={saveNew}
              className="w-full rounded-xl py-2.5 text-sm font-bold"
              style={{ backgroundColor: DARK, color: CREAM }}
            >
              حفظ العنوان
            </button>
          </div>
        )}

        {message && (
          <p className="text-xs font-bold mb-3" style={{ color: "#b3261e" }}>
            {message}
          </p>
        )}

        <h3 className="text-sm font-black mb-2 mt-4" style={{ color: DARK }}>
          العناوين المحفوظة
        </h3>

        {locations.length === 0 ? (
          <p className="text-xs" style={{ color: "#7a5a3a" }}>
            لا توجد عناوين محفوظة بعد.
          </p>
        ) : (
          <ul className="space-y-2">
            {locations.map((location) => {
              const isActive = location.id === activeId;
              return (
                <li
                  key={location.id}
                  className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-sm"
                  style={isActive ? { border: `2px solid ${GOLD}` } : undefined}
                >
                  <button
                    type="button"
                    onClick={() => select(location.id)}
                    className="flex flex-1 items-center gap-3 text-right"
                  >
                    <span
                      className="w-7 h-7 flex items-center justify-center rounded-full flex-shrink-0"
                      style={{ backgroundColor: isActive ? GOLD : "#f0e4c8" }}
                    >
                      {isActive ? (
                        <Check className="w-4 h-4" style={{ color: "#fff" }} />
                      ) : (
                        <MapPin className="w-4 h-4" style={{ color: GOLD }} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-bold text-sm truncate" style={{ color: DARK }}>
                        {location.label}
                      </span>
                      <span className="block text-xs truncate" style={{ color: "#7a5a3a" }}>
                        {location.details}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLocation(location.id)}
                    aria-label="حذف العنوان"
                    className="p-1.5 rounded-lg"
                    style={{ color: "#9b8b74" }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
