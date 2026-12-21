import express from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import router from "./routes/index.js";
import { logger } from "./lib/logger.js";
import { attachUser } from "./middleware/auth.js";
import { assertAdminAuthConfigured } from "./lib/adminAuth.js";
import { createSharedRateLimiter } from "./lib/rateLimitStore.js";

// فشل سريع عند التشغيل: في الإنتاج يجب وجود ADMIN_PASSWORD_HASH صالح (bcrypt cost >= 12)
assertAdminAuthConfigured();

const app: any = express();
const isProduction = process.env.NODE_ENV === "production";

app.set("trust proxy", 1);

// الواجهة والـ API على نفس النطاق (انظر vercel.json) فلا حاجة لـ CORS افتراضياً.
// لإضافة نطاق آخر مسموح: ALLOWED_ORIGINS=https://example.com,https://www.example.com
const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean),
);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req: any) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res: any) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

app.use(
  cors({
    credentials: true,
    origin(origin, callback) {
      // بدون Origin = نفس النطاق أو طلب من غير متصفح (تطبيق موبايل، cron)
      if (!origin || allowedOrigins.has(origin) || !isProduction) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  }),
);

// كل الحدود تستخدم مخزناً مشتركاً (Upstash Redis عند ضبط UPSTASH_REDIS_REST_URL/TOKEN)
// حدّ عام للـ API، وحدّ أضيق على تسجيل الدخول والتسجيل، وحدّ خاص لإنشاء الطلبات
const apiLimiter = createSharedRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  prefix: "api",
  message: { error: "طلبات كثيرة، الرجاء المحاولة لاحقاً" },
});
const authLimiter = createSharedRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  prefix: "auth",
  message: { error: "محاولات كثيرة، الرجاء المحاولة بعد 15 دقيقة" },
});
const ordersLimiter = createSharedRateLimiter({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  prefix: "orders-create",
  message: { error: "طلبات كثيرة، الرجاء المحاولة بعد قليل" },
});

// حدّ حجم الحمولة لمنع الطلبات الضخمة
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());

// حماية CSRF: الكوكي sameSite=lax، وهنا نرفض أي طلب يغيّر البيانات من نطاق غير مسموح
function rejectCrossSiteWrites(req: any, res: any, next: any) {
  if (!isProduction || ["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }
  // المتصفحات الحديثة ترسل هذا الترويس: نرفض أي كتابة من نطاق آخر
  const fetchSite = req.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return res.status(403).json({ error: "طلب مرفوض: مصدر غير مسموح" });
  }
  const origin = req.get("origin");
  if (!origin) return next();
  const ownOrigin = `${req.protocol}://${req.get("host")}`;
  if (origin === ownOrigin || allowedOrigins.has(origin)) return next();
  return res.status(403).json({ error: "طلب مرفوض: مصدر غير مسموح" });
}
app.use(rejectCrossSiteWrites);

app.use(apiLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth/forgot-password", authLimiter);
app.use("/api/auth/reset-password", authLimiter);
// حدّ خاص لإنشاء الطلبات (POST فقط) لمنع الإغراق
app.use("/api/orders", (req: any, res: any, next: any) => {
  if (req.method === "POST") return ordersLimiter(req, res, next);
  return next();
});
app.use(attachUser);

app.use("/api", router);

export default app;
