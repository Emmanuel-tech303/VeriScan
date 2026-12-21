"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ShieldCheck,
  ScanBarcode,
  Camera,
  CheckCircle2,
  Smartphone,
  ArrowUpRight,
  SearchCheck,
  Eye,
  BookmarkCheck,
  Pause,
  Play,
} from "lucide-react";
import { VeriScanLogo } from "@/components/VeriScanLogo";

const TICKER_ITEMS = [
  "GS1 Brand Registry",
  "Open Beauty Facts",
  "Open Food Facts",
  "UPCitemdb Lookup",
  "CheckFresh Batch Decoder",
  "Packaging Photo Comparison",
];

export function LandingPageClient() {
  const rootRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const marqueeTweenRef = useRef<gsap.core.Tween | null>(null);
  const [marqueePaused, setMarqueePaused] = useState(false);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: reduce)", () => {
      if (scoreRef.current) {
        scoreRef.current.textContent = "88 / 100";
      }
    });

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          ".gsap-nav",
          { y: -24, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6, ease: "power3.out" }
        );

        gsap.fromTo(
          ".gsap-hero-tile",
          { y: 50, opacity: 0, scale: 0.96 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.85,
            stagger: 0.16,
            delay: 0.1,
            ease: "power3.out",
            clearProps: "transform",
          }
        );

        gsap.fromTo(
          ".gsap-hero-word",
          { yPercent: 115, opacity: 0 },
          {
            yPercent: 0,
            opacity: 1,
            duration: 0.75,
            stagger: 0.08,
            delay: 0.25,
            ease: "power4.out",
          }
        );

        gsap.to(".gsap-float-badge", {
          y: -5,
          duration: 1.8,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });

        const counter = { val: 0 };
        gsap.to(counter, {
          val: 88,
          duration: 1.5,
          delay: 0.45,
          ease: "power2.out",
          onUpdate: () => {
            if (scoreRef.current) {
              scoreRef.current.textContent = `${Math.round(counter.val)} / 100`;
            }
          },
        });

        const scanTl = gsap.timeline({ repeat: -1, repeatDelay: 0.35 });
        scanTl
          .fromTo(
            ".gsap-demo-beam",
            { y: 0 },
            { y: 122, duration: 1.6, ease: "sine.inOut" },
            0
          )
          .to(
            ".gsap-scan-row",
            {
              backgroundColor: "rgba(255, 77, 0, 0.16)",
              borderColor: "rgba(255, 77, 0, 0.55)",
              x: 4,
              duration: 0.28,
              stagger: 0.38,
              yoyo: true,
              repeat: 1,
            },
            0.1
          )
          .to(".gsap-demo-beam", {
            y: 0,
            duration: 1.1,
            ease: "sine.inOut",
          });

        marqueeTweenRef.current = gsap.to(".gsap-marquee-track", {
          xPercent: -50,
          duration: 22,
          repeat: -1,
          ease: "none",
        });

        gsap.utils.toArray<HTMLElement>(".gsap-bento-row").forEach((row) => {
          const tiles = row.querySelectorAll(".gsap-bento-tile");
          gsap.fromTo(
            tiles,
            { y: 60, opacity: 0, scale: 0.95 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              duration: 0.8,
              stagger: 0.12,
              ease: "power3.out",
              clearProps: "transform",
              scrollTrigger: {
                trigger: row,
                start: "top 90%",
                once: true,
              },
            }
          );
        });

        gsap.utils.toArray<HTMLElement>(".gsap-hover-card").forEach((card) => {
          card.addEventListener("mouseenter", () => {
            gsap.to(card, { y: -6, duration: 0.28, ease: "power2.out" });
          });
          card.addEventListener("mouseleave", () => {
            gsap.to(card, { y: 0, duration: 0.35, ease: "power2.out" });
          });
        });
      }, rootRef);

      return () => {
        marqueeTweenRef.current = null;
        ctx.revert();
      };
    });

    return () => mm.revert();
  }, []);

  const toggleMarquee = () => {
    const tween = marqueeTweenRef.current;
    if (!tween) return;
    if (marqueePaused) {
      tween.play();
      setMarqueePaused(false);
    } else {
      tween.pause();
      setMarqueePaused(true);
    }
  };

  return (
    <div ref={rootRef} className="min-h-dvh text-[#141413]">
      <a
        href="#main-content"
        className="visually-hidden fixed top-3 left-3 z-50 rounded-xl bg-[#141413] px-4 py-2 text-xs font-bold text-white"
      >
        Skip to main content
      </a>

      {/* Liquid Glass Top Bar */}
      <header className="gsap-nav sticky top-0 z-40 border-b border-white/70 bg-white/55 backdrop-blur-2xl shadow-[0_4px_20px_rgba(20,20,19,0.04)]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <VeriScanLogo size="md" />
            <span className="text-base font-extrabold tracking-tight text-[#141413]">
              VeriScan
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-8 text-sm font-medium text-[#5f5d56] md:flex">
            <a href="#features" className="transition hover:text-[#141413]">
              What It Checks
            </a>
            <a href="#how-it-works" className="transition hover:text-[#141413]">
              How It Works
            </a>
            <a href="#install" className="transition hover:text-[#141413]">
              Get the App
            </a>
          </nav>

          <Link
            href="/scan"
            className="inline-flex items-center gap-2 rounded-xl bg-[#ff4d00] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#e04300] active:scale-95 sm:px-5 sm:text-sm"
          >
            <ScanBarcode className="h-4 w-4" />
            Open Scanner
          </Link>
        </div>
      </header>

      {/* Main Wide Bento Container */}
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6 sm:py-10 lg:px-8"
      >
        {/* ROW 1: HERO BENTO GRID */}
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Hero Tile */}
          <div className="gsap-hero-tile bento-tile flex flex-col justify-between rounded-[2rem] p-7 sm:p-11 lg:col-span-7">
            <div className="space-y-5">
              <p className="gsap-float-badge inline-flex items-center gap-2 rounded-full border border-[#dcd9cf] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141413]">
                <span className="h-2 w-2 rounded-full bg-[#ff4d00]" />
                Check before you buy
              </p>

              <h1 className="text-4xl font-extrabold tracking-tight text-[#141413] sm:text-5xl lg:text-6xl leading-[1.06]">
                <span className="inline-block overflow-hidden align-bottom mr-3">
                  <span className="gsap-hero-word inline-block">Verify</span>
                </span>
                <span className="inline-block overflow-hidden align-bottom">
                  <span className="gsap-hero-word inline-block">Products.</span>
                </span>
                <br />
                <span className="inline-block overflow-hidden align-bottom mr-3">
                  <span className="gsap-hero-word inline-block">Spot</span>
                </span>
                <span className="inline-block overflow-hidden align-bottom mr-3">
                  <span className="gsap-hero-word inline-block text-[#ff4d00]">
                    Fakes
                  </span>
                </span>
                <span className="inline-block overflow-hidden align-bottom">
                  <span className="gsap-hero-word inline-block">Fast.</span>
                </span>
              </h1>

              <p className="max-w-lg text-base text-[#5f5d56] sm:text-lg leading-relaxed">
                Scan any barcode and snap a quick photo of the packaging to see
                if a product looks real or raises red flags, with direct lookup
                links to double-check every result yourself.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/scan"
                className="inline-flex items-center gap-2 rounded-2xl bg-[#141413] px-6 py-4 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#2a2a28] active:scale-[0.98]"
              >
                <ScanBarcode className="h-4 w-4 text-[#ff4d00]" />
                Start Scanning
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <a
                href="#how-it-works"
                className="liquid-glass-pill inline-flex items-center gap-2 rounded-full px-6 py-4 text-sm font-bold text-[#141413]"
              >
                How It Works
              </a>
            </div>
          </div>

          {/* Right Bright Liquid Glass Animated Preview Tile */}
          <div className="gsap-hero-tile liquid-glass flex flex-col justify-between rounded-[2rem] p-6 sm:p-8 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-black/[0.07] pb-4">
              <div>
                <p className="text-xs font-semibold text-[#5f5d56]">
                  Sample Product Check
                </p>
                <p className="mt-0.5 text-base font-extrabold text-[#141413]">
                  CeraVe Moisturising Lotion
                </p>
              </div>
              <span className="rounded-full border border-[#bbf7d0] bg-[#dcfce7] px-3 py-1 text-xs font-bold text-[#15803d]">
                Looks Good
              </span>
            </div>

            {/* Animated Scan Box with synchronized row highlights */}
            <div className="relative my-5 overflow-hidden rounded-2xl border border-white/80 bg-black/[0.03] p-3 space-y-2.5 shadow-inner">
              <div className="gsap-demo-beam pointer-events-none absolute inset-x-2 top-2 z-10 h-0.5 bg-[#ff4d00]" />

              <div className="gsap-scan-row liquid-glass-pill flex items-center gap-3 rounded-xl px-3 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803d]" />
                <span className="text-xs font-bold text-[#141413]">
                  Barcode number valid • France
                </span>
              </div>
              <div className="gsap-scan-row liquid-glass-pill flex items-center gap-3 rounded-xl px-3 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803d]" />
                <span className="text-xs font-bold text-[#141413]">
                  Matched Open Beauty Facts & GS1
                </span>
              </div>
              <div className="gsap-scan-row liquid-glass-pill flex items-center gap-3 rounded-xl px-3 py-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803d]" />
                <span className="text-xs font-bold text-[#141413]">
                  Packaging label & batch code checked
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs font-semibold text-[#5f5d56]">
              <span>Confidence Score</span>
              <span
                ref={scoreRef}
                className="font-mono text-lg font-extrabold text-[#15803d]"
              >
                0 / 100
              </span>
            </div>
          </div>
        </section>

        {/* CONTINUOUS GSAP MARQUEE STRIP WITH WCAG 2.2.2 PAUSE CONTROL */}
        <div className="bento-tile flex items-center gap-3 overflow-hidden rounded-2xl py-2.5 px-3">
          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="gsap-marquee-track flex w-max items-center gap-8 whitespace-nowrap">
              {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => (
                <span
                  key={idx}
                  aria-hidden={idx >= TICKER_ITEMS.length ? "true" : undefined}
                  className="inline-flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-[#5f5d56]"
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-[#ff4d00]"
                  />
                  {item}
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={toggleMarquee}
            className="liquid-glass-pill inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-[#141413]"
          >
            {marqueePaused ? (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                Play
              </>
            ) : (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                Pause
              </>
            )}
          </button>
        </div>

        {/* ROW 2: WHAT IT CHECKS BENTO GRID */}
        <section
          id="features"
          className="gsap-bento-row grid grid-cols-1 gap-4 md:grid-cols-12"
        >
          <div className="gsap-bento-tile gsap-hover-card bento-tile rounded-[2rem] p-6 sm:p-7 md:col-span-6 lg:col-span-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#141413] text-white">
              <SearchCheck className="h-5 w-5 text-[#ff4d00]" />
            </div>
            <h2 className="mt-5 text-xl font-extrabold text-[#141413]">
              Real Barcode Check
            </h2>
            <p className="mt-2 text-sm text-[#5f5d56] leading-relaxed">
              Instantly catches fake or misprinted barcode numbers and links you
              straight to GS1, UPCitemdb, and Open Facts registries.
            </p>
          </div>

          <div className="gsap-bento-tile gsap-hover-card bento-tile rounded-[2rem] p-6 sm:p-7 md:col-span-6 lg:col-span-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#141413] text-white">
              <Eye className="h-5 w-5 text-white" />
            </div>
            <h2 className="mt-5 text-xl font-extrabold text-[#141413]">
              Packaging Inspection
            </h2>
            <p className="mt-2 text-sm text-[#5f5d56] leading-relaxed">
              Snap the front and back of the box to spot typos, blurry logos,
              mismatched labels, and suspicious batch codes.
            </p>
          </div>

          <div className="gsap-bento-tile gsap-hover-card bento-accent rounded-[2rem] p-6 sm:p-7 md:col-span-12 lg:col-span-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#ff4d00]">
              <BookmarkCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-5 text-xl font-extrabold text-white">
              Personal Fake Watchlist
            </h2>
            <p className="mt-2 text-sm text-white/90 leading-relaxed">
              Flag suspicious items so VeriScan warns you immediately if you
              ever scan that barcode again.
            </p>
          </div>
        </section>

        {/* ROW 3: HOW IT WORKS + PHONE APP */}
        <section
          id="how-it-works"
          className="gsap-bento-row grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          <div className="gsap-bento-tile bento-tile rounded-[2rem] p-6 sm:p-8 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e3da] pb-4">
              <h2 className="text-2xl font-extrabold text-[#141413]">
                Three simple steps.
              </h2>
              <Link
                href="/scan"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#141413] underline underline-offset-4 hover:text-[#ff4d00]"
              >
                Try it now <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                {
                  num: "01",
                  icon: ScanBarcode,
                  title: "Scan the barcode",
                  text: "Use your camera or type the numbers on the box.",
                },
                {
                  num: "02",
                  icon: Camera,
                  title: "Take a photo",
                  text: "Snap the front label and back batch code.",
                },
                {
                  num: "03",
                  icon: ShieldCheck,
                  title: "Get your result",
                  text: "See a clear score, red flags, and external lookup links.",
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="gsap-hover-card rounded-2xl border border-[#e5e3da] bg-[#f4f3ee]/80 p-5"
                  >
                    <div className="flex items-center justify-between">
                      <Icon className="h-4 w-4 text-[#ff4d00]" />
                      <span className="font-mono text-xs font-bold text-[#5f5d56]">
                        {step.num}
                      </span>
                    </div>
                    <h3 className="mt-3 text-sm font-extrabold text-[#141413]">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#5f5d56] leading-relaxed">
                      {step.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            id="install"
            className="gsap-bento-tile gsap-hover-card bento-dark flex flex-col justify-between rounded-[2rem] p-6 sm:p-8 lg:col-span-4"
          >
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ff4d00] text-white">
                <Smartphone className="h-5 w-5" />
              </div>
              <h2 className="mt-5 text-2xl font-extrabold text-white">
                Use it on your phone
              </h2>
              <p className="mt-2 text-sm text-[#b4b2a9] leading-relaxed">
                Add VeriScan to your home screen on iPhone or Android for
                instant full-screen scanning, with no app store download needed.
              </p>
            </div>

            <Link
              href="/scan"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-sm font-extrabold text-[#141413] transition hover:bg-[#f4f3ee] active:scale-[0.98]"
            >
              Open Scanner
              <ArrowUpRight className="h-4 w-4 text-[#ff4d00]" />
            </Link>
          </div>
        </section>
      </main>

      {/* Footer with Copyright */}
      <footer className="mt-8 border-t border-[#dfddd4] py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#5f5d56] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <VeriScanLogo size="sm" />
            <span className="font-bold text-[#141413]">VeriScan</span>
            <span>• © 2026 A.Emmanuel. All rights reserved.</span>
          </div>
          <Link href="/scan" className="font-semibold hover:text-[#141413]">
            Open Scanner
          </Link>
        </div>
      </footer>
    </div>
  );
}
