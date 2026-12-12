import { useCart } from "@/context/cart-context";
import { useStoreStatus } from "@/context/store-status-context";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trash2, Plus, Minus, ShoppingBag, Truck, Store, User, Phone, MapPin, XCircle, LogIn, Navigation, CheckCircle, ChevronDown } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  newLocationId,
  setActiveLocationId,
  upsertLocation,
  useSavedLocations,
  type SavedLocation,
} from "@/lib/saved-locations";

const STORAGE_KEY = "binalzain_customer_info";
const DELIVERY_FEE = 50;
const FREE_DELIVERY_THRESHOLD = 500;

function loadSaved(): { name: string; phone: string; remember: boolean } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { name: parsed.name || "", phone: parsed.phone || "", remember: parsed.remember || false };
    }
  } catch {}
  return { name: "", phone: "", remember: false };
}

function useCurrentUser() {
  return useQuery({
    queryKey: ["/api/auth/me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export default function Cart() {
  const { items, updateQuantity, updateFlavorBreakdown, removeItem, totalPrice, clearCart } = useCart();
  const { status: storeStatus } = useStoreStatus();
  const { data: user, isLoading: userLoading } = useCurrentUser();

  const saved = loadSaved();
  const [name, setName] = useState(saved.name);
  const [phone, setPhone] = useState(saved.phone);
  const [remember, setRemember] = useState(saved.remember);
  const [delivery, setDelivery] = useState<"home" | "pickup">(storeStatus === "pickup_only" ? "pickup" : "home");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // الموقع المحفوظ (من زر الموقع في الصفحة الرئيسية أو من السلة) يُستخدم تلقائياً
  const { locations, active } = useSavedLocations();
  const [locationPanelOpen, setLocationPanelOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string>("");

  const locationStatus: "idle" | "loading" | "success" | "error" = locating
    ? "loading"
    : active
      ? "success"
      : locationError
        ? "error"
        : "idle";
  const locationCoords =
    typeof active?.lat === "number" && typeof active?.lng === "number"
      ? { lat: active.lat, lng: active.lng }
      : null;
  const savedLocationText = active ? `${active.label} — ${active.details}` : "";

  // حساب أجرة التوصيل
  const deliveryFee = delivery === "home" && totalPrice < FREE_DELIVERY_THRESHOLD ? DELIVERY_FEE : 0;
  const grandTotal = totalPrice + deliveryFee;

  useEffect(() => {
    if (storeStatus === "pickup_only") setDelivery("pickup");
  }, [storeStatus]);

  useEffect(() => {
    if (remember) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ name, phone, remember: true }));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, [name, phone, remember]);

  const chooseSavedLocation = (id: string) => {
    setActiveLocationId(id);
    setLocationError("");
    setLocationPanelOpen(false);
  };

  const useNewLocation = () => {
    if (!navigator.geolocation) {
      setLocationError("المتصفح لا يدعم تحديد الموقع");
      return;
    }
    setLocating(true);
    setLocationError("");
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
        setLocationPanelOpen(false);
      },
      () => {
        setLocating(false);
        setLocationError("لم يتم السماح بالوصول للموقع، تأكد من إذن الموقع في المتصفح");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const [validationError, setValidationError] = useState<string>("");
  const errorRef = useRef<HTMLDivElement>(null);

  const showError = (msg: string) => {
    setValidationError(msg);
    setTimeout(() => errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 100);
  };

  const handleWhatsAppCheckout = async () => {
    if (!name.trim()) { showError("الرجاء إدخال الاسم الكامل"); return; }
    if (!phone.trim()) { showError("الرجاء إدخال رقم الهاتف"); return; }
    if (!/^\d{10}$/.test(phone.trim())) { showError("رقم الهاتف يجب أن يتكون من 10 أرقام فقط (بدون حروف أو رموز)"); return; }
    if (delivery === "home" && locationStatus !== "success") { showError("الرجاء اختيار موقع التوصيل"); return; }
    setValidationError("");
    setIsSubmitting(true);

    const phoneNumber = "963962823756";
    const locationText = locationCoords
      ? `https://maps.google.com/?q=${locationCoords.lat},${locationCoords.lng}`
      : savedLocationText || "—";

    let savedOrderId: number | null = null;

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          customerName: name || null,
          customerPhone: phone || null,
          notes: `الموقع: ${locationText} | طريقة الاستلام: ${delivery === "home" ? "توصيل للمنزل" : "استلام من المحل"}`,
          totalPrice: grandTotal,
          items: items.map((item) => {
            const unitPrice = item.selectedWeight && item.product.soldByWeight
              ? (item.selectedWeight / 1000) * item.product.price
              : item.product.price;
            return {
              productId: item.product.id,
              nameAr: item.product.nameAr,
              price: unitPrice,
              quantity: item.quantity,
              selectedWeight: item.selectedWeight ?? null,
              lineTotal: unitPrice * item.quantity,
            };
          }),
        }),
      });

      if (!res.ok) {
        let errorDetail = "";
        try { const errJson = await res.json(); errorDetail = errJson?.error ?? `HTTP ${res.status}`; } catch { errorDetail = `HTTP ${res.status}`; }
        setIsSubmitting(false);
        showError(`تعذر حفظ الطلب بالنظام (${errorDetail}). حاول مرة أخرى أو تواصل معنا مباشرة.`);
        return;
      }

      const orderData = await res.json();
      savedOrderId = orderData?.id ?? null;
    } catch (err) {
      setIsSubmitting(false);
      showError("تعذر الاتصال بالسيرفر لحفظ الطلب. تحقق من الإنترنت وحاول مرة أخرى.");
      return;
    }

    setIsSubmitting(false);

    const now = new Date();
    const invoiceNumber = savedOrderId ? `BZ-${1000 + savedOrderId}` : `BZ-${Date.now().toString().slice(-4)}`;
    const dateStr = now.toLocaleDateString("ar-SY", { year: "numeric", month: "2-digit", day: "2-digit" });
    const timeStr = now.toLocaleTimeString("ar-SY", { hour: "2-digit", minute: "2-digit" });

    let orderItems = "";
    items.forEach((item) => {
      const weightText = item.selectedWeight
        ? item.selectedWeight >= 1000 ? `${item.selectedWeight / 1000} كيلو` : `${item.selectedWeight} غ`
        : null;
      const unitPrice = item.selectedWeight && item.product.soldByWeight
        ? (item.selectedWeight / 1000) * item.product.price
        : item.product.price;
      const lineTotal = unitPrice * item.quantity;
      if (item.flavorBreakdown && item.flavorBreakdown.length > 0) {
        const flavorText = item.flavorBreakdown.map(f => `${f.flavor} ×${f.quantity}`).join("، ");
        orderItems += `• ${item.product.nameAr}${weightText ? ` - ${weightText}` : ""} | النكهات: ${flavorText} — ${lineTotal.toLocaleString("ar-SY")} ل.س\n`;
      } else {
        orderItems += `• ${item.product.nameAr}${weightText ? ` - ${weightText}` : ""} (الكمية: ${item.quantity}) — ${lineTotal.toLocaleString("ar-SY")} ل.س\n`;
      }
    });

    const deliveryMethod = delivery === "home" ? "توصيل للمنزل 🛵" : "استلام من المحل 🏪";

    let message = `☕ *متجر بن الزين | طلب جديد*\n`;
    message += `━━━━━━━━━━━━━━━━━━\n`;
    message += `🧾 *رقم الفاتورة:* ${invoiceNumber}\n`;
    message += `📅 *التاريخ:* ${dateStr}  🕐 *الوقت:* ${timeStr}\n`;
    message += `━━━━━━━━━━━━━━━━━━\n\n`;
    message += `👤 *بيانات الزبون:*\n`;
    message += `الاسم: ${name || "—"}\n`;
    message += `رقم الهاتف: ${phone || "—"}\n`;
    if (delivery === "home") {
      message += `📍 الموقع: ${locationText}\n`;
    }
    message += `\n🛒 *تفاصيل الطلب:*\n`;
    message += orderItems;
    message += `\n📦 *طريقة الاستلام:* ${deliveryMethod}\n`;
    if (delivery === "home") {
      message += deliveryFee > 0
        ? `🚚 *أجرة التوصيل:* ${DELIVERY_FEE} ل.س\n`
        : `🚚 *التوصيل:* مجاني ✅\n`;
    }
    message += `━━━━━━━━━━━━━━━━━━\n`;
    message += `💰 *المجموع النهائي:* ${grandTotal.toLocaleString("ar-SY")} ل.س\n`;
    message += `━━━━━━━━━━━━━━━━━━\n`;
    message += `🙏 شكراً لتسوقكم معنا!`;

    clearCart();
    window.open(`https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`, "_blank");
  };

  if (items.length === 0) {
    return (
      <div className="container mx-auto px-4 py-24 min-h-[70vh] flex flex-col items-center justify-center text-center">
        <div className="w-24 h-24 bg-muted rounded-full flex items-center justify-center text-muted-foreground mb-6">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <h2 className="text-3xl font-black text-foreground mb-4">سلة المشتريات فارغة</h2>
        <p className="text-muted-foreground text-lg mb-8 max-w-md">لم تقم بإضافة أي منتجات إلى سلة المشتريات بعد. اكتشف منتجاتنا المميزة.</p>
        <Button size="lg" className="font-bold px-8 text-lg" asChild>
          <Link href="/products">تصفح المنتجات</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 pb-40 md:pb-12 min-h-screen">
      <h1 className="text-4xl font-black text-primary mb-8">سلة المشتريات</h1>

      <div className="grid lg:grid-cols-3 gap-12">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
            <div className="hidden md:grid grid-cols-12 gap-4 p-4 bg-muted/50 border-b border-border font-bold text-muted-foreground text-sm">
              <div className="col-span-6">المنتج</div>
              <div className="col-span-3 text-center">الكمية</div>
              <div className="col-span-2 text-left">المجموع</div>
              <div className="col-span-1"></div>
            </div>

            <div className="divide-y divide-border">
              {items.map((item, index) => {
                const unitPrice = item.selectedWeight && item.product.soldByWeight
                  ? (item.selectedWeight / 1000) * item.product.price
                  : item.product.price;
                const itemTotal = unitPrice * item.quantity;
                const hasFlavors = item.flavorBreakdown && item.flavorBreakdown.length > 0;

                return (
                  <div key={`${item.product.id}-${item.selectedWeight}-${index}`} className="p-3 md:p-6 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center">
                    <div className="col-span-1 md:col-span-6 flex items-start gap-3">
                      <div className="w-14 h-14 rounded-lg overflow-hidden bg-muted flex-shrink-0 border border-border">
                        {item.product.imageUrl ? (
                          <img src={item.product.imageUrl} alt={item.product.nameAr} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-muted-foreground">صورة</div>
                        )}
                      </div>
                      <div>
                        <h3 className="font-bold text-base text-foreground line-clamp-1">{item.product.nameAr}</h3>
                        {item.selectedWeight && (
                          <p className="text-xs text-muted-foreground font-medium">
                            الوزن: {item.selectedWeight >= 1000 ? `${item.selectedWeight / 1000} كيلو` : `${item.selectedWeight} غ`}
                          </p>
                        )}
                        {hasFlavors && (
                          <div className="flex flex-wrap gap-1.5 mt-2">
                            {item.flavorBreakdown!.map(fb => (
                              <div key={fb.flavor} className="flex items-center gap-1 rounded-lg border px-2 py-1" style={{ backgroundColor: "#4A3525", borderColor: "#4A3525" }}>
                                <button onClick={() => { const updated = item.flavorBreakdown!.map(f => f.flavor === fb.flavor ? { ...f, quantity: Math.max(0, f.quantity - 1) } : f).filter(f => f.quantity > 0); if (updated.length > 0) { updateFlavorBreakdown(item.product.id, updated, item.selectedWeight); } else { removeItem(item.product.id, item.selectedWeight); } }} className="w-4 h-4 flex items-center justify-center rounded hover:bg-white/10 transition-colors" style={{ color: "#F5EDD8" }}><Minus className="w-2.5 h-2.5" /></button>
                                <span className="text-xs font-bold min-w-[14px] text-center" style={{ color: "#F5EDD8" }}>{fb.quantity}</span>
                                <button onClick={() => { const updated = item.flavorBreakdown!.map(f => f.flavor === fb.flavor ? { ...f, quantity: f.quantity + 1 } : f); updateFlavorBreakdown(item.product.id, updated, item.selectedWeight); }} className="w-4 h-4 flex items-center justify-center rounded hover:bg-white/10 transition-colors" style={{ color: "#F5EDD8" }}><Plus className="w-2.5 h-2.5" /></button>
                                <span className="text-xs font-semibold mr-0.5" style={{ color: "#F5EDD8" }}>{fb.flavor}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        <p className="text-primary font-bold text-sm mt-0.5 md:hidden">{itemTotal.toLocaleString("ar-SY")} ل.س</p>
                      </div>
                    </div>

                    <div className="col-span-1 md:col-span-3 flex items-center md:justify-center">
                      {hasFlavors ? (
                        <span className="text-sm font-bold text-muted-foreground">الإجمالي: {item.quantity}</span>
                      ) : (
                        <div className="flex items-center bg-background border border-border rounded-lg h-8 md:h-10">
                          <button onClick={() => updateQuantity(item.product.id, Math.max(1, item.quantity - 1), item.selectedWeight)} className="w-8 md:w-10 h-full flex items-center justify-center hover:bg-muted text-foreground transition-colors rounded-r-lg"><Minus className="w-3 h-3" /></button>
                          <span className="w-8 md:w-10 text-center font-bold text-sm">{item.quantity}</span>
                          <button onClick={() => updateQuantity(item.product.id, item.quantity + 1, item.selectedWeight)} className="w-8 md:w-10 h-full flex items-center justify-center hover:bg-muted text-foreground transition-colors rounded-l-lg"><Plus className="w-3 h-3" /></button>
                        </div>
                      )}
                    </div>

                    <div className="hidden md:block col-span-2 text-left font-black text-lg text-primary">
                      {itemTotal.toLocaleString("ar-SY")} <span className="text-xs text-muted-foreground font-normal">ل.س</span>
                    </div>

                    <div className="col-span-1 text-left md:text-center absolute left-4 md:static">
                      <button onClick={() => removeItem(item.product.id, item.selectedWeight)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <Button variant="outline" onClick={clearCart} className="text-muted-foreground">إفراغ السلة</Button>
          </div>
        </div>

        <div className="lg:col-span-1 space-y-4">
          <div className="bg-card rounded-2xl shadow-sm border border-border p-6">
            <h2 className="text-lg font-black text-foreground mb-4 flex items-center gap-2">
              <User className="w-5 h-5 text-primary" />
              بيانات الزبون
            </h2>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1 block">الاسم الكامل</label>
                <div className="relative">
                  <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="الاسم الكامل" value={name} onChange={(e) => setName(e.target.value)} className="pr-10 h-11 rounded-xl" />
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1 block">رقم الهاتف</label>
                <div className="relative">
                  <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input placeholder="رقم الهاتف (10 أرقام)" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} className="pr-10 h-11 rounded-xl font-sans" type="tel" inputMode="numeric" />
                </div>
              </div>
              {delivery === "home" && (
                <div>
                  <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide mb-1 block">موقع التوصيل</label>
                  <button onClick={() => setLocationPanelOpen((open) => !open)} disabled={locating} className={`w-full rounded-xl border flex items-center gap-3 px-3 py-3 text-sm font-medium transition-all text-right ${locationStatus === "success" ? "border-green-400 bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-300" : locationStatus === "error" ? "border-red-300 bg-red-50 dark:bg-red-950/30 text-red-500" : "border-input bg-muted/40 text-muted-foreground hover:bg-muted/70"}`}>
                    {locationStatus === "success" ? <CheckCircle className="w-4 h-4 flex-shrink-0 text-green-500" /> : locationStatus === "loading" ? <Navigation className="w-4 h-4 flex-shrink-0 animate-pulse" /> : <MapPin className="w-4 h-4 flex-shrink-0" />}
                    <ChevronDown className={`w-4 h-4 flex-shrink-0 transition-transform duration-200 ${locationPanelOpen ? "rotate-180" : ""}`} />
                    <span className="flex-1 text-right">{locationStatus === "loading" ? "جاري تحديد الموقع..." : locationStatus === "success" ? savedLocationText || "تم تحديد الموقع ✓" : "📍 اختر موقع التوصيل"}</span>
                  </button>
                  {locationPanelOpen && (
                    <div className="mt-2 rounded-xl border border-border bg-card overflow-hidden">
                      {locations.length > 0 && (
                        <div className="divide-y divide-border">
                          {locations.map((location) => {
                            const isActive = location.id === active?.id;
                            return (
                              <button
                                key={location.id}
                                type="button"
                                onClick={() => chooseSavedLocation(location.id)}
                                className="w-full flex items-center gap-2 px-3 py-2.5 text-right hover:bg-muted/50 transition-colors"
                              >
                                <MapPin className="w-4 h-4 flex-shrink-0 text-primary" />
                                <span className="flex-1 min-w-0">
                                  <span className="block text-sm font-bold text-foreground truncate">{location.label}</span>
                                  <span className="block text-xs text-muted-foreground truncate">{location.details}</span>
                                </span>
                                {isActive && <CheckCircle className="w-4 h-4 flex-shrink-0 text-green-500" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={useNewLocation}
                        disabled={locating}
                        className="w-full flex items-center gap-2 px-3 py-3 text-sm font-bold text-primary hover:bg-muted/50 transition-colors disabled:opacity-60 border-t border-border"
                      >
                        {locating ? <Navigation className="w-4 h-4 animate-pulse" /> : <Plus className="w-4 h-4" />}
                        <span className="flex-1 text-right">{locating ? "جاري تحديد الموقع..." : "تحديد موقع جديد"}</span>
                      </button>
                    </div>
                  )}
                  {locationStatus === "error" && <p className="text-xs text-red-500 mt-1 font-medium">{locationError}</p>}
                  {locationStatus === "success" && locationCoords && (
                    <a href={`https://maps.google.com/?q=${locationCoords.lat},${locationCoords.lng}`} target="_blank" rel="noopener noreferrer" className="text-xs text-primary underline mt-1 block font-medium">عرض موقعك على الخريطة</a>
                  )}
                </div>
              )}
              <label className="flex items-center gap-2.5 cursor-pointer select-none mt-1">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="w-4 h-4 rounded border-input accent-primary cursor-pointer" />
                <span className="text-sm font-medium text-muted-foreground">تذكرني (حفظ بياناتي للمرة القادمة)</span>
              </label>
            </div>
          </div>

          <div className="bg-card rounded-2xl shadow-sm border border-border p-6">
            <h2 className="text-lg font-black text-foreground mb-4">طريقة الاستلام:</h2>
            <div className="grid grid-cols-2 gap-3">
              <button onClick={() => storeStatus !== "pickup_only" && setDelivery("home")} disabled={storeStatus === "pickup_only"} className={`flex flex-col items-center gap-2 py-4 px-3 rounded-xl border-2 text-sm font-bold transition-all ${storeStatus === "pickup_only" ? "border-border bg-muted text-muted-foreground opacity-40 cursor-not-allowed" : delivery === "home" ? "border-primary bg-primary/5 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"}`}>
                <Truck className="w-6 h-6" />
                توصيل للمنزل 🛵
              </button>
              <button onClick={() => setDelivery("pickup")} className={`flex flex-col items-center gap-2 py-4 px-3 rounded-xl border-2 text-sm font-bold transition-all ${delivery === "pickup" ? "border-primary bg-primary/5 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"}`}>
                <Store className="w-6 h-6" />
                استلام من المحل 🏪
              </button>
            </div>
          </div>

          <div className="bg-card rounded-2xl shadow-md border border-border p-6 md:p-8 sticky top-28">
            <h2 className="text-2xl font-black border-b border-border pb-4 mb-6">ملخص الطلب</h2>
            <div className="space-y-4 mb-6 text-lg">
              <div className="flex justify-between font-medium">
                <span className="text-muted-foreground">عدد العناصر</span>
                <span>{items.reduce((sum, i) => sum + i.quantity, 0)}</span>
              </div>
              <div className="flex justify-between font-medium">
                <span className="text-muted-foreground">المجموع</span>
                <span>{totalPrice.toLocaleString("ar-SY")} ل.س</span>
              </div>
              {delivery === "home" && (
                <div className="flex justify-between font-medium">
                  <span className="text-muted-foreground">أجرة التوصيل</span>
                  {deliveryFee > 0 ? (
                    <span className="text-destructive font-bold">{DELIVERY_FEE} ل.س</span>
                  ) : (
                    <span className="text-green-600 font-bold">مجاني ✅</span>
                  )}
                </div>
              )}
              {delivery === "home" && totalPrice < FREE_DELIVERY_THRESHOLD && (
                <p className="text-xs text-muted-foreground bg-muted/50 rounded-lg px-3 py-2">
                  أضف {(FREE_DELIVERY_THRESHOLD - totalPrice).toLocaleString("ar-SY")} ل.س للحصول على توصيل مجاني
                </p>
              )}
              <div className="flex justify-between font-black text-xl text-primary pt-4 border-t border-border">
                <span>المجموع الكلي</span>
                <span>{grandTotal.toLocaleString("ar-SY")} <span className="text-sm font-medium text-muted-foreground">ل.س</span></span>
              </div>
            </div>

            {storeStatus === "closed" ? (
              <div className="bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300 p-4 rounded-xl text-sm font-semibold mb-6 border border-red-200 dark:border-red-900/50 flex items-center gap-2">
                <XCircle className="w-4 h-4 flex-shrink-0" />
                المتجر مغلق حالياً، لا يمكن إتمام الطلبات في هذا الوقت.
              </div>
            ) : !userLoading && !user ? (
              <div className="space-y-3">
                <div className="bg-yellow-50 dark:bg-yellow-950/30 text-yellow-800 dark:text-yellow-300 p-4 rounded-xl text-sm font-semibold border border-yellow-200 dark:border-yellow-900/50 flex items-center gap-2">
                  <LogIn className="w-4 h-4 flex-shrink-0" />
                  يجب تسجيل الدخول أولاً لإتمام الطلب
                </div>
                <div className="hidden md:block">
                  <Button size="lg" className="w-full h-14 text-lg font-bold gap-2" asChild>
                    <Link href="/login"><LogIn className="w-5 h-5" />تسجيل الدخول</Link>
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {validationError && (
                  <div ref={errorRef} className="bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 p-3 rounded-xl text-sm font-semibold mb-3 border border-red-200 dark:border-red-900/50 flex items-center gap-2">
                    <XCircle className="w-4 h-4 flex-shrink-0" />{validationError}
                  </div>
                )}
                <div className="bg-green-50 dark:bg-green-950/30 text-green-800 dark:text-green-300 p-4 rounded-xl text-sm font-medium mb-4 md:mb-6 border border-green-200 dark:border-green-900/50">
                  سيتم إرسال تفاصيل طلبك عبر واتساب لتأكيد وقت التوصيل.
                </div>
                {/* زر الطلب داخل البطاقة للشاشات الكبيرة فقط — على الجوال يظهر في الشريط الثابت أسفل الشاشة */}
                <div className="hidden md:block">
                  <Button size="lg" disabled={isSubmitting} className="w-full h-14 text-lg font-bold gap-3 bg-[#25D366] hover:bg-[#128C7E] text-white shadow-lg shadow-[#25D366]/20 border-none disabled:opacity-50 disabled:cursor-not-allowed" onClick={handleWhatsAppCheckout}>
                    {isSubmitting ? "جاري إرسال الطلب..." : "اطلب عبر واتساب"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* شريط الطلب الثابت أسفل الشاشة (الجوال فقط) — فوق شريط التنقل السفلي */}
      {storeStatus !== "closed" && (
        <div
          className="md:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-40 border-t border-primary/20 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur-md"
          style={{ backgroundColor: "rgba(232, 213, 176, 0.95)" }}
        >
          <div className="px-4 py-2.5 flex items-center gap-3">
            <div className="flex flex-col leading-tight flex-shrink-0">
              <span className="text-[11px] font-medium text-muted-foreground">المجموع الكلي</span>
              <span className="text-base font-black text-primary">
                {grandTotal.toLocaleString("ar-SY")} <span className="text-[10px] font-medium text-muted-foreground">ل.س</span>
              </span>
            </div>
            {!userLoading && !user ? (
              <Button className="flex-1 h-11 text-sm font-bold gap-2" asChild>
                <Link href="/login"><LogIn className="w-4 h-4" />تسجيل الدخول</Link>
              </Button>
            ) : (
              <Button className="flex-1 h-11 text-sm font-bold gap-2 bg-[#25D366] hover:bg-[#128C7E] text-white shadow-lg shadow-[#25D366]/20 border-none disabled:opacity-50 disabled:cursor-not-allowed" disabled={isSubmitting} onClick={handleWhatsAppCheckout}>
                {isSubmitting ? "جاري الإرسال..." : "اطلب عبر واتساب"}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
