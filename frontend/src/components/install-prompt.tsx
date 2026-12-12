import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
}

export function InstallPrompt() {
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      console.log("[Install] 📦 beforeinstallprompt أُطلق — التثبيت الأصيل متاح");

      const installEvent = event as BeforeInstallPromptEvent;

      setInstallEvent(installEvent);
      setVisible(true);
    };

    const handleAppInstalled = () => {
      console.log("[Install] ✅ appinstalled — تم تثبيت التطبيق بنجاح");
      setInstallEvent(null);
      setVisible(false);
    };

    window.addEventListener(
      "beforeinstallprompt",
      handleBeforeInstallPrompt
    );
    window.addEventListener("appinstalled", handleAppInstalled);

    // تشخيص: إن لم يُطلق الحدث خلال 6 ثوان فالمعايير غير مستوفاة (شاهد الكونسول)
    const diagTimer = setTimeout(() => {
      if (!installEvent) {
        console.warn(
          "[Install] ⚠️ beforeinstallprompt لم يُطلق خلال 6 ثوان — تحقق من: " +
          "1) نشاط Service Worker على /sw.js  2) صلاحية /manifest.json  " +
          "3) عدم وجود حماية Vercel SSO على الرابط",
        );
      }
    }, 6000);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
      clearTimeout(diagTimer);
    };
  }, []);

  const handleInstall = async () => {
    if (!installEvent) return;

    await installEvent.prompt();

    const { outcome } = await installEvent.userChoice;
    console.log("[Install] 👤 قرار المستخدم:", outcome);

    if (outcome === "accepted") {
      setInstallEvent(null);
      setVisible(false);
    }
  };

  const handleClose = () => {
    setVisible(false);
  };

  if (!visible || !installEvent) {
    return null;
  }

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 right-4 z-[60] mx-auto max-w-md">
      <div className="rounded-2xl border bg-background p-4 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
            <Download className="h-5 w-5 text-primary" />
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">
              ثبّت متجر الزين
            </h3>

            <p className="mt-1 text-sm text-muted-foreground">
              أضف المتجر إلى جهازك للوصول إليه بسرعة مثل التطبيق.
            </p>

            <div className="mt-3 flex flex-col sm:flex-row gap-2">
              <Button
                type="button"
                size="sm"
                className="w-full sm:w-auto"
                onClick={handleInstall}
              >
                تثبيت التطبيق
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                className="w-full sm:w-auto"
                onClick={handleClose}
              >
                لاحقًا
              </Button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export default InstallPrompt;
