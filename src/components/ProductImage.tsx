"use client";

import { useEffect, useState } from "react";
import { PackageCheck } from "lucide-react";

interface ProductImageProps {
  src?: string | null;
  alt?: string;
  brand?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: { box: "h-14 w-14 rounded-xl", px: 56 },
  md: { box: "h-20 w-20 rounded-2xl", px: 80 },
  lg: { box: "h-28 w-28 sm:h-32 sm:w-32 rounded-2xl", px: 128 },
};

export function ProductImage({
  src,
  alt = "Product",
  brand,
  size = "md",
  className = "",
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  const { box, px } = SIZE_MAP[size];

  const label = (brand || alt || "VS")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  const showFallback = !src || failed;

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-[#e5e3da] bg-[#f4f3ee] flex items-center justify-center ${box} ${className}`}
    >
      {showFallback ? (
        <div
          aria-hidden="true"
          className="flex h-full w-full flex-col items-center justify-center gap-1 p-2 text-center select-none"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white border border-[#dfddd4] text-[#ff4d00] shadow-xs">
            <PackageCheck className="h-4 w-4" />
          </div>
          {label && (
            <span className="font-mono text-[10px] font-extrabold tracking-wider text-[#5f5d56]">
              {label}
            </span>
          )}
        </div>
      ) : (
        <>
          {!loaded && (
            <div
              aria-hidden="true"
              className="absolute inset-0 animate-pulse bg-[#eceae2]"
            />
          )}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            width={px}
            height={px}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`h-full w-full object-contain p-1.5 transition-opacity duration-300 ${
              loaded ? "opacity-100" : "opacity-0"
            }`}
          />
        </>
      )}
    </div>
  );
}
