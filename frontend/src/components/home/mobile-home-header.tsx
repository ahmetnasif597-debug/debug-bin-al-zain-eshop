import { useState } from "react";
import { Link } from "wouter";
import { ChevronDown, MapPin, ShoppingCart } from "lucide-react";
import { useGetAuthMe } from "@/lib/api-client";
import { useCart } from "@/context/cart-context";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { LocationSheet } from "@/components/home/location-sheet";
import { STORE_NAME, useSavedLocations } from "@/lib/saved-locations";

export function MobileHomeHeader() {
  const { totalItems } = useCart();
  const { data: customer } = useGetAuthMe();
  const { active } = useSavedLocations();
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div
      className="md:hidden px-4 pb-4"
      style={{
        paddingTop: "calc(1rem + env(safe-area-inset-top))",
        backgroundImage: "linear-gradient(to bottom, #3b1f0e, #5c3317)",
      }}
    >
      <div className="relative flex items-start justify-between gap-3">
        <span
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap text-lg font-bold leading-tight"
          style={{ color: "#f5e7cd" }}
        >
          {STORE_NAME}
        </span>

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex items-start gap-2 min-w-0 text-right active:opacity-80"
          aria-label="اختر موقع التوصيل"
        >
          <MapPin className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: "#C68B3C" }} />
          <div className="min-w-0">
            <p className="text-base font-bold leading-tight truncate" style={{ color: "#C68B3C" }}>
              {active ? active.label : "تحديد موقعي"}
            </p>
            <p className="text-[11px] leading-tight truncate" style={{ color: "#e8d5b0" }}>
              {active ? active.details : "اختر موقع التوصيل"}
            </p>
          </div>
          <ChevronDown className="w-4 h-4 flex-shrink-0 mt-1.5" style={{ color: "#C68B3C" }} />
        </button>

        <div className="flex items-center gap-1">
          <Link href="/cart" className="relative p-2" aria-label="السلة">
            <ShoppingCart className="w-6 h-6" style={{ color: "#e8d5b0" }} />
            {totalItems > 0 && (
              <span
                className="absolute top-0 right-0 -mt-0.5 -mr-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none"
                style={{ backgroundColor: "#C68B3C", color: "#3b1f0e" }}
              >
                {totalItems}
              </span>
            )}
          </Link>

          {customer && <NotificationBell tone="on-dark" />}
        </div>
      </div>

      <LocationSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </div>
  );
}
