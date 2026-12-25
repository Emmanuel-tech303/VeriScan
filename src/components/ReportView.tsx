"use client";

import { useEffect, useId, useState } from "react";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  ShieldAlert,
  ShieldQuestion,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Info,
  Flag,
  RotateCcw,
  ExternalLink,
  Copy,
  Check,
  Store,
  Share2,
  Camera,
} from "lucide-react";
import type { AuthenticityReport } from "@/lib/barcode";
import { ProductImage } from "@/components/ProductImage";

interface ReportViewProps {
  report: AuthenticityReport;
  isFlagged: boolean;
  onReportFake: (reason: string) => void;
  onAddPhotos?: () => void;
  onReset: () => void;
}

function parseIngredientsList(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .replace(/\r?\n/g, ", ")
    .split(/[,;•]/)
    .map((item) => item.replace(/^[\s\-*]+|[\s.]+$/g, "").trim())
    .filter((item) => item.length > 1 && item.length < 90);
}

export function ReportView({
  report,
  isFlagged,
  onReportFake,
  onAddPhotos,
  onReset,
}: ReportViewProps) {
  const [showFlagForm, setShowFlagForm] = useState(false);
  const [flagNote, setFlagNote] = useState("");
  const [flagLocation, setFlagLocation] = useState("");
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const flagInputId = useId();
  const flagLocationId = useId();

  // Always scroll smoothly to the top of the result card (not down at ingredients)
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [report.id]);

  const referencePills = parseIngredientsList(
    report.ingredientComparison?.referenceIngredients
  );
  const detectedPills = parseIngredientsList(
    report.ingredientComparison?.detectedIngredients
  );

  const riskConfig = {
    low: {
      icon: ShieldCheck,
      pillBg: "bg-[#dcfce7] text-[#15803d] border-[#bbf7d0]",
      ringStroke: "#15803d",
      ringTrack: "#dcfce7",
      scoreText: "text-[#15803d]",
      label: "Looks Good",
    },
    medium: {
      icon: ShieldQuestion,
      pillBg: "bg-[#fef3c7] text-[#b45309] border-[#fde68a]",
      ringStroke: "#d97706",
      ringTrack: "#fef3c7",
      scoreText: "text-[#b45309]",
      label: "Check Closely",
    },
    high: {
      icon: ShieldAlert,
      pillBg: "bg-[#fee2e2] text-[#dc2626] border-[#fecaca]",
      ringStroke: "#dc2626",
      ringTrack: "#fee2e2",
      scoreText: "text-[#dc2626]",
      label: "High Risk",
    },
  }[report.riskLevel];

  const RiskIcon = riskConfig.icon;
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (report.score / 100) * circumference;

  const statusIcon = (status: "pass" | "warn" | "fail" | "info") => {
    switch (status) {
      case "pass":
        return <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803d]" />;
      case "warn":
        return <AlertTriangle className="h-4 w-4 shrink-0 text-[#d97706]" />;
      case "fail":
        return <XCircle className="h-4 w-4 shrink-0 text-[#dc2626]" />;
      default:
        return <Info className="h-4 w-4 shrink-0 text-[#2563eb]" />;
    }
  };

  const buildShareText = () =>
    [
      `VeriScan Check: ${report.verdictTitle} (${report.score}/100)`,
      report.productName ? `Product: ${report.productName}` : null,
      report.barcode ? `Barcode: ${report.barcode}` : null,
      report.batchCode ? `Batch: ${report.batchCode}` : null,
      report.summary,
      typeof window !== "undefined" ? `Check yours free: ${window.location.origin}/scan` : null,
    ]
      .filter(Boolean)
      .join("\n");

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildShareText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard error
    }
  };

  const handleShareResult = async () => {
    const text = buildShareText();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `VeriScan: ${report.verdictTitle}`,
          text,
        });
        setShared(true);
        setTimeout(() => setShared(false), 2000);
        return;
      } catch {
        // user cancelled share sheet
        return;
      }
    }
    await handleCopySummary();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 240, damping: 24 }}
      className="grid grid-cols-1 gap-5 lg:grid-cols-12"
    >
      {/* BRIGHT, CALM LIQUID GLASS RESULT HERO CARD */}
      <div className="liquid-glass rounded-[2.25rem] p-6 sm:p-8 lg:col-span-7 flex flex-col justify-between">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start flex-1 min-w-0">
            {(report.productImageUrl || report.productName) && (
              <ProductImage
                src={report.productImageUrl}
                alt={report.productName ?? "Product"}
                brand={report.brand}
                size="lg"
                className="shadow-sm"
              />
            )}

            <div className="space-y-3 flex-1 min-w-0">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${riskConfig.pillBg}`}
              >
                <RiskIcon className="h-3.5 w-3.5" />
                {riskConfig.label}
              </span>

              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[#141413] sm:text-3xl leading-tight">
                  {report.verdictTitle}
                </h2>
                {(report.productName || report.brand) && (
                  <p className="mt-1 text-sm font-medium text-[#5f5d56]">
                    {[report.productName, report.brand, report.quantity]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                )}
              </div>

              <p className="text-sm text-[#3f3e39] leading-relaxed max-w-xl">
                {report.summary}
              </p>
            </div>
          </div>

          {/* Crisp Animated Circular Score Ring */}
          <div className="flex flex-col items-center justify-center shrink-0 self-start sm:self-center">
            <div className="relative flex h-28 w-28 items-center justify-center">
              <svg
                role="img"
                aria-label={`Authenticity confidence score ${report.score} out of 100`}
                className="h-28 w-28 -rotate-90"
                viewBox="0 0 100 100"
              >
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={riskConfig.ringTrack}
                  strokeWidth="8"
                />
                <motion.circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={riskConfig.ringStroke}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={{ duration: 0.9, ease: "easeOut" }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  className={`font-mono text-2xl font-extrabold leading-none ${riskConfig.scoreText}`}
                >
                  {report.score}
                </span>
                <span className="mt-0.5 text-[10px] font-semibold text-[#5f5d56]">
                  of 100
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Strip */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-[#eceae2] pt-4 text-xs">
          <div className="flex flex-wrap gap-2 font-mono text-[11px] text-[#5f5d56]">
            {report.barcode && (
              <span className="rounded-lg border border-[#e5e3da] bg-[#f4f3ee] px-2.5 py-1">
                {report.barcode}
              </span>
            )}
            {report.batchCode && (
              <span className="rounded-lg border border-[#e5e3da] bg-[#f4f3ee] px-2.5 py-1">
                Batch {report.batchCode}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <span className="visually-hidden" aria-live="polite">
              {copied ? "Result copied to clipboard" : shared ? "Result shared" : ""}
            </span>
            <button
              type="button"
              onClick={() => void handleShareResult()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#2a2a28]"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              {shared ? "Shared" : "Share"}
            </button>
            <button
              type="button"
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#dfddd4] bg-[#f4f3ee] px-3 py-1.5 text-xs font-bold text-[#141413] transition hover:border-[#141413] hover:bg-white"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#15803d]" aria-hidden="true" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Helpful Links & Actions */}
      <div className="liquid-glass rounded-[2.25rem] p-6 lg:col-span-5 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          {report.verificationLinks && report.verificationLinks.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5f5d56]">
                Double-Check Online
              </h3>
              <div className="flex flex-col gap-2">
                {report.verificationLinks.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="liquid-glass-pill flex items-center justify-between rounded-2xl px-4 py-2.5 text-xs font-bold text-[#141413]"
                  >
                    <span>{link.label}</span>
                    <ExternalLink className="h-3.5 w-3.5 text-[#ff4d00]" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {report.redFlags.length > 0 && (
            <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#b91c1c] flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" />
                Things to Watch Out For
              </h3>
              <ul className="space-y-1.5 text-xs text-[#7f1d1d] leading-relaxed">
                {report.redFlags.map((flag, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#dc2626]" />
                    <span>{flag}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          {report.barcode && !isFlagged && !showFlagForm && (
            <button
              type="button"
              onClick={() => setShowFlagForm(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#fecaca] bg-[#fef2f2] py-3 text-xs font-bold text-[#b91c1c] transition hover:bg-[#fee2e2]"
            >
              <Flag className="h-4 w-4" />
              Mark as Fake / Suspicious
            </button>
          )}

          {isFlagged && (
            <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2] px-4 py-2.5 text-center text-xs font-bold text-[#b91c1c]">
              Saved to your fake watchlist.
            </div>
          )}

          {showFlagForm && (
            <div className="rounded-2xl border border-[#dfddd4] bg-[#f4f3ee] p-3.5 space-y-2.5">
              <label
                htmlFor={flagInputId}
                className="block text-xs font-bold text-[#141413]"
              >
                What looked off about this product?
              </label>
              <input
                id={flagInputId}
                type="text"
                value={flagNote}
                onChange={(e) => setFlagNote(e.target.value)}
                placeholder="e.g., Blurry logo, wrong smell, broken seal"
                className="w-full rounded-xl border border-[#dfddd4] bg-white px-3 py-2 text-xs text-[#141413] placeholder:text-[#8c8a82] focus:border-[#141413] focus:outline-none"
              />
              <label
                htmlFor={flagLocationId}
                className="block text-xs font-bold text-[#141413] pt-0.5"
              >
                Where did you see it? (optional)
              </label>
              <input
                id={flagLocationId}
                type="text"
                value={flagLocation}
                onChange={(e) => setFlagLocation(e.target.value)}
                placeholder="e.g., Market name, store, or Instagram vendor"
                className="w-full rounded-xl border border-[#dfddd4] bg-white px-3 py-2 text-xs text-[#141413] placeholder:text-[#8c8a82] focus:border-[#141413] focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const baseReason = flagNote.trim() || "Marked as suspicious";
                    const fullReason = flagLocation.trim()
                      ? `${baseReason} (Seen at: ${flagLocation.trim()})`
                      : baseReason;
                    onReportFake(fullReason);
                    setFlagNote("");
                    setFlagLocation("");
                    setShowFlagForm(false);
                  }}
                  className="flex-1 rounded-xl bg-[#dc2626] py-2 text-xs font-bold text-white"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setShowFlagForm(false)}
                  className="rounded-xl border border-[#dfddd4] bg-white px-4 py-2 text-xs font-semibold text-[#141413]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <motion.button
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={onReset}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#ff4d00] py-3.5 text-sm font-extrabold text-white transition hover:bg-[#e04300]"
          >
            <RotateCcw className="h-4 w-4" />
            Check Another Product
          </motion.button>
        </div>
      </div>

      {/* BARCODE-ONLY PHOTO NUDGE */}
      {report.engine === "heuristic" &&
        report.barcode &&
        report.riskLevel !== "high" &&
        onAddPhotos && (
          <div className="liquid-glass flex flex-col gap-3 rounded-[1.75rem] p-5 sm:flex-row sm:items-center sm:justify-between lg:col-span-12">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#fff4ee] text-[#ff4d00] border border-[#ffd8c7]">
                <Camera className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#141413]">
                  Want a deeper packaging & spelling check?
                </h3>
                <p className="mt-0.5 text-xs text-[#5f5d56] leading-relaxed">
                  Barcodes can be copied onto fake bottles. Add front and back photos so VeriScan can check for label typos and compare the printed ingredients.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onAddPhotos}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#141413] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#2a2a28]"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              Add Photos
            </button>
          </div>
        )}

      {/* BARCODE VS. PHOTO MISMATCH ALERT (when claiming to be what it's not) */}
      {report.barcodePhotoMismatch?.detected && (
        <div className="rounded-[2rem] border-2 border-[#fca5a5] bg-[#fef2f2] p-6 lg:col-span-12 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#dc2626] text-white">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#991b1b]">
                This product may not be what it claims to be
              </h3>
              <p className="mt-1 text-sm text-[#7f1d1d]">
                {report.barcodePhotoMismatch.message}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#fecaca] bg-white p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5f5d56]">
                Barcode belongs to
              </p>
              <p className="mt-1 text-sm font-bold text-[#141413]">
                {report.barcodePhotoMismatch.scannedProduct}
              </p>
            </div>
            <div className="rounded-2xl border border-[#fecaca] bg-white p-3.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#dc2626]">
                Photo shows
              </p>
              <p className="mt-1 text-sm font-bold text-[#141413]">
                {report.barcodePhotoMismatch.photoProduct}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* GENTLE, REASSURING NOTE FOR NEW OR LOCAL PRODUCTS */}
      {report.isUnlistedLocalOrNew && !report.barcodePhotoMismatch?.detected && (
        <div className="flex items-start gap-3.5 rounded-[1.75rem] border border-[#dbeafe] bg-[#eff6ff] p-5 lg:col-span-12">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#2563eb] border border-[#dbeafe]">
            <Store className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#1e3a8a]">
              New or local product?
            </h3>
            <p className="mt-0.5 text-xs text-[#1e40af] leading-relaxed">
              This barcode isn&apos;t in our public product catalog yet. That&apos;s
              completely normal for newly launched, regional, or local brands. It
              does <strong>not</strong> mean the product is fake. Just check the
              print quality, seal, and seller.
            </p>
          </div>
        </div>
      )}

      {/* SPELLING & LABEL TYPOS SPOTTED */}
      {report.spellingIssues && report.spellingIssues.length > 0 && (
        <div className="rounded-[2rem] border border-[#fecaca] bg-[#fef2f2] p-6 lg:col-span-12 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#dc2626] text-white">
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#991b1b]">
                  Spelling Mistakes Spotted on Packaging
                </h3>
                <p className="mt-0.5 text-xs text-[#7f1d1d]">
                  Typos on labels or ingredients are a strong fake signal and have lowered the score above.
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#fee2e2] border border-[#fecaca] px-3 py-1 text-[11px] font-bold text-[#b91c1c]">
              {report.spellingIssues.length}{" "}
              {report.spellingIssues.length === 1 ? "typo" : "typos"} found
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {report.spellingIssues.map((issue, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#fecaca] bg-white p-3.5 space-y-1.5"
              >
                <span className="inline-block rounded-full bg-[#f4f3ee] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#5f5d56]">
                  {issue.location}
                </span>
                <p className="text-xs text-[#141413]">
                  <span className="font-bold text-[#dc2626] line-through">
                    {issue.found}
                  </span>{" "}
                  →{" "}
                  <span className="font-bold text-[#15803d]">
                    {issue.expected}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* INGREDIENTS & PRODUCT DETAILS VS ORIGINAL (APPLE LIQUID GLASS PILLS) */}
      {report.ingredientComparison && (
        <div className="liquid-glass rounded-[2.25rem] p-6 sm:p-7 lg:col-span-12 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] pb-3.5">
            <div>
              <h3 className="text-base font-extrabold text-[#141413]">
                Ingredients & Product Details
              </h3>
              <p className="mt-0.5 text-xs text-[#5f5d56]">
                {report.ingredientComparison.summary}
              </p>
            </div>
            <span
              className={`rounded-full px-3.5 py-1 text-[11px] font-bold ${
                report.ingredientComparison.status === "match"
                  ? "bg-[#dcfce7] text-[#15803d]"
                  : report.ingredientComparison.status === "mismatch"
                    ? "bg-[#fee2e2] text-[#dc2626]"
                    : report.ingredientComparison.status === "partial"
                      ? "bg-[#fef3c7] text-[#b45309]"
                      : "liquid-glass-pill text-[#141413]"
              }`}
            >
              {report.ingredientComparison.status === "match"
                ? "Ingredients Match"
                : report.ingredientComparison.status === "mismatch"
                  ? "Mismatch Found"
                  : report.ingredientComparison.status === "partial"
                    ? "Partial Match"
                    : "Original Reference"}
            </span>
          </div>

          {report.ingredientComparison.detailChecks.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {report.ingredientComparison.detailChecks.map((item, idx) => (
                <span
                  key={idx}
                  className="liquid-glass-pill rounded-full px-3.5 py-1.5 text-xs font-bold text-[#141413]"
                >
                  {item}
                </span>
              ))}
            </div>
          )}

          {report.ingredientComparison.mismatches.length > 0 && (
            <div className="rounded-2xl border border-[#fecaca] bg-[#fef2f2]/90 backdrop-blur-md p-4 space-y-1.5">
              <p className="text-xs font-bold text-[#991b1b]">
                Differences Spotted in Your Photo
              </p>
              <ul className="space-y-1 text-xs text-[#7f1d1d]">
                {report.ingredientComparison.mismatches.map((m, idx) => (
                  <li key={idx}>• {m}</li>
                ))}
              </ul>
            </div>
          )}

          {(referencePills.length > 0 || detectedPills.length > 0) && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {referencePills.length > 0 && (
                <div className="rounded-[1.75rem] border border-white/75 bg-black/[0.03] p-5 space-y-3.5 shadow-inner">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#5f5d56]">
                      Original Ingredients
                    </p>
                    <span className="liquid-glass-pill rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#141413]">
                      {referencePills.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {referencePills.map((ingredient, idx) => (
                      <motion.button
                        key={idx}
                        type="button"
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: Math.min(idx * 0.02, 0.4) }}
                        className="liquid-glass-pill cursor-default inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-[#141413]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#15803d]" />
                        {ingredient}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}
              {detectedPills.length > 0 && (
                <div className="rounded-[1.75rem] border border-white/75 bg-black/[0.03] p-5 space-y-3.5 shadow-inner">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#ff4d00]">
                      Read From Your Photo
                    </p>
                    <span className="liquid-glass-pill rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#141413]">
                      {detectedPills.length}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {detectedPills.map((ingredient, idx) => (
                      <motion.button
                        key={idx}
                        type="button"
                        initial={{ opacity: 0, scale: 0.92 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: Math.min(idx * 0.02, 0.4) }}
                        className="liquid-glass-pill cursor-default inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-[#141413]"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#ff4d00]" />
                        {ingredient}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* CLEAN CHECKS SUMMARY */}
      <div className="liquid-glass rounded-[2.25rem] p-6 lg:col-span-8 space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#5f5d56]">
          What We Looked At
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {report.checks.map((check, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              className="flex items-start gap-2.5 rounded-2xl border border-[#eceae2] bg-[#f4f3ee]/60 p-3.5"
            >
              <div className="mt-0.5">{statusIcon(check.status)}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#141413]">
                    {check.label}
                  </p>
                  {check.evidenceUrl && (
                    <a
                      href={check.evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-[#ff4d00] hover:underline shrink-0"
                    >
                      View <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#5f5d56] leading-relaxed">
                  {check.detail}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* QUICK PHYSICAL TIPS */}
      {report.nextSteps.length > 0 && (
        <div className="liquid-glass rounded-[2.25rem] p-6 lg:col-span-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#5f5d56]">
            Quick Checks in Your Hand
          </h3>
          <ul className="space-y-2.5 text-xs text-[#3f3e39] leading-relaxed">
            {report.nextSteps.map((step, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#f4f3ee] border border-[#dfddd4] font-mono text-[10px] font-bold text-[#141413]">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </motion.div>
  );
}
