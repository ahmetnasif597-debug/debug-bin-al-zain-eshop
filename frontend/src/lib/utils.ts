import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// يرجع رابط صورة آمناً فقط (http/https/blob/data:image)، وإلا نصاً فارغاً.
// يمنع أي قيمة غير متوقعة من الوصول إلى src الخاصة بالصورة.
export function safeImageSrc(value: string | null | undefined): string {
  if (!value) return ""
  const raw = value.trim()
  if (raw.toLowerCase().startsWith("data:image/")) return raw
  try {
    const url = new URL(raw, window.location.origin)
    if (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "blob:") {
      return url.href
    }
  } catch {
    // رابط غير صالح: نرجّع نصاً فارغاً
  }
  return ""
}
