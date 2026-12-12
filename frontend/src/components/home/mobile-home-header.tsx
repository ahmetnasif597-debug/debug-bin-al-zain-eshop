import { Link } from "wouter";
import { MapPin, ShoppingCart } from "lucide-react";
import { useGetAuthMe } from "@/lib/api-client";
import { useCart } from "@/context/cart-context";
import { NotificationBell } from "@/components/notifications/notification-bell";

export function MobileHomeHeader() {
  const { totalItems } = useCart();
  const { data: customer } = useGetAuthMe();

  return (
    <div
      className="md:hidden px-4 pb-5"
      style={{
        paddingTop: "calc(1rem + env(safe-area-inset-top))",
        backgroundImage: "linear-gradient(to bottom, #3b1f0e, #5c3317)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-5 h-5 flex-shrink-0" style={{ color: "#C68B3C" }} />
          <div className="min-w-0">
            <p className="text-base font-bold leading-tight" style={{ color: "#C68B3C" }}>
              بن الزين
            </p>
            <p className="text-[11px] leading-tight truncate" style={{ color: "#e8d5b0" }}>
              حلب — الفرقان — شارع الفتال
            </p>
          </div>
        </div>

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
    </div>
  );
}
