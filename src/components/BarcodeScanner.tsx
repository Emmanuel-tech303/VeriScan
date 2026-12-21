"use client";

import { useEffect, useId, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Search,
  AlertTriangle,
  Loader2,
  ExternalLink,
} from "lucide-react";
import type { BarcodeLookupResponse } from "@/lib/barcode";
import { ProductImage } from "@/components/ProductImage";

interface BarcodeScannerProps {
  barcode: string;
  onBarcodeChange: (code: string) => void;
  lookup: BarcodeLookupResponse | null;
  isLookingUp: boolean;
  onLookup: (code: string) => void;
  flaggedReason?: string | null;
}

const SAMPLE_CODES = [
  { label: "CeraVe", code: "3337875597395" },
  { label: "Kleenex (US)", code: "036000291452" },
  { label: "Fake Barcode", code: "3017620422009" },
];

export function BarcodeScanner({
  barcode,
  onBarcodeChange,
  lookup,
  isLookingUp,
  onLookup,
  flaggedReason,
}: BarcodeScannerProps) {
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const barcodeInputId = useId();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scannerRef = useRef<any>(null);
  const lastScannedRef = useRef<string>("");

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup error
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const startCamera = async () => {
    setCameraError(null);
    lastScannedRef.current = "";
    setCameraActive(true);

    await new Promise((r) => setTimeout(r, 80));

    try {
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
        "html5-qrcode"
      );

      const scanner = new Html5Qrcode("veriscan-reader", {
        verbose: false,
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.QR_CODE,
          Html5QrcodeSupportedFormats.DATA_MATRIX,
        ],
      });
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: { width: 250, height: 150 },
          aspectRatio: 1.333,
        },
        (decodedText: string) => {
          if (decodedText && decodedText !== lastScannedRef.current) {
            lastScannedRef.current = decodedText;
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate(40);
            }
            onBarcodeChange(decodedText);
            onLookup(decodedText);
            void stopCamera();
          }
        },
        () => {
          // normal decode miss
        }
      );
    } catch (err) {
      setCameraActive(false);
      const message =
        err instanceof Error ? err.message : "Could not access camera";
      if (message.toLowerCase().includes("permission")) {
        setCameraError(
          "Camera access was blocked. Allow camera permission or type the barcode below."
        );
      } else {
        setCameraError(
          "Camera isn't available right now. You can type the barcode numbers below instead."
        );
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (barcode.trim()) {
      onLookup(barcode.trim());
    }
  };

  return (
    <div className="space-y-4">
      {/* Camera Box */}
      <div className="bento-dark relative overflow-hidden rounded-3xl">
        {cameraActive ? (
          <div className="relative aspect-[4/3] w-full bg-black">
            <div id="veriscan-reader" className="h-full w-full" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative h-44 w-64 rounded-2xl border-2 border-[#ff4d00] shadow-[0_0_0_9999px_rgba(20,20,19,0.55)]">
                <div className="animate-scanline absolute inset-x-2 top-2 h-0.5 rounded-full bg-[#ff4d00]" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => void stopCamera()}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-[#141413] active:scale-95"
            >
              <CameraOff className="h-3.5 w-3.5 text-[#dc2626]" />
              Stop Camera
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-6 py-8 text-center">
            <div className="mb-3 flex h-13 w-13 items-center justify-center rounded-2xl bg-[#ff4d00] text-white">
              <Camera className="h-6 w-6" />
            </div>
            <h2 className="text-base font-extrabold text-white">
              Scan Barcode
            </h2>
            <p className="mt-1 max-w-xs text-xs text-[#b4b2a9]">
              Point your camera at the barcode on the box or bottle.
            </p>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => void startCamera()}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#141413] hover:bg-[#f4f3ee]"
            >
              <Camera className="h-4 w-4 text-[#ff4d00]" />
              Open Camera
            </motion.button>
          </div>
        )}
      </div>

      {cameraError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-[#f59e0b] bg-[#fef3c7] p-3 text-xs text-[#92400e]"
        >
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-[#b45309] mt-0.5"
            aria-hidden="true"
          />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Semantic <search> landmark for manual barcode lookup */}
      <search>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <label htmlFor={barcodeInputId} className="visually-hidden">
            Barcode number
          </label>
          <input
            id={barcodeInputId}
            type="search"
            inputMode="numeric"
            autoComplete="off"
            value={barcode}
            onChange={(e) => onBarcodeChange(e.target.value)}
            placeholder="Or type barcode numbers"
            className="bento-tile flex-1 rounded-2xl px-4 py-3 text-sm text-[#141413] placeholder:text-[#8c8a82] focus:border-[#141413] focus:outline-none"
          />
          <motion.button
            whileTap={{ scale: 0.96 }}
            type="submit"
            disabled={!barcode.trim() || isLookingUp}
            className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#141413] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#2a2a28] disabled:opacity-40"
          >
            {isLookingUp ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#ff4d00]" aria-hidden="true" />
            ) : (
              <Search className="h-4 w-4 text-[#ff4d00]" aria-hidden="true" />
            )}
            Look Up
          </motion.button>
        </form>
      </search>

      {/* Quick Test Samples */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-semibold text-[#5f5d56] mr-1">
          Try:
        </span>
        {SAMPLE_CODES.map((sample) => (
          <button
            key={sample.code}
            type="button"
            onClick={() => {
              onBarcodeChange(sample.code);
              onLookup(sample.code);
            }}
            className="liquid-glass-pill rounded-full px-3.5 py-1.5 text-[11px] font-bold text-[#141413]"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {/* Watchlist Alert */}
      {(flaggedReason || (lookup?.communityFlagCount ?? 0) > 0) && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#fca5a5] bg-[#fee2e2] p-3.5 text-xs text-[#991b1b]">
          <AlertTriangle className="h-4 w-4 shrink-0 text-[#dc2626] mt-0.5" />
          <div>
            <p className="font-bold text-[#7f1d1d]">
              {flaggedReason
                ? "On Your Fake Watchlist"
                : `Flagged by ${lookup?.communityFlagCount} ${lookup?.communityFlagCount === 1 ? "Shopper" : "Shoppers"}`}
            </p>
            <p className="mt-0.5">
              {flaggedReason ||
                "Other users reported this barcode as suspicious. Check the packaging carefully."}
            </p>
          </div>
        </div>
      )}

      {/* Clean Lookup Card */}
      {lookup && (
        <motion.div
          initial={{ opacity: 0, y: 14, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 280, damping: 24 }}
          className="bento-tile rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#141413]">
              {lookup.validation.checksumValid === false ? (
                <AlertTriangle className="h-4 w-4 text-[#dc2626]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#15803d]" />
              )}
              {lookup.validation.checksumValid === false
                ? "Invalid Barcode Number"
                : "Valid Barcode"}
            </span>
            {lookup.validation.gs1Origin && (
              <span className="rounded-md border border-[#dfddd4] bg-[#f4f3ee] px-2.5 py-0.5 text-[11px] font-semibold text-[#141413]">
                {lookup.validation.gs1Origin}
              </span>
            )}
          </div>

          {lookup.product.found ? (
            <div className="flex items-center gap-4 rounded-2xl border border-[#e5e3da] bg-white p-3">
              <ProductImage
                src={lookup.product.imageUrl}
                alt={lookup.product.name ?? "Product"}
                brand={lookup.product.brand}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-[#141413] leading-snug">
                  {lookup.product.name ?? "Product Found"}
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#5f5d56]">
                  {[lookup.product.brand, lookup.product.quantity]
                    .filter(Boolean)
                    .join(" • ")}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-[#5f5d56]">
              {lookup.validation.checksumValid === false
                ? "This barcode number doesn't pass standard retail barcode checks."
                : "No catalog listing found yet. Add a photo on the right or use the lookup links below."}
            </p>
          )}

          {lookup.verificationLinks && lookup.verificationLinks.length > 0 && (
            <div className="space-y-1.5 border-t border-[#e5e3da] pt-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5f5d56]">
                Check on external registries
              </p>
              <div className="flex flex-wrap gap-1.5">
                {lookup.verificationLinks.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="liquid-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#141413]"
                  >
                    {link.label}
                    <ExternalLink className="h-3 w-3 text-[#ff4d00]" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
