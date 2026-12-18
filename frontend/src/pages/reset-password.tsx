import { useState } from "react";
import { motion } from "framer-motion";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Lock, Eye, EyeOff, KeyRound, CheckCircle2 } from "lucide-react";

function readToken(): string {
  // المسار يدعم وضع الهاش (#/reset-password?token=...) والاستعلام العادي
  const hash = window.location.hash || "";
  const queryIndex = hash.indexOf("?");
  if (queryIndex !== -1) {
    const fromHash = new URLSearchParams(hash.slice(queryIndex + 1)).get("token");
    if (fromHash) return fromHash;
  }
  return new URLSearchParams(window.location.search).get("token") ?? "";
}

export default function ResetPasswordPage() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const token = readToken();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      toast({ title: "رابط إعادة التعيين غير صالح", variant: "destructive" });
      return;
    }
    if (password.length < 6) {
      toast({ title: "كلمة المرور يجب أن تكون 6 أحرف على الأقل", variant: "destructive" });
      return;
    }
    if (password !== confirm) {
      toast({ title: "كلمتا المرور غير متطابقتين", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ token, newPassword: password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: data.error || "تعذر إعادة تعيين كلمة المرور", variant: "destructive" });
        return;
      }
      setDone(true);
    } catch {
      toast({ title: "خطأ في الاتصال بالخادم", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-card to-background py-12 px-4">
      <div className="w-full max-w-md">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center mb-8"
        >
          <BrandLogo className="w-32 mx-auto mb-4" />
          <p className="text-muted-foreground font-medium text-sm">مذاق القهوة الأصلية</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="bg-card rounded-3xl shadow-xl border border-border p-8"
        >
          {done ? (
            <div className="text-center space-y-4">
              <CheckCircle2 className="w-14 h-14 text-green-500 mx-auto" />
              <h2 className="text-2xl font-black text-foreground">تم تغيير كلمة المرور</h2>
              <p className="text-muted-foreground text-sm">يمكنك الآن تسجيل الدخول بكلمة المرور الجديدة.</p>
              <Button className="w-full font-bold h-11" onClick={() => navigate("/login")}>
                تسجيل الدخول
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="text-center mb-2">
                <h2 className="text-2xl font-black text-foreground flex items-center justify-center gap-2">
                  <KeyRound className="w-5 h-5 text-primary" />
                  كلمة مرور جديدة
                </h2>
                <p className="text-muted-foreground text-sm mt-1">أدخل كلمة مرور جديدة لحسابك</p>
              </div>

              {!token && (
                <div className="bg-yellow-50 dark:bg-yellow-950/30 text-yellow-800 dark:text-yellow-300 p-3 rounded-xl text-sm font-medium border border-yellow-200 dark:border-yellow-900/50">
                  رابط إعادة التعيين غير صالح. اطلب رابطاً جديداً من المتجر عبر واتساب.
                </div>
              )}

              <div className="space-y-2">
                <Label className="font-bold">كلمة المرور الجديدة</Label>
                <div className="relative">
                  <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="6 أحرف على الأقل"
                    className="pr-10 pl-10"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="font-bold">تأكيد كلمة المرور الجديدة</Label>
                <div className="relative">
                  <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="أعد إدخال كلمة المرور"
                    className="pr-10"
                    required
                    minLength={6}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </div>
              </div>

              <Button type="submit" className="w-full font-bold h-11 text-base" disabled={loading || !token}>
                {loading ? "جاري الحفظ..." : "حفظ كلمة المرور"}
              </Button>
            </form>
          )}
        </motion.div>

        <p className="text-center text-primary/40 mt-6 text-xl">❋ ❋ ❋</p>
      </div>
    </div>
  );
}
