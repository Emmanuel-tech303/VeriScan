"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ScanBarcode,
  History,
  BookOpen,
  Loader2,
  Trash2,
  Flag,
  ChevronRight,
  Home,
  ArrowRight,
} from "lucide-react";
import { BarcodeScanner } from "@/components/BarcodeScanner";
import { PhotoCapture } from "@/components/PhotoCapture";
import { ReportView } from "@/components/ReportView";
import { VeriScanLogo } from "@/components/VeriScanLogo";
import { InstallAppButton } from "@/components/InstallAppButton";
import {
  PRODUCT_CATEGORIES,
  type AuthenticityReport,
  type BarcodeLookupResponse,
  type FlaggedBatch,
  type ProductCategory,
} from "@/lib/barcode";

type Tab = "scan" | "history" | "guide";

const HISTORY_KEY = "veriscan_history_v1";
const FLAGGED_KEY = "veriscan_flagged_v1";
const DEVICE_KEY = "veriscan_device_id_v1";

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const fresh =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    return "anonymous-device";
  }
}

export function ScannerApp() {
  const [tab, setTab] = useState<Tab>("scan");
  const [deviceId, setDeviceId] = useState<string>("");
  const batchInputId = useId();
  const notesInputId = useId();

  const [barcode, setBarcode] = useState("");
  const [lookup, setLookup] = useState<BarcodeLookupResponse | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);

  const [category, setCategory] = useState<ProductCategory>("skincare");
  const [batchCode, setBatchCode] = useState("");
  const [notes, setNotes] = useState("");
  const [frontImage, setFrontImage] = useState<string | null>(null);
  const [backImage, setBackImage] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeStepIndex, setAnalyzeStepIndex] = useState(0);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [report, setReport] = useState<AuthenticityReport | null>(null);

  const analyzeSteps =
    frontImage || backImage
      ? [
          "Reading packaging text & spelling...",
          "Checking ingredients online...",
          "Comparing brand & barcode details...",
          "Calculating authenticity score...",
        ]
      : ["Checking barcode & product catalog...", "Calculating authenticity score..."];

  useEffect(() => {
    if (!isAnalyzing) {
      setAnalyzeStepIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setAnalyzeStepIndex((prev) => (prev + 1) % analyzeSteps.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [isAnalyzing, analyzeSteps.length]);

  const [history, setHistory] = useState<AuthenticityReport[]>([]);
  const [flagged, setFlagged] = useState<FlaggedBatch[]>([]);

  useEffect(() => {
    const id = getOrCreateDeviceId();
    setDeviceId(id);

    // Load instant offline cache first
    try {
      const savedHistory = localStorage.getItem(HISTORY_KEY);
      if (savedHistory) setHistory(JSON.parse(savedHistory));
      const savedFlagged = localStorage.getItem(FLAGGED_KEY);
      if (savedFlagged) setFlagged(JSON.parse(savedFlagged));
    } catch {
      // ignore storage parse error
    }

    // Sync from SQLite backed by this phone's persistent deviceId
    Promise.all([
      fetch(`/api/history?deviceId=${encodeURIComponent(id)}`).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch(`/api/flags?deviceId=${encodeURIComponent(id)}`).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([histData, flagData]) => {
        if (histData?.history && Array.isArray(histData.history)) {
          setHistory(histData.history);
          try {
            localStorage.setItem(
              HISTORY_KEY,
              JSON.stringify(histData.history.slice(0, 30))
            );
          } catch {
            // ignore quota
          }
        }
        if (flagData?.flags && Array.isArray(flagData.flags)) {
          setFlagged(flagData.flags);
          try {
            localStorage.setItem(FLAGGED_KEY, JSON.stringify(flagData.flags));
          } catch {
            // ignore quota
          }
        }
      })
      .catch(() => {
        // offline: keep cached history
      });
  }, []);

  const saveHistory = (items: AuthenticityReport[]) => {
    setHistory(items);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 30)));
    } catch {
      // ignore quota error
    }
  };

  const saveFlagged = (items: FlaggedBatch[]) => {
    setFlagged(items);
    try {
      localStorage.setItem(FLAGGED_KEY, JSON.stringify(items));
    } catch {
      // ignore quota error
    }
  };

  const handleLookup = async (code: string) => {
    const cleaned = code.trim();
    if (!cleaned) return;
    setIsLookingUp(true);
    setAnalysisError(null);
    try {
      const res = await fetch(
        `/api/lookup?code=${encodeURIComponent(cleaned)}`
      );
      if (res.ok) {
        const data: BarcodeLookupResponse = await res.json();
        setLookup(data);
        if (data.product.source === "Open Beauty Facts") {
          setCategory("skincare");
        } else if (data.product.source === "Open Food Facts") {
          setCategory("food_supplements");
        }
      }
    } catch {
      // ignore network error
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleAnalyze = async () => {
    if (!barcode.trim() && !frontImage && !backImage) {
      setAnalysisError("Scan a barcode or take a photo first.");
      return;
    }

    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceId: deviceId || undefined,
          barcode: barcode.trim() || undefined,
          lookup,
          category,
          batchCode: batchCode.trim() || undefined,
          frontImage,
          backImage,
          notes: notes.trim() || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error("Check failed");
      }

      const data: AuthenticityReport = await res.json();
      setReport(data);
      saveHistory([data, ...history.filter((h) => h.id !== data.id)]);
    } catch {
      setAnalysisError("Something went wrong. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddPhotosToCurrent = () => {
    setReport(null);
    setAnalysisError(null);
  };

  const handleReset = () => {
    setBarcode("");
    setLookup(null);
    setBatchCode("");
    setNotes("");
    setFrontImage(null);
    setBackImage(null);
    setReport(null);
    setAnalysisError(null);
  };

  const handleClearHistory = () => {
    saveHistory([]);
    if (deviceId) {
      void fetch(`/api/history?deviceId=${encodeURIComponent(deviceId)}`, {
        method: "DELETE",
      }).catch(() => {});
    }
  };

  const handleReportFake = (reason: string) => {
    const targetCode = report?.barcode || barcode.trim();
    if (!targetCode) return;
    const next: FlaggedBatch[] = [
      {
        code: targetCode,
        reason,
        reportedAt: new Date().toISOString(),
      },
      ...flagged.filter((f) => f.code !== targetCode),
    ];
    saveFlagged(next);
    if (deviceId) {
      void fetch("/api/flags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, code: targetCode, reason }),
      }).catch(() => {});
    }
  };

  const handleRemoveFlag = (code: string) => {
    saveFlagged(flagged.filter((x) => x.code !== code));
    if (deviceId) {
      void fetch(
        `/api/flags?deviceId=${encodeURIComponent(deviceId)}&code=${encodeURIComponent(code)}`,
        { method: "DELETE" }
      ).catch(() => {});
    }
  };

  const activeFlag = barcode.trim()
    ? flagged.find((f) => f.code === barcode.trim())
    : null;

  const isReportFlagged = Boolean(
    report?.barcode && flagged.some((f) => f.code === report.barcode)
  );

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-dvh text-[#141413]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-xl bg-[#141413] px-4 py-2 text-xs font-bold text-white"
      >
        Skip to main content
      </a>

      {/* Liquid Glass Top Bar */}
      <header className="safe-top sticky top-0 z-30 border-b border-white/70 bg-white/55 backdrop-blur-2xl shadow-[0_4px_20px_rgba(20,20,19,0.04)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 pb-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <Link
              href="/"
              aria-label="Back to home"
              className="transition hover:opacity-90"
            >
              <VeriScanLogo size="md" />
            </Link>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-[#141413] leading-none">
                VeriScan
              </h1>
              <p className="text-[11px] font-medium text-[#5f5d56] mt-0.5">
                Authenticity Scanner
              </p>
            </div>
          </div>

          {/* Desktop Liquid Glass Tab Switcher */}
          <div className="liquid-glass-dock hidden items-center gap-1 rounded-full p-1 md:flex">
            {(
              [
                { id: "scan", label: "Scanner", icon: ScanBarcode },
                {
                  id: "history",
                  label: `History${history.length > 0 ? ` (${history.length})` : ""}`,
                  icon: History,
                },
                { id: "guide", label: "Tips", icon: BookOpen },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-[#141413] text-white shadow-sm"
                      : "text-[#5f5d56] hover:text-[#141413]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <InstallAppButton compactOnMobile />
            <Link
              href="/"
              className="bento-pill inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-[#141413] transition hover:bg-white sm:px-3.5"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Home</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Wide Bento Workspace */}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 pt-6 pb-28 sm:px-6 md:pb-12 lg:px-8"
      >
        <AnimatePresence mode="wait">
          {tab === "scan" && (
            <motion.div
              key={report ? "report" : "scanner"}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
            >
              {report ? (
                <ReportView
                  report={report}
                  isFlagged={isReportFlagged}
                  onReportFake={handleReportFake}
                  onAddPhotos={handleAddPhotosToCurrent}
                  onReset={handleReset}
                />
              ) : (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* LEFT BENTO: Barcode Scanner */}
                  <motion.section
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.04, duration: 0.35 }}
                    className="bento-tile rounded-[2rem] p-5 sm:p-6 lg:col-span-5 space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-[#e5e3da] pb-3">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#ff4d00]">
                        1. Scan Barcode
                      </span>
                      {barcode && (
                        <button
                          type="button"
                          onClick={() => {
                            setBarcode("");
                            setLookup(null);
                          }}
                          className="text-xs font-semibold text-[#5f5d56] hover:text-[#141413]"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <BarcodeScanner
                      barcode={barcode}
                      onBarcodeChange={setBarcode}
                      lookup={lookup}
                      isLookingUp={isLookingUp}
                      onLookup={handleLookup}
                      flaggedReason={activeFlag?.reason ?? null}
                    />
                  </motion.section>

                  {/* RIGHT BENTO: Photos & Details */}
                  <motion.section
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1, duration: 0.35 }}
                    className="flex flex-col gap-5 lg:col-span-7"
                  >
                    <div className="bento-tile rounded-[2rem] p-5 sm:p-6 space-y-5">
                      <div className="border-b border-[#e5e3da] pb-3">
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#ff4d00]">
                          2. Add Photos & Info (Optional)
                        </span>
                      </div>

                      <PhotoCapture
                        frontImage={frontImage}
                        backImage={backImage}
                        onFrontChange={setFrontImage}
                        onBackChange={setBackImage}
                      />

                      <div className="space-y-2">
                        <label className="text-xs font-bold text-[#5f5d56]">
                          Category
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {PRODUCT_CATEGORIES.map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setCategory(cat.id)}
                              className={`rounded-full px-3.5 py-2 text-xs font-bold transition ${
                                category === cat.id
                                  ? "bg-[#141413] text-white shadow-sm"
                                  : "liquid-glass-pill text-[#141413]"
                              }`}
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={batchInputId}
                            className="text-xs font-bold text-[#141413] block mb-1.5"
                          >
                            Batch Code or NAFDAC No.
                          </label>
                          <input
                            id={batchInputId}
                            type="text"
                            autoComplete="off"
                            value={batchCode}
                            onChange={(e) => setBatchCode(e.target.value)}
                            placeholder="e.g. 40X901 or A4-1234"
                            className="w-full rounded-2xl border border-[#dfddd4] bg-[#f4f3ee] px-3.5 py-3 text-sm text-[#141413] placeholder:text-[#8c8a82] focus:border-[#141413] focus:bg-white focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={notesInputId}
                            className="text-xs font-bold text-[#141413] block mb-1.5"
                          >
                            Anything look off?
                          </label>
                          <input
                            id={notesInputId}
                            type="text"
                            autoComplete="off"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="e.g., Weird smell, broken seal"
                            className="w-full rounded-2xl border border-[#dfddd4] bg-[#f4f3ee] px-3.5 py-3 text-sm text-[#141413] placeholder:text-[#8c8a82] focus:border-[#141413] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    {analysisError && (
                      <p
                        role="alert"
                        className="rounded-2xl border border-[#fca5a5] bg-[#fee2e2] px-4 py-3 text-xs font-semibold text-[#991b1b]"
                      >
                        {analysisError}
                      </p>
                    )}

                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      type="button"
                      onClick={() => void handleAnalyze()}
                      disabled={
                        isAnalyzing ||
                        (!barcode.trim() && !frontImage && !backImage)
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ff4d00] py-4 text-sm font-extrabold text-white transition hover:bg-[#e04300] disabled:opacity-40"
                    >
                      {isAnalyzing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          {analyzeSteps[analyzeStepIndex] ?? "Checking Product..."}
                        </>
                      ) : (
                        <>
                          Check Authenticity
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </motion.button>
                  </motion.section>
                </div>
              )}
            </motion.div>
          )}

          {tab === "history" && (
            <motion.div
              key="history"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="grid grid-cols-1 gap-5 lg:grid-cols-12"
            >
              <section className="bento-tile rounded-[2rem] p-6 lg:col-span-8 space-y-4">
                <div className="flex items-center justify-between border-b border-[#e5e3da] pb-3">
                  <h2 className="text-base font-extrabold text-[#141413]">
                    Past Scans ({history.length})
                  </h2>
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearHistory}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#5f5d56] hover:text-[#dc2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Clear
                    </button>
                  )}
                </div>

                {history.length === 0 ? (
                  <div className="rounded-2xl border border-[#e5e3da] bg-[#f4f3ee] p-8 text-center">
                    <p className="text-sm font-bold text-[#141413]">
                      No scans yet
                    </p>
                    <p className="mt-1 text-xs text-[#5f5d56]">
                      Products you check will show up here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {history.map((item) => {
                      const pill =
                        item.riskLevel === "low"
                          ? "bg-[#dcfce7] text-[#15803d]"
                          : item.riskLevel === "medium"
                            ? "bg-[#fef3c7] text-[#b45309]"
                            : "bg-[#fee2e2] text-[#dc2626]";

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setReport(item);
                            setTab("scan");
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#e5e3da] bg-[#f4f3ee]/80 p-4 text-left transition hover:border-[#141413] hover:bg-white active:scale-[0.99]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${pill}`}
                              >
                                {item.score}/100
                              </span>
                              <span className="text-[11px] text-[#5f5d56]">
                                {new Date(item.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="mt-1.5 text-sm font-bold text-[#141413] truncate">
                              {item.productName ||
                                item.barcode ||
                                item.verdictTitle}
                            </p>
                            <p className="text-xs text-[#5f5d56] truncate">
                              {item.verdictTitle}
                            </p>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-[#5f5d56]" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="bento-dark rounded-[2rem] p-6 lg:col-span-4 space-y-4">
                <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                  <Flag className="h-4 w-4 text-[#ff4d00]" />
                  Fake Watchlist ({flagged.length})
                </h2>
                {flagged.length === 0 ? (
                  <p className="text-xs text-[#b4b2a9] leading-relaxed">
                    Items you mark as fake show up here and warn you if you scan
                    them again.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {flagged.map((f) => (
                      <div
                        key={f.code}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 p-3.5"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-mono font-bold text-white">
                            {f.code}
                          </p>
                          <p className="text-xs text-[#b4b2a9] truncate">
                            {f.reason}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveFlag(f.code)}
                          className="rounded-lg p-1.5 text-[#f87171] hover:bg-white/10"
                          aria-label="Remove item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {tab === "guide" && (
            <motion.div
              key="guide"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ type: "spring", stiffness: 260, damping: 26 }}
              className="grid grid-cols-1 gap-5 md:grid-cols-12"
            >
              <div className="bento-tile rounded-[2rem] p-6 md:col-span-7 space-y-3">
                <h2 className="text-lg font-extrabold text-[#141413]">
                  Quick Ways to Spot a Fake
                </h2>
                <ul className="space-y-3 text-sm text-[#3f3e39] leading-relaxed">
                  <li>
                    <strong className="text-[#141413]">
                      1. Look beyond the barcode:
                    </strong>{" "}
                    Fakes sometimes copy real barcode numbers. Always check the
                    packaging print and seal too.
                  </li>
                  <li>
                    <strong className="text-[#141413]">
                      2. Check the small text:
                    </strong>{" "}
                    Blurry letters, uneven spacing, or misspelled ingredients
                    are the most common signs of a counterfeit.
                  </li>
                  <li>
                    <strong className="text-[#141413]">
                      3. Match the box & bottle codes:
                    </strong>{" "}
                    The batch number printed on the outer box should match the
                    number stamped on the item inside.
                  </li>
                  <li>
                    <strong className="text-[#141413]">
                      4. Trust your instincts on price:
                    </strong>{" "}
                    If a luxury skincare or tech product is half the normal
                    price from an unknown seller, be extra careful.
                  </li>
                </ul>
              </div>

              <div className="bento-dark rounded-[2rem] p-6 md:col-span-5 space-y-3">
                <h2 className="text-lg font-extrabold text-white">
                  Save VeriScan to Your Phone
                </h2>
                <p className="text-sm text-[#b4b2a9] leading-relaxed">
                  Use VeriScan like a regular app straight from your home
                  screen:
                </p>
                <ul className="space-y-2 text-xs text-[#d6d4cb]">
                  <li>
                    <strong className="text-white">Android (Chrome):</strong>{" "}
                    Tap the Install banner or menu (⋮) → <em>Install app</em>.
                  </li>
                  <li>
                    <strong className="text-white">iPhone (Safari):</strong> Tap
                    the Share icon → <em>Add to Home Screen</em>.
                  </li>
                </ul>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <footer className="mt-12 border-t border-black/[0.07] pt-5 text-center text-xs text-[#5f5d56]">
          © 2026 A.Emmanuel. All rights reserved.
        </footer>
      </main>

      {/* Mobile Liquid Glass Floating Bottom Dock */}
      <nav
        aria-label="Scanner sections"
        className="safe-bottom fixed bottom-3 left-1/2 z-40 w-[calc(100%-1.5rem)] max-w-md -translate-x-1/2 md:hidden"
      >
        <div className="liquid-glass-dock grid grid-cols-3 gap-1.5 rounded-full p-1.5">
          <button
            type="button"
            onClick={() => setTab("scan")}
            className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-bold transition ${
              tab === "scan"
                ? "bg-[#141413] text-white"
                : "text-[#5f5d56] hover:text-[#141413]"
            }`}
          >
            <ScanBarcode className="h-5 w-5" />
            Scan
          </button>

          <button
            type="button"
            onClick={() => setTab("history")}
            className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-bold transition ${
              tab === "history"
                ? "bg-[#141413] text-white"
                : "text-[#5f5d56] hover:text-[#141413]"
            }`}
          >
            <History className="h-5 w-5" />
            History{history.length > 0 ? ` (${history.length})` : ""}
          </button>

          <button
            type="button"
            onClick={() => setTab("guide")}
            className={`flex flex-col items-center gap-1 rounded-2xl py-2 text-[11px] font-bold transition ${
              tab === "guide"
                ? "bg-[#141413] text-white"
                : "text-[#5f5d56] hover:text-[#141413]"
            }`}
          >
            <BookOpen className="h-5 w-5" />
            Tips
          </button>
        </div>
      </nav>
    </div>
    </MotionConfig>
  );
}
