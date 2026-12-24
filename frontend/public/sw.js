// Service Worker — بن الزين
// يتولى: استقبال Push notifications + التعامل مع الضغط عليها

// ─── كاش الصور على جهاز الزبون ───────────────────────────────────────────────
// تُخزَّن صور المنتجات والأقسام في المتصفح لتفتح فوراً عند الزيارة التالية وتعمل بدون إنترنت.
const IMAGE_CACHE = "bin-al-zain-images-v1";
const MAX_IMAGE_ENTRIES = 80;
const IMAGE_HOSTS = ["res.cloudinary.com", "images.unsplash.com"];

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((n) => n.startsWith("bin-al-zain-images-") && n !== IMAGE_CACHE)
            .map((n) => caches.delete(n))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isImageRequest(request) {
  if (request.destination === "image") return true;
  try {
    const url = new URL(request.url);
    if (url.origin === self.location.origin) {
      return /\.(png|jpe?g|webp|gif|avif|svg|ico)$/i.test(url.pathname);
    }
    return IMAGE_HOSTS.includes(url.hostname) && /\.(png|jpe?g|webp|gif|avif|svg)$/i.test(url.pathname);
  } catch {
    return false;
  }
}

async function cacheImage(request, response) {
  if (!response) return;
  // نُخزّن فقط الاستجابات الناجحة (opaque مسموح لصور Cloudinary)
  if (!(response.ok || response.type === "opaque")) return;
  const cache = await caches.open(IMAGE_CACHE);
  await cache.put(request, response.clone());
  const keys = await cache.keys();
  if (keys.length > MAX_IMAGE_ENTRIES) {
    // حذف الأقدم أولاً
    const excess = keys.length - MAX_IMAGE_ENTRIES;
    for (let i = 0; i < excess; i++) await cache.delete(keys[i]);
  }
}

// ─── معالج fetch — شرط أساسي ليتعرف كروم على الموقع كتطبيق قابل للتثبيت (WebAPK) ──
// الصور: من الكاش فوراً + تحديث بالخلفية عند توفر الشبكة.
// باقي الطلبات: تمرير شفاف، الشبكة أولاً، ومع فشل الاتصال نُرجع النسخة المخزّنة إن وُجدت.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const request = event.request;

  if (isImageRequest(request)) {
    event.respondWith(
      caches.open(IMAGE_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((response) => {
            cacheImage(request, response.clone()).catch(() => {});
            return response;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(network);
          return cached;
        }
        const fresh = await network;
        return fresh || Response.error();
      })
    );
    return;
  }

  event.respondWith(
    fetch(request).catch(() => caches.match(request))
  );
});

// ─── استقبال Push ────────────────────────────────────────────────────────────
self.addEventListener("push", (e) => {
  let payload = { title: "بن الزين", body: "إشعار جديد", url: "/", tag: "default", type: "general" };

  if (e.data) {
    try {
      payload = { ...payload, ...e.data.json() };
    } catch {
      payload.body = e.data.text();
    }
  }

  // إشعار الأدمن (طلب جديد) — أقوى وأبقى على الشاشة حتى يضغط عليه
  const isAdminNotification = payload.type === "admin_order" || (payload.url ?? "").startsWith("/admin");

  const notificationOptions = {
    body:             payload.body,
    icon:             "/icon-192.png",
    badge:            "/favicon-192.png",
    tag:              payload.tag,
    renotify:         true,
    dir:              "rtl",
    lang:             "ar",
    data:             { url: payload.url },

    // اهتزاز: pattern بـ ms  [اهتزاز, توقف, اهتزاز, ...]
    vibrate: isAdminNotification
      ? [300, 100, 300, 100, 300]   // 3 نبضات قوية للأدمن
      : [200, 100, 200],            // نبضتان للزبون

    // requireInteraction: يبقى الإشعار ظاهراً حتى يضغط عليه (سطح المكتب)
    requireInteraction: isAdminNotification,

    // actions — زر سريع للأدمن
    actions: isAdminNotification
      ? [{ action: "open", title: "📋 عرض الطلبات" }]
      : [],
  };

  e.waitUntil(
    self.registration.showNotification(payload.title, notificationOptions)
  );
});

// ─── ضغط على الإشعار ─────────────────────────────────────────────────────────
self.addEventListener("notificationclick", (e) => {
  e.notification.close();

  // الضغط على الزر السريع أو على الإشعار نفسه
  const targetUrl = e.notification.data?.url ?? "/";

  e.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        // لو التطبيق مفتوح بالفعل — نُنقل إليه ونفتح الصفحة المطلوبة
        for (const client of clientList) {
          if ("focus" in client) {
            client.navigate(targetUrl);
            return client.focus();
          }
        }
        // لو مغلق — نفتح نافذة جديدة
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
