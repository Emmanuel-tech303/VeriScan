"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface InstallAppButtonProps {
  className?: string;
  compactOnMobile?: boolean;
}

export function InstallAppButton({
  className = "",
  compactOnMobile = false,
}: InstallAppButtonProps) {
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    const checkStandalone = () => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        Boolean((window.navigator as any).standalone);
      setIsStandalone(standalone);
    };

    checkStandalone();

    const handleInstalled = () => setIsStandalone(true);
    window.addEventListener("appinstalled", handleInstalled);
    return () => window.removeEventListener("appinstalled", handleInstalled);
  }, []);

  if (isStandalone) return null;

  const handleClick = () => {
    window.dispatchEvent(new CustomEvent("veriscan:open-install"));
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`liquid-glass-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-[#141413] transition hover:bg-white active:scale-95 sm:px-3.5 ${className}`}
      aria-label="Install VeriScan App"
    >
      <Download className="h-3.5 w-3.5 text-[#ff4d00] shrink-0" aria-hidden="true" />
      <span className={compactOnMobile ? "hidden sm:inline" : ""}>
        Install App
      </span>
      {compactOnMobile && <span className="sm:hidden">Install</span>}
    </button>
  );
}
