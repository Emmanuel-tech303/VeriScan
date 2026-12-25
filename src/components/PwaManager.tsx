"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Download, Share, X, Smartphone, Monitor } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type PlatformType = "ios" | "android" | "desktop";

export function PwaManager() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [platform, setPlatform] = useState<PlatformType>("desktop");
  const [isStandalone, setIsStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const dialogTitleId = useId();

  useEffect(() => {
    deferredPromptRef.current = deferredPrompt;
  }, [deferredPrompt]);

  const triggerInstall = useCallback(async () => {
    const promptEvent = deferredPromptRef.current;
    if (promptEvent) {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        deferredPromptRef.current = null;
      }
      return;
    }
    dialogRef.current?.showModal();
  }, []);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch((err) => console.warn("SW registration skipped:", err));
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      Boolean((window.navigator as any).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent;
    const iosDevice =
      /iPad|iPhone|iPod/.test(ua) &&
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      !(window as any).MSStream;
    const androidDevice = /Android/i.test(ua);
    setPlatform(iosDevice ? "ios" : androidDevice ? "android" : "desktop");

    const wasDismissed = sessionStorage.getItem("veriscan_install_dismissed");
    if (wasDismissed === "1") setDismissed(true);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const evt = e as BeforeInstallPromptEvent;
      deferredPromptRef.current = evt;
      setDeferredPrompt(evt);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      deferredPromptRef.current = null;
      setIsStandalone(true);
      dialogRef.current?.close();
    };

    const handleOpenInstall = () => {
      void triggerInstall();
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    window.addEventListener("veriscan:open-install", handleOpenInstall);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      window.removeEventListener("veriscan:open-install", handleOpenInstall);
    };
  }, [triggerInstall]);

  // Light-dismiss fallback for browsers without native <dialog closedby="any"> (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) {
        dialog.close();
      }
    };

    dialog.addEventListener("click", handleBackdropClick);
    return () => dialog.removeEventListener("click", handleBackdropClick);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    sessionStorage.setItem("veriscan_install_dismissed", "1");
  };

  if (isStandalone) return null;

  const showTopBanner = !dismissed && (Boolean(deferredPrompt) || platform === "ios");

  return (
    <>
      {showTopBanner && (
        <aside
          aria-label="Install app"
          className="liquid-glass-dock fixed top-3 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 rounded-2xl px-3.5 py-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#141413] text-white">
                {platform === "desktop" ? (
                  <Monitor className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Smartphone className="h-4 w-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#141413] truncate">
                  Install VeriScan App
                </p>
                <p className="text-[11px] text-[#5f5d56] truncate">
                  {platform === "ios"
                    ? "Add to Home Screen for full-screen scanning"
                    : "Works offline & launches like a native app"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => void triggerInstall()}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#ff4d00] px-3 py-1.5 text-xs font-bold text-white transition active:scale-95 hover:bg-[#e04300]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Install
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss install banner"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#5f5d56] hover:bg-black/5 hover:text-[#141413]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Always-available native top-layer <dialog> for global Install App buttons */}
      <dialog
        ref={dialogRef}
        aria-labelledby={dialogTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
        className="liquid-dialog liquid-glass m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl p-6 text-[#141413]"
      >
        <form method="dialog" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id={dialogTitleId}
              className="text-base font-extrabold text-[#141413]"
            >
              {platform === "ios"
                ? "Install on iPhone or iPad"
                : platform === "android"
                  ? "Install on Android"
                  : "Install VeriScan on Desktop"}
            </h2>
            <button
              type="submit"
              aria-label="Close install instructions"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#5f5d56] hover:bg-black/5"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {platform === "ios" && (
            <ol className="space-y-3 text-sm text-[#3f3e39]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  1
                </span>
                <span>
                  Tap the{" "}
                  <Share
                    className="inline h-4 w-4 text-[#141413] mx-0.5"
                    aria-hidden="true"
                  />{" "}
                  <strong className="text-[#141413]">Share</strong> button in
                  Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  2
                </span>
                <span>
                  Scroll down and tap{" "}
                  <strong className="text-[#141413]">Add to Home Screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  3
                </span>
                <span>
                  Tap <strong className="text-[#141413]">Add</strong> so
                  VeriScan launches full-screen from your home screen.
                </span>
              </li>
            </ol>
          )}

          {platform === "android" && (
            <ol className="space-y-3 text-sm text-[#3f3e39]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  1
                </span>
                <span>
                  Tap the <strong className="text-[#141413]">menu (⋮)</strong>{" "}
                  button at the top right of Chrome.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  2
                </span>
                <span>
                  Tap <strong className="text-[#141413]">Install app</strong> or{" "}
                  <strong className="text-[#141413]">Add to Home screen</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  3
                </span>
                <span>
                  Confirm <strong className="text-[#141413]">Install</strong> to
                  open VeriScan directly from your app drawer.
                </span>
              </li>
            </ol>
          )}

          {platform === "desktop" && (
            <ol className="space-y-3 text-sm text-[#3f3e39]">
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  1
                </span>
                <span>
                  Look for the{" "}
                  <strong className="text-[#141413]">Install</strong> icon on
                  the right side of your browser&apos;s address bar (Chrome or
                  Edge).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  2
                </span>
                <span>
                  Or open your browser menu and choose{" "}
                  <strong className="text-[#141413]">
                    Save and share → Install VeriScan
                  </strong>{" "}
                  (on Safari Mac: <strong className="text-[#141413]">File → Add to Dock</strong>).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ff4d00] text-xs font-bold text-white">
                  3
                </span>
                <span>
                  VeriScan will open in its own clean app window with one click.
                </span>
              </li>
            </ol>
          )}

          <button
            type="submit"
            className="w-full rounded-2xl bg-[#141413] py-3 text-sm font-bold text-white transition hover:bg-[#2a2a28]"
          >
            Got it
          </button>
        </form>
      </dialog>
    </>
  );
}
