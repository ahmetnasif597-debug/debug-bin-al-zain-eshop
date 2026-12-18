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
      return optimizeCloudinaryUrl(url.href)
    }
  } catch {
    // رابط غير صالح: نرجّع نصاً فارغاً
  }
  return ""
}

// يحسّن روابط صور Cloudinary القديمة عند العرض: WebP تلقائي، جودة تلقائية، وحد أقصى 1600px.
export function optimizeCloudinaryUrl(value: string, width = 1600): string {
  if (!value) return value
  try {
    const url = new URL(value)
    if (!/(^|\.)res\.cloudinary\.com$/i.test(url.hostname)) return value
    const marker = "/image/upload/"
    const idx = url.pathname.indexOf(marker)
    if (idx === -1) return value
    const rest = url.pathname.slice(idx + marker.length)
    const firstSeg = rest.split("/")[0] || ""
    // إذا كان الرابط يحتوي تحويلات مسبقةً فلا نكررها
    if (firstSeg.includes(",") || /^[a-z]{1,2}_[^/]+$/i.test(firstSeg)) return value
    url.pathname = url.pathname.slice(0, idx + marker.length) + `f_auto,q_auto:good,w_${width},h_${width},c_limit/` + rest
    return url.href
  } catch {
    return value
  }
}

// يضغط الصورة في المتصفح قبل الرفع: حد أقصى للأبعاد 1600px وتحويل إلى WebP بجودة 0.8.
// إذا لم تفد المضغوطة أو فشل التحويل نرجع الملف الأصلي.
export async function compressImage(file: File, opts: { maxSize?: number; quality?: number } = {}): Promise<File> {
  const { maxSize = 1600, quality = 0.8 } = opts
  if (file.type === "image/gif" || file.type === "image/svg+xml") return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext("2d")
    if (!ctx) return file
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality))
    if (!blob || blob.size >= file.size) return file
    const name = file.name.replace(/\.[^.]+$/, "") + ".webp"
    return new File([blob], name, { type: "image/webp" })
  } catch {
    return file
  }
}
