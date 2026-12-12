import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { keepPreviousData } from "@tanstack/react-query";
import { Coffee, Loader2, MapPin, Search, ShoppingCart } from "lucide-react";
import {
  getListProductsQueryKey,
  useGetAuthMe,
  useListProducts,
} from "@/lib/api-client";
import { useCart } from "@/context/cart-context";
import { NotificationBell } from "@/components/notifications/notification-bell";

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

export function MobileHomeHeader() {
  const { totalItems } = useCart();
  const { data: customer } = useGetAuthMe();
  const [query, setQuery] = useState("");
  const [isFocused, setIsFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: products, isLoading } = useListProducts(
    {},
    {
      query: {
        queryKey: getListProductsQueryKey({}),
        placeholderData: keepPreviousData,
        enabled: isFocused,
      },
    }
  );

  const results = useMemo(() => {
    const q = normalize(query);
    if (!q) return [];
    return (products ?? [])
      .filter((product) => normalize(product.nameAr).includes(q))
      .slice(0, 6);
  }, [products, query]);

  const showResults = isFocused && query.trim().length > 0;

  useEffect(() => {
    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsFocused(false);
      }
    }
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  return (
    <div
      className="md:hidden px-4 pb-5"
      style={{
        paddingTop: "calc(1rem + env(safe-area-inset-top))",
        backgroundImage: "linear-gradient(to bottom, #3b1f0e, #5c3317)",
      }}
    >
      {/* Top row */}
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

      {/* Search */}
      <div ref={containerRef} className="relative mt-4">
        <div className="relative">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 pointer-events-none"
            style={{ color: "#7a5a3a" }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setIsFocused(true)}
            placeholder="ابحث عن قهوة، بهارات، أو منتجات..."
            aria-label="بحث"
            dir="rtl"
            className="w-full h-14 pl-12 pr-4 rounded-full bg-[#fffaf0] text-sm text-[#3b1f0e] placeholder:text-[#9a7a58] outline-none border focus:border-[#C68B3C]"
            style={{ borderColor: "rgba(198, 139, 60, 0.4)" }}
          />
        </div>

        {showResults && (
          <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl bg-[#fffaf0] shadow-xl border border-[#C68B3C]/30 overflow-hidden">
            {isLoading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin" style={{ color: "#C68B3C" }} />
              </div>
            ) : results.length === 0 ? (
              <p className="py-6 text-center text-sm" style={{ color: "#7a5a3a" }}>
                لا توجد نتائج
              </p>
            ) : (
              <ul className="divide-y divide-[#C68B3C]/15 max-h-[70vh] overflow-y-auto">
                {results.map((product) => (
                  <li key={product.id}>
                    <Link
                      href={`/products/${product.id}`}
                      onClick={() => setIsFocused(false)}
                      className="flex items-center gap-3 px-3 py-2.5 active:bg-[#e8d5b0]/40"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden flex-shrink-0 flex items-center justify-center bg-[#e8d5b0]/50">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.nameAr}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Coffee className="w-5 h-5" style={{ color: "#7a5a3a" }} />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold truncate" style={{ color: "#3b1f0e" }}>
                          {product.nameAr}
                        </p>
                        <p className="text-xs font-semibold" style={{ color: "#7a5a3a" }}>
                          {product.price.toLocaleString("ar-SY")} ل.س
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
