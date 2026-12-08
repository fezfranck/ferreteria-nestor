"use client";
import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useConfig } from "../context/ConfigContext";
import { obtenerRedesActivas } from "../lib/redesSociales";
import { SocialIcon } from "./SocialIcons";

export default function SocialFloatingBar() {
  const pathname = usePathname();
  const { config } = useConfig();
  const [enFooter, setEnFooter] = useState(false);

  const esAdmin = pathname?.startsWith("/admin");
  const redesActivas = useMemo(
    () => obtenerRedesActivas(config.redes_sociales),
    [config.redes_sociales]
  );

  useEffect(() => {
    if (esAdmin || redesActivas.length === 0) return;

    const footerEl = document.getElementById("site-footer");
    if (!footerEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setEnFooter(Boolean(entry?.isIntersecting));
      },
      {
        root: null,
        threshold: 0.04,
      }
    );

    observer.observe(footerEl);
    return () => observer.disconnect();
  }, [esAdmin, pathname, redesActivas.length]);

  if (esAdmin || redesActivas.length === 0) return null;

  return (
    <aside
      aria-label="Redes sociales"
      className={`fixed left-1/2 -translate-x-1/2 bottom-3 sm:bottom-4 z-30 transition-all duration-300 ease-out ${
        enFooter
          ? "opacity-0 translate-y-4 pointer-events-none"
          : "opacity-100 translate-y-0 pointer-events-auto"
      }`}
    >
      <div
        className="flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-full shadow-lg border backdrop-blur-md"
        style={{
          background: "rgba(26, 26, 26, 0.9)",
          borderColor: "rgba(255, 255, 255, 0.14)",
          boxShadow: "0 8px 28px rgba(0, 0, 0, 0.22)",
        }}
      >
        <span className="hidden sm:inline text-[11px] font-semibold uppercase tracking-wider text-white/60 pl-1.5 pr-1 select-none">
          Seguinos
        </span>
        {redesActivas.map((r) => (
          <a
            key={r.id}
            href={r.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={r.red}
            title={r.red}
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-white/85 hover:text-white hover:bg-[#1B87C8] active:scale-95 hover:scale-110 transition-all duration-200"
            style={{ background: "rgba(255, 255, 255, 0.08)" }}
          >
            <SocialIcon id={r.id} className="w-4 h-4" />
          </a>
        ))}
      </div>
    </aside>
  );
}
