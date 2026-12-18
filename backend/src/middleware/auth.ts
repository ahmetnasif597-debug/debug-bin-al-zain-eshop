import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../lib/jwt.js";

/**
 * Reads the JWT from the httpOnly cookie "token",
 * verifies it, and attaches the decoded payload to req.user.
 * Never rejects the request — routes decide what to do with an absent user.
 */
export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  // تم تصحيح الكلمة إلى undefined هنا:
  const token: string | undefined = (req as any).cookies?.token;
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      (req as any).user = payload;
    }
  }
  next();
}

/**
 * يرفض الطلب فوراً بـ 401 قبل أي معالجة إذا لم يكن المستخدم مسؤولاً.
 */
export function requireAdmin(req: any, res: Response, next: NextFunction): void {
  if (!req.user?.isAdmin) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

/**
 * يرفض الطلب فوراً بـ 401 قبل أي معالجة إذا لم يكن المستخدم زبوناً مسجّلاً.
 */
export function requireCustomer(req: any, res: Response, next: NextFunction): void {
  if (!req.user?.customerId) {
    res.status(401).json({ error: "غير مسجل الدخول" });
    return;
  }
  next();
}
