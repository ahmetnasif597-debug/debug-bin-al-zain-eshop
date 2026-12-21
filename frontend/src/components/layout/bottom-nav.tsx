import { Link, useLocation } from "wouter";
import { Home, Search, ReceiptText, User } from "lucide-react";
import { useGetAuthMe } from "@/lib/api-client";

export function BottomNav() {
  const [location] = useLocation();
  const { data: customer } = useGetAuthMe();

  const tabs = [
    { label: "الرئيسية", href: "/", match: (path: string) => path === "/", icon: Home },
    { label: "منتجاتنا", href: "/products", match: (path: string) => path.startsWith("/products"), icon: Search },
    { label: "طلباتي", href: customer ? "/orders" : "/login", match: (path: string) => path === (customer ? "/orders" : "/login"), icon: ReceiptText },
    { label: "حسابك", href: customer ? "/profile" : "/login", match: (path: string) => path === (customer ? "/profile" : "/login"), icon: User },
  ];

  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 safe-area-bottom border-t border-primary/20"
      style={{ backgroundColor: "#e8d5b0" }}
    >
      <div className="flex items-stretch h-16">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = tab.match(location);
          return (
            <Link
              key={tab.label}
              href={tab.href}
              className="flex flex-1 flex-col items-center justify-center gap-1 transition-all active:scale-95"
            >
              <Icon
                className="w-6 h-6 transition-colors"
                strokeWidth={isActive ? 2.5 : 2}
                style={{ color: isActive ? "#3b1f0e" : "#7a5a3a" }}
              />
              <span
                className={`text-[11px] leading-none transition-colors ${
                  isActive ? "font-extrabold" : "font-bold"
                }`}
                style={{ color: isActive ? "#3b1f0e" : "#7a5a3a" }}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
