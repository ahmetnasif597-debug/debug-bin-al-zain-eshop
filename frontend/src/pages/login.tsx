import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { User, Phone, Lock, LogIn, UserPlus, Eye, EyeOff, ArrowRight, MessageCircle, KeyRound } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetAuthMeQueryKey } from "@/lib/api-client";

type Tab = "login" | "register";

const SYRIAN_PHONE_REGEX = /^09\d{8}$/;

export default function LoginPage() {
  const [tab, setTab] = useState<Tab>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [loginForm, setLoginForm] = useState({ phone: "", password: "" });
  const [registerForm, setRegisterForm] = useState({ fullName: "", phone: "", password: "" });
  const [forgotMode, setForgotMode] = useState(false);
  const [forgotPhone, setForgotPhone] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMessage, setForgotMessage] = useState("");

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!SYRIAN_PHONE_REGEX.test(forgotPhone.trim())) {
      toast({ title: "رقم الهاتف يجب أن يكون رقماً سورياً صحيحاً (يبدأ بـ 09 ويتكون من 10 أرقام)", variant: "destructive" });
      return;
    }
    setForgotLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ phone: forgotPhone.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: data.error || "تعذر إرسال الطلب", variant: "destructive" });
        return;
      }
      setForgotMessage(data.message || "إذا كان الرقم مسجلاً لدينا، تواصل معنا عبر واتساب لإعادة تعيين كلمة المرور.");
    } catch {
      toast({ title: "خطأ في الاتصال بالخادم", variant: "destructive" });
    } finally {
      setForgotLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(loginForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "خطأ في تسجيل الدخول", variant: "destructive" });
      } else {
        // تحديث جلسة React Query فوراً حتى لا تظهر "يجب تسجيل الدخول" ببيانات قديمة
        queryClient.setQueryData(getGetAuthMeQueryKey(), data);
        await queryClient.invalidateQueries({ queryKey: getGetAuthMeQueryKey() });
        toast({ title: `أهلاً بك، ${data.fullName}!` });
        navigate("/");
      }
    } catch {
      toast({ title: "خطأ في الاتصال بالخادم", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!SYRIAN_PHONE_REGEX.test(registerForm.phone.trim())) {
      toast({ title: "رقم الهاتف يجب أن يكون رقماً سورياً صحيحاً (يبدأ بـ 09 ويتكون من 10 أرقام)", variant: "destructive" });
      return;
    }
    if (registerForm.password.length < 6) {
      toast({ title: "كلمة المرور يجب أن تكون 6 أحرف على الأقل", variant: "destructive" });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(registerForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: data.error || "خطأ في إنشاء الحساب", variant: "destructive" });
      } else {
        queryClient.setQueryData(getGetAuthMeQueryKey(), data);
        await queryClient.invalidateQueries({ queryKey: getGetAuthMeQueryKey() });
        toast({ title: "تم إنشاء حسابك بنجاح!", description: `أهلاً بك ${data.fullName}` });
        navigate("/");
      }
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
          transition={{ duration: 0.6 }}
          className="text-center mb-8"
        >
          <BrandLogo className="w-32 mx-auto mb-4" />
          <p className="text-muted-foreground font-medium text-sm">مذاق القهوة الأصلية</p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="bg-card rounded-3xl shadow-xl border border-border overflow-hidden"
        >
          <div className="flex relative">
            <button
              onClick={() => { setTab("login"); setForgotMode(false); }}
              className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 transition-colors relative z-10 ${
                tab === "login" ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LogIn className="w-4 h-4" />
              تسجيل الدخول
            </button>
            <button
              onClick={() => setTab("register")}
              className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 transition-colors relative z-10 ${
                tab === "register" ? "text-primary" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              إنشاء حساب
            </button>
            <motion.div
              className="absolute bottom-0 h-0.5 bg-primary rounded-full"
              animate={{ right: tab === "login" ? "0%" : "50%", width: "50%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
            />
          </div>

          <div className="p-8">
            <AnimatePresence mode="wait">
              {tab === "login" && forgotMode && (
                <motion.form
                  key="forgot"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleForgot}
                  className="space-y-5"
                >
                  <div className="text-center mb-2">
                    <h2 className="text-2xl font-black text-foreground">استعادة كلمة المرور</h2>
                    <p className="text-muted-foreground text-sm mt-1">أدخل رقم هاتفك وسنساعدك على استعادة حسابك</p>
                  </div>

                  {!forgotMessage ? (
                    <>
                      <div className="space-y-2">
                        <Label className="font-bold">رقم الهاتف</Label>
                        <div className="relative">
                          <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                          <Input
                            type="tel"
                            placeholder="09xxxxxxxx"
                            className="pr-10"
                            dir="ltr"
                            required
                            maxLength={10}
                            value={forgotPhone}
                            onChange={e => setForgotPhone(e.target.value.replace(/\D/g, ""))}
                          />
                        </div>
                      </div>
                      <Button type="submit" className="w-full font-bold h-11 text-base gap-2" disabled={forgotLoading}>
                        <KeyRound className="w-4 h-4" />
                        {forgotLoading ? "جاري الإرسال..." : "إرسال الطلب"}
                      </Button>
                    </>
                  ) : (
                    <div className="space-y-4">
                      <div className="bg-green-50 dark:bg-green-950/30 text-green-800 dark:text-green-300 p-4 rounded-xl text-sm font-medium border border-green-200 dark:border-green-900/50">
                        {forgotMessage}
                      </div>
                      <a
                        href={`https://wa.me/963962823756?text=${encodeURIComponent("مرحباً، نسيت كلمة المرور لحسابي في متجر بن الزين. رقم هاتفي: " + forgotPhone.trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 w-full h-11 rounded-md font-bold text-white bg-[#25D366] hover:bg-[#128C7E] transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        تواصل عبر واتساب
                      </a>
                    </div>
                  )}

                  <p className="text-center text-sm text-muted-foreground">
                    <button type="button" onClick={() => { setForgotMode(false); setForgotMessage(""); }} className="inline-flex items-center gap-1 text-primary font-bold hover:underline">
                      <ArrowRight className="w-4 h-4" />
                      العودة لتسجيل الدخول
                    </button>
                  </p>
                </motion.form>
              )}

              {tab === "login" && !forgotMode && (
                <motion.form
                  key="login"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleLogin}
                  className="space-y-5"
                >
                  <div className="text-center mb-6">
                    <h2 className="text-2xl font-black text-foreground">مرحباً بك</h2>
                    <p className="text-muted-foreground text-sm mt-1">سجّل دخولك للمتابعة</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">رقم الهاتف</Label>
                    <div className="relative">
                      <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="tel"
                        placeholder="09xxxxxxxx"
                        className="pr-10"
                        dir="ltr"
                        required
                        value={loginForm.phone}
                        onChange={e => setLoginForm({ ...loginForm, phone: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">كلمة المرور</Label>
                    <div className="relative">
                      <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        className="pr-10 pl-10"
                        required
                        value={loginForm.password}
                        onChange={e => setLoginForm({ ...loginForm, password: e.target.value })}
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

                  <div className="text-left -mt-2">
                    <button
                      type="button"
                      onClick={() => { setForgotPhone(loginForm.phone); setForgotMode(true); setForgotMessage(""); }}
                      className="text-xs font-bold text-primary hover:underline"
                    >
                      نسيت كلمة المرور؟
                    </button>
                  </div>

                  <Button type="submit" className="w-full font-bold h-11 text-base" disabled={loading}>
                    {loading ? "جاري الدخول..." : "تسجيل الدخول"}
                  </Button>

                  <p className="text-center text-sm text-muted-foreground">
                    ليس لديك حساب؟{" "}
                    <button type="button" onClick={() => setTab("register")} className="text-primary font-bold hover:underline">
                      أنشئ حساباً
                    </button>
                  </p>
                </motion.form>
              )}

              {tab === "register" && (
                <motion.form
                  key="register"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleRegister}
                  className="space-y-4"
                >
                  <div className="text-center mb-6">
                    <h2 className="text-2xl font-black text-foreground">إنشاء حساب جديد</h2>
                    <p className="text-muted-foreground text-sm mt-1">انضم إلى عائلة بن الزين</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">الاسم الكامل</Label>
                    <div className="relative">
                      <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="text"
                        placeholder="محمد أحمد"
                        className="pr-10"
                        required
                        value={registerForm.fullName}
                        onChange={e => setRegisterForm({ ...registerForm, fullName: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">رقم الهاتف</Label>
                    <div className="relative">
                      <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="tel"
                        placeholder="09xxxxxxxx"
                        className="pr-10"
                        dir="ltr"
                        required
                        maxLength={10}
                        value={registerForm.phone}
                        onChange={e => {
                          const digitsOnly = e.target.value.replace(/\D/g, "");
                          setRegisterForm({ ...registerForm, phone: digitsOnly });
                        }}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">يجب أن يبدأ الرقم بـ 09 ويتكون من 10 أرقام</p>
                  </div>

                  <div className="space-y-2">
                    <Label className="font-bold">كلمة المرور</Label>
                    <div className="relative">
                      <Lock className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="6 أحرف على الأقل"
                        className="pr-10 pl-10"
                        required
                        minLength={6}
                        value={registerForm.password}
                        onChange={e => setRegisterForm({ ...registerForm, password: e.target.value })}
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

                  <Button type="submit" className="w-full font-bold h-11 text-base mt-2" disabled={loading}>
                    {loading ? "جاري إنشاء الحساب..." : "إنشاء الحساب"}
                  </Button>

                  <p className="text-center text-sm text-muted-foreground">
                    لديك حساب بالفعل؟{" "}
                    <button type="button" onClick={() => setTab("login")} className="text-primary font-bold hover:underline">
                      سجّل دخولك
                    </button>
                  </p>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        <p className="text-center text-primary/40 mt-6 text-xl">❋ ❋ ❋</p>
      </div>
    </div>
  );
}
