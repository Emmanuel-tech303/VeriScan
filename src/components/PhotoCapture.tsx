"use client";

import { useRef } from "react";
import { Camera, Trash2, ImagePlus } from "lucide-react";

interface PhotoCaptureProps {
  frontImage: string | null;
  backImage: string | null;
  onFrontChange: (dataUrl: string | null) => void;
  onBackChange: (dataUrl: string | null) => void;
}

async function compressImage(
  file: File,
  maxDim = 1200,
  quality = 0.84
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image"));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function CaptureSlot({
  label,
  hint,
  value,
  onChange,
  maxDim = 1200,
  quality = 0.84,
}: {
  label: string;
  hint: string;
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  maxDim?: number;
  quality?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImage(file, maxDim, quality);
      onChange(compressed);
    } catch {
      // ignore invalid image
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="bento-tile relative flex flex-col overflow-hidden rounded-2xl transition hover:border-[#141413]">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />

      {value ? (
        <div className="relative aspect-[4/3] w-full bg-[#141413]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt={label}
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-[#141413]/90 px-3 py-2">
            <span className="text-xs font-bold text-white">{label}</span>
            <button
              type="button"
              onClick={() => onChange(null)}
              aria-label={`Remove ${label}`}
              className="rounded-lg bg-[#dc2626] p-1.5 text-white hover:bg-[#b91c1c]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 p-4 text-center transition hover:bg-white active:scale-[0.98]"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f4f3ee] border border-[#dfddd4] text-[#ff4d00]">
            <Camera className="h-5 w-5" />
          </div>
          <span className="text-xs font-bold text-[#141413]">{label}</span>
          <span className="text-[11px] text-[#5f5d56] leading-tight">
            {hint}
          </span>
        </button>
      )}
    </div>
  );
}

export function PhotoCapture({
  frontImage,
  backImage,
  onFrontChange,
  onBackChange,
}: PhotoCaptureProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wider text-[#5f5d56] flex items-center gap-1.5">
          <ImagePlus className="h-3.5 w-3.5 text-[#ff4d00]" />
          Packaging Photos
        </h3>
        <span className="font-mono text-[11px] text-[#5f5d56]">
          Camera or gallery photo
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <CaptureSlot
          label="Front Label"
          hint="Logo, brand & print quality"
          value={frontImage}
          onChange={onFrontChange}
          maxDim={1200}
          quality={0.84}
        />
        <CaptureSlot
          label="Back / Batch"
          hint="Ingredients, seal & lot code"
          value={backImage}
          onChange={onBackChange}
          maxDim={1600}
          quality={0.88}
        />
      </div>
    </div>
  );
}
