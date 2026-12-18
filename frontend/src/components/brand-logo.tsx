interface BrandLogoProps {
  /** يحدد العرض، مثل "w-28" */
  className?: string;
  /** للخلفيات الداكنة: يجعل الشعار أبيض */
  invert?: boolean;
}

export function BrandLogo({ className = "", invert = false }: BrandLogoProps) {
  return (
    <div
      className={`flex flex-col items-center ${className}`}
      style={{ containerType: "inline-size" }}
    >
      <img
        src="/images/logo-emblem.png"
        alt="بن الزين"
        className={`w-full h-auto ${invert ? "brightness-0 invert opacity-90" : ""}`}
      />
      <span
        dir="ltr"
        className={invert ? "text-primary-foreground" : "text-[#6a3e17]"}
        style={{
          fontFamily: "'Cinzel', 'Times New Roman', serif",
          fontWeight: 700,
          fontSize: "9cqw",
          letterSpacing: "0.08em",
          lineHeight: 1,
          marginTop: "6cqw",
          whiteSpace: "nowrap",
        }}
      >
        ALZAIN COFFEE
      </span>
    </div>
  );
}
