import { NextRequest, NextResponse } from "next/server";
import {
  validateBarcode,
  type AuthenticityReport,
  type BarcodeLookupResponse,
  type BarcodePhotoMismatch,
  type IngredientComparison,
  type ProductCategory,
  type SpellingIssue,
  type VerificationCheck,
  type VerificationLink,
} from "@/lib/barcode";
import { decodeBatchCode, isNafdacNumber } from "@/lib/batch";
import { searchOnlineIngredients } from "@/lib/online-ingredients";
import {
  getCommunityFlagCount,
  getDailyAiScanCount,
  saveScan,
} from "@/lib/db";

const DEFAULT_AI_DAILY_LIMIT = 15;
const MAX_IMAGE_DATA_URL_LENGTH = 3_500_000; // ~2.5 MB decoded image cap
const COMMUNITY_FLAG_PENALTY_THRESHOLD = 3;
const memoryDailyAiCounts = new Map<string, { day: string; count: number }>();

function getDailyAiLimit(): number {
  const raw = Number(process.env.AI_DAILY_LIMIT_PER_DEVICE);
  if (Number.isFinite(raw) && raw >= 0) {
    return Math.floor(raw);
  }
  return DEFAULT_AI_DAILY_LIMIT;
}

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getMemoryAiCount(key: string): number {
  const today = getUtcDayKey();
  const entry = memoryDailyAiCounts.get(key);
  if (!entry || entry.day !== today) return 0;
  return entry.count;
}

function incrementMemoryAiCount(key: string): void {
  const today = getUtcDayKey();
  const current = getMemoryAiCount(key);
  memoryDailyAiCounts.set(key, { day: today, count: current + 1 });
}

function getClientFallbackKey(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip =
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "anonymous";
  return `ip:${ip}`;
}

interface AnalyzeRequestBody {
  deviceId?: string;
  barcode?: string;
  lookup?: BarcodeLookupResponse | null;
  category?: ProductCategory;
  batchCode?: string;
  frontImage?: string | null;
  backImage?: string | null;
  notes?: string;
}

function parseDataUrl(
  dataUrl: string
): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function buildVerificationLinks(
  barcode: string | undefined,
  lookup: BarcodeLookupResponse | null | undefined,
  category: ProductCategory = "general",
  batchCode?: string
): VerificationLink[] {
  const links: VerificationLink[] = [];
  const validation = barcode ? validateBarcode(barcode) : null;

  if (lookup?.product?.registryUrl && lookup.product.found) {
    links.push({
      label: `View listing on ${lookup.product.source}`,
      url: lookup.product.registryUrl,
    });
  }

  if (validation?.isNumericGtin) {
    if (validation.gs1VerifyUrl) {
      links.push({
        label: "Verify brand owner on GS1",
        url: validation.gs1VerifyUrl,
      });
    }
    if (lookup?.product?.source !== "UPCitemdb") {
      links.push({
        label: "Cross-check barcode on UPCitemdb",
        url: `https://www.upcitemdb.com/upc/${encodeURIComponent(validation.normalized)}`,
      });
    }
    if (!lookup?.product?.found) {
      links.push({
        label: "Search Open Beauty Facts",
        url: `https://world.openbeautyfacts.org/product/${encodeURIComponent(validation.normalized)}`,
      });
      links.push({
        label: "Search Open Food Facts",
        url: `https://world.openfoodfacts.org/product/${encodeURIComponent(validation.normalized)}`,
      });
    }
  }

  if (category === "skincare" || batchCode?.trim()) {
    links.push({
      label: "Decode cosmetic batch code on CheckFresh",
      url: "https://www.checkfresh.com/",
    });
  }

  if (
    category === "skincare" ||
    category === "food_supplements" ||
    (batchCode && isNafdacNumber(batchCode))
  ) {
    links.push({
      label: "Verify NAFDAC Reg. No. on NAPAMS",
      url: "https://registration.nafdac.gov.ng/",
    });
    links.push({
      label: "Search NAFDAC Greenbook (Drugs)",
      url: "https://greenbook.nafdac.gov.ng/",
    });
  }

  const queryTerm = lookup?.product?.name
    ? `${lookup.product.brand ?? ""} ${lookup.product.name} authentic packaging`.trim()
    : barcode;
  if (queryTerm) {
    links.push({
      label: "Compare official packaging photos",
      url: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(queryTerm)}`,
    });
  }

  const seen = new Set<string>();
  return links.filter((link) => {
    if (seen.has(link.url)) return false;
    seen.add(link.url);
    return true;
  });
}

function buildReferenceIngredientComparison(
  lookup: BarcodeLookupResponse | null | undefined
): IngredientComparison | undefined {
  const product = lookup?.product;
  if (!product?.found) return undefined;

  const detailChecks: string[] = [];
  if (product.brand) detailChecks.push(`Original Brand: ${product.brand}`);
  if (product.quantity) detailChecks.push(`Expected Size: ${product.quantity}`);

  if (product.ingredients) {
    return {
      status: "reference_only",
      summary:
        "Compare the original ingredients list below against the back of your product for missing ingredients or spelling mistakes.",
      referenceIngredients: product.ingredients,
      mismatches: [],
      detailChecks,
    };
  }

  if (detailChecks.length > 0) {
    return {
      status: "reference_only",
      summary:
        "Check that the brand name and size on your packaging match the original details below.",
      mismatches: [],
      detailChecks,
    };
  }

  return undefined;
}

function buildHeuristicReport(
  body: AnalyzeRequestBody,
  communityFlagCount: number,
  options?: { aiLimitReached?: boolean; dailyLimit?: number }
): AuthenticityReport {
  const category: ProductCategory = body.category ?? "general";
  const checks: VerificationCheck[] = [];
  const redFlags: string[] = [];
  let score = 65;

  const barcode = body.barcode?.trim();
  const validation = barcode ? validateBarcode(barcode) : null;
  const verificationLinks = buildVerificationLinks(
    barcode,
    body.lookup,
    category,
    body.batchCode
  );

  let isUnlistedLocalOrNew = false;

  if (validation) {
    if (validation.isNumericGtin) {
      if (validation.checksumValid) {
        score += 12;
        checks.push({
          label: "Barcode Number",
          status: "pass",
          detail: `Valid retail barcode${validation.gs1Origin ? ` • Registered in ${validation.gs1Origin}` : ""}.`,
          evidenceUrl: validation.gs1VerifyUrl ?? undefined,
        });
      } else {
        score -= 40;
        checks.push({
          label: "Barcode Number",
          status: "fail",
          detail:
            "This barcode number is invalid. Real retail barcodes follow a strict check-digit rule, so this is a strong sign of a fake or misprinted label.",
          evidenceUrl: validation.gs1VerifyUrl ?? undefined,
        });
        redFlags.push(
          "Invalid barcode number: the last digit does not match a legitimate retail barcode."
        );
      }
    } else {
      checks.push({
        label: "QR / Custom Code",
        status: "info",
        detail:
          "Scanned a QR or custom code. Make sure any link opens the brand's official website.",
      });
    }
  } else {
    checks.push({
      label: "Barcode",
      status: "warn",
      detail: "No barcode was scanned for this check.",
    });
  }

  if (communityFlagCount >= COMMUNITY_FLAG_PENALTY_THRESHOLD) {
    score -= 25;
    checks.push({
      label: "Shopper Reports",
      status: "fail",
      detail: `Flagged as suspicious by ${communityFlagCount} shoppers in VeriScan.`,
    });
    redFlags.push(
      `This barcode has been flagged as suspicious by ${communityFlagCount} shoppers.`
    );
  } else if (communityFlagCount > 0) {
    checks.push({
      label: "Shopper Reports",
      status: "info",
      detail: `${communityFlagCount} ${communityFlagCount === 1 ? "shopper has" : "shoppers have"} reported a concern on this barcode. Take an extra look at the packaging.`,
    });
  }

  if (body.lookup?.product?.found) {
    score += 13;
    checks.push({
      label: "Product Match",
      status: "pass",
      detail: `Matched "${body.lookup.product.name ?? "Product"}"${body.lookup.product.brand ? ` by ${body.lookup.product.brand}` : ""}.`,
      evidenceUrl: body.lookup.product.registryUrl,
    });
  } else if (barcode && validation?.checksumValid !== false) {
    // Gently note unlisted new/local products without scaring the shopper
    isUnlistedLocalOrNew = true;
    score -= 3;
    checks.push({
      label: "Catalog Listing",
      status: "info",
      detail:
        "Not listed in our public catalog yet. That's very common for newly released, regional, or local products.",
    });
  }

  if (body.batchCode?.trim()) {
    const decoded = decodeBatchCode(
      body.batchCode,
      body.lookup?.product?.brand
    );
    if (decoded) {
      if (decoded.status === "pass") score += 6;
      else if (decoded.status === "warn") score -= 10;
      else if (decoded.status === "fail") score -= 28;

      checks.push({
        label: decoded.label,
        status: decoded.status,
        detail: decoded.detail,
        evidenceUrl: decoded.evidenceUrl,
      });

      if (decoded.status === "fail" || decoded.isExpired || !decoded.valid) {
        redFlags.push(decoded.detail);
      }
    }
  }

  const photoCount = (body.frontImage ? 1 : 0) + (body.backImage ? 1 : 0);
  if (photoCount > 0) {
    if (options?.aiLimitReached) {
      const limit = options.dailyLimit ?? DEFAULT_AI_DAILY_LIMIT;
      checks.push({
        label: "Photo Inspection Limit",
        status: "info",
        detail: `You have used today's ${limit} photo inspections. Your barcode, catalog, and batch checks still ran in full, and photo checks reset tomorrow.`,
      });
    } else {
      checks.push({
        label: "Packaging Photos",
        status: "info",
        detail: `${photoCount} photo${photoCount > 1 ? "s" : ""} attached to this check.`,
      });
    }
  }

  score = Math.max(5, Math.min(95, score));
  if (validation?.checksumValid === false) {
    score = Math.min(score, 25);
  }

  const riskLevel: AuthenticityReport["riskLevel"] =
    score >= 72 ? "low" : score >= 45 ? "medium" : "high";

  const verdictTitle =
    riskLevel === "low"
      ? isUnlistedLocalOrNew
        ? "Barcode Looks Valid"
        : "Looks Good"
      : riskLevel === "medium"
        ? "Worth a Closer Look"
        : "High Chance of Fake";

  const summary =
    riskLevel === "low"
      ? isUnlistedLocalOrNew
        ? "Your barcode number is valid. This item isn't in our public catalog yet, which is totally normal for new or local brands, so just check the seal and print quality."
        : "The barcode and product details match up nicely. Still take a quick look at the print quality and seal."
      : riskLevel === "medium"
        ? "We couldn't confirm every detail automatically. Take a quick look at the label spelling, seal, and seller before buying."
        : "Something major didn't pass our check. We recommend skipping this item or confirming directly with the brand.";

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    engine: "heuristic",
    riskLevel,
    score,
    verdictTitle,
    summary,
    checks,
    redFlags,
    nextSteps: [
      "Check that the batch code on the outer box matches the code printed on the bottle or item inside.",
      "Look closely for blurry text, spelling mistakes, or crooked stickers.",
      "Compare the packaging against official brand photos using the link below.",
    ],
    verificationLinks,
    ingredientComparison: buildReferenceIngredientComparison(body.lookup),
    isUnlistedLocalOrNew,
    barcode: barcode || undefined,
    batchCode: body.batchCode?.trim() || undefined,
    category,
    productName: body.lookup?.product?.name,
    brand: body.lookup?.product?.brand,
    quantity: body.lookup?.product?.quantity,
    productImageUrl: body.lookup?.product?.imageUrl,
  };
}

async function runGeminiVisionAnalysis(
  body: AnalyzeRequestBody,
  apiKey: string,
  communityFlagCount: number
): Promise<AuthenticityReport | null> {
  const parts: Array<Record<string, unknown>> = [];

  const barcode = body.barcode?.trim();
  const validation = barcode ? validateBarcode(barcode) : null;
  const verificationLinks = buildVerificationLinks(
    barcode,
    body.lookup,
    body.category ?? "general",
    body.batchCode
  );

  const originalProduct = body.lookup?.product;
  const isUnlistedLocalOrNew = Boolean(
    barcode && validation?.checksumValid !== false && !originalProduct?.found
  );

  const contextLines = [
    "You are a warm, honest product authenticity helper guiding an everyday shopper.",
    "Use friendly, plain English, never sound like a cold technical audit. Never claim 100% certainty.",
    "",
    "CRITICAL CHECKS:",
    "1. BARCODE VS. PHOTO MISMATCH (HIGHEST PRIORITY): Trigger barcodePhotoMismatch.detected = true in EITHER of these two cases:",
    "   (a) The barcode catalog matched a specific product/brand, AND the photo clearly shows a DIFFERENT brand or product.",
    "   (b) The barcode was NOT found in our catalog (or has an invalid/unmatched prefix), YET the photo clearly shows a major, well-known global brand (e.g., CeraVe, Nivea, The Ordinary, Neutrogena, L'Oreal, Dior, Chanel, Apple, Samsung, Nike) whose authentic products have registered barcodes. Flag that the product claims to be a major brand while its barcode is unrecognized or mismatched!",
    "   When barcodePhotoMismatch.detected is true: set riskLevel = 'high', score <= 25 (or <= 35 for unrecognized major-brand barcode), and clearly explain the mismatch in plain English.",
    "2. SPELLING, TYPOS & PRINT ERRORS (DIRECTLY AFFECTS SCORE): Carefully read EVERY visible word on both photos (brand name, product title, marketing claims, directions, address, and every ingredient name). List genuine misspellings, broken English, wrong letters, or fused words in spellingIssues (e.g., 'Mosturizing' -> 'Moisturising', 'Nivae' -> 'Nivea', 'Ingrediants' -> 'Ingredients'). IMPORTANT: Do NOT flag valid British vs. American English variations (e.g., Moisturising/Moisturizing, Glycerine/Glycerin, Colour/Color), valid French/German/Spanish multilingual packaging text, or standard INCI chemical names (e.g., Aqua, Parfum, Tocopherol, Ceteareth-20) as typos. Return an empty array [] if all visible text is spelled accurately.",
    "3. INGREDIENTS & DETAILS VS. ORIGINAL: Read the full ingredients list, brand spelling, NAFDAC Registration Number (if printed), and size/volume from the photos. If Original Reference Ingredients below are missing, provide the authentic manufacturer's standard INCI ingredients list for the identified product (e.g. Nivea, CeraVe, The Ordinary, Vaseline, Dove, etc.) inside ingredientComparison.referenceIngredients, then compare detectedIngredients against it. Flag misspelled ingredients, missing key actives, or mismatched sizes.",
    "4. NEW OR LOCAL PRODUCTS: Only treat an unlisted valid barcode as a calm 'new or local product' if the photo shows a genuinely small, new, or regional/local brand (NOT a major global brand).",
    "",
    `Product Category: ${body.category ?? "general"}`,
    `Scanned Barcode: ${barcode || "None"}`,
    validation?.isNumericGtin
      ? `Barcode Valid: ${validation.checksumValid}, Registered Prefix: ${validation.gs1Origin ?? "Unknown"}`
      : "Barcode: Non-standard or not provided",
    communityFlagCount > 0
      ? `Community Alert: ${communityFlagCount} shopper(s) previously flagged this barcode as suspicious.`
      : "Community Alert: None",
    originalProduct?.found
      ? [
          `Barcode Catalog Product Name: ${originalProduct.name ?? "Unknown"}`,
          `Barcode Catalog Brand: ${originalProduct.brand ?? "Unknown"}`,
          `Barcode Catalog Size: ${originalProduct.quantity ?? "Unknown"}`,
          `Original Reference Ingredients: ${originalProduct.ingredients ?? "Not in catalog. Use known authentic formula if recognizable"}`,
        ].join("\n")
      : "Barcode Catalog Match: Not listed yet (could be a new or local product)",
    `Entered Batch Code: ${body.batchCode || "None"}`,
    `Shopper Notes: ${body.notes || "None"}`,
    "",
    "Return ONLY valid JSON matching this exact schema:",
    JSON.stringify({
      riskLevel: "low | medium | high",
      score: "number 0 to 100",
      verdictTitle: "short friendly verdict (2-5 words)",
      summary: "2 warm, plain-English sentences for a shopper",
      productName: "product name seen on the photo or catalog",
      brand: "brand name seen on the photo or catalog",
      barcodePhotoMismatch: {
        detected: "boolean: true if the barcode belongs to a different product/brand than the photo OR if the photo shows a major global brand whose barcode is unrecognized/mismatched",
        scannedProduct: "what the barcode catalog says, or 'Unrecognized / Unregistered barcode' if not found",
        photoProduct: "what the photo shows",
        message: "clear 1-sentence explanation that the product is claiming to be what its barcode does not support",
      },
      checks: [
        {
          label: "short plain label",
          status: "pass | warn | fail | info",
          detail: "clear 1-sentence observation",
        },
      ],
      redFlags: ["plain-English red flags if any, else empty array"],
      spellingIssues: [
        {
          found: "exact misspelled word or phrase seen on the photo",
          expected: "correct spelling",
          location: "Front label | Back label | Ingredients | Brand name",
        },
      ],
      nextSteps: ["2-3 friendly tips for the shopper"],
      ingredientComparison: {
        status: "match | partial | mismatch | reference_only | unavailable",
        summary: "1-sentence summary comparing the photo's ingredients & details to the original",
        referenceIngredients: "official authentic ingredients list for this product (comma-separated) if known or provided",
        detectedIngredients: "ingredients text read from the photo (or empty string if not visible)",
        mismatches: ["specific ingredient typos, missing actives, or wrong details found"],
        detailChecks: ["e.g., Brand spelling matches, Net weight 236ml matches"],
      },
    }),
  ];

  parts.push({ text: contextLines.join("\n") });

  if (body.frontImage) {
    const parsed = parseDataUrl(body.frontImage);
    if (parsed) {
      parts.push({ text: "Photo 1: Front of product packaging" });
      parts.push({
        inline_data: { mime_type: parsed.mimeType, data: parsed.data },
      });
    }
  }

  if (body.backImage) {
    const parsed = parseDataUrl(body.backImage);
    if (parsed) {
      parts.push({
        text: "Photo 2: Back label, ingredients list & batch code",
      });
      parts.push({
        inline_data: { mime_type: parsed.mimeType, data: parsed.data },
      });
    }
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      }),
    }
  );

  if (!res.ok) {
    return null;
  }

  const data = await res.json();
  const text: string | undefined =
    data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) return null;

  const parsed = JSON.parse(text);
  let riskLevel: AuthenticityReport["riskLevel"] =
    parsed.riskLevel === "low" ||
    parsed.riskLevel === "medium" ||
    parsed.riskLevel === "high"
      ? parsed.riskLevel
      : "medium";
  let score = Math.max(0, Math.min(100, Number(parsed.score) || 50));
  let verdictTitle = String(parsed.verdictTitle || "Check Complete");
  let summary = String(parsed.summary || "We finished checking your product.");
  const redFlags: string[] = Array.isArray(parsed.redFlags)
    ? parsed.redFlags.map(String).slice(0, 6)
    : [];

  let barcodePhotoMismatch: BarcodePhotoMismatch | undefined;
  if (parsed.barcodePhotoMismatch?.detected) {
    const scannedProd = String(
      parsed.barcodePhotoMismatch.scannedProduct ||
        originalProduct?.name ||
        "Unregistered / unknown barcode"
    );
    const photoProd = String(
      parsed.barcodePhotoMismatch.photoProduct ||
        parsed.productName ||
        "this product"
    );
    const msg = String(
      parsed.barcodePhotoMismatch.message ||
        `This product claims to be ${photoProd}, but its barcode does not match (${scannedProd}).`
    );
    barcodePhotoMismatch = {
      detected: true,
      scannedProduct: scannedProd,
      photoProduct: photoProd,
      message: msg,
    };
    riskLevel = "high";
    score = Math.min(score, originalProduct?.found ? 22 : 32);
    verdictTitle = originalProduct?.found
      ? "Barcode Doesn't Match Product"
      : "Unverified Barcode for Major Brand";
    summary = msg;
    if (!redFlags.some((f) => f.toLowerCase().includes("mismatch") || f.toLowerCase().includes("claims") || f.toLowerCase().includes("unrecognized"))) {
      redFlags.unshift(msg);
    }
  }

  if (validation?.checksumValid === false) {
    riskLevel = "high";
    score = Math.min(score, 25);
  }

  const checks: VerificationCheck[] = Array.isArray(parsed.checks)
    ? parsed.checks.slice(0, 6)
    : [];

  const spellingIssues: SpellingIssue[] = Array.isArray(parsed.spellingIssues)
    ? parsed.spellingIssues
        .filter(
          (item: unknown): item is Record<string, unknown> =>
            Boolean(item && typeof item === "object")
        )
        .map((item: Record<string, unknown>) => ({
          found: String(item.found || "").trim(),
          expected: String(item.expected || "").trim(),
          location: String(item.location || "Packaging").trim(),
        }))
        .filter((item: SpellingIssue) => item.found.length > 0 && item.expected.length > 0)
        .slice(0, 10)
    : [];

  // Deterministically apply spelling mistake penalty to the percentage score
  if (spellingIssues.length > 0) {
    const spellingPenalty = Math.min(45, spellingIssues.length * 12);
    score = Math.max(8, score - spellingPenalty);
    if (spellingIssues.length >= 3) {
      score = Math.min(score, 38);
      riskLevel = "high";
      if (!barcodePhotoMismatch?.detected) {
        verdictTitle = "Multiple Label Typos Found";
      }
    } else {
      score = Math.min(score, 58);
      if (riskLevel === "low") {
        riskLevel = "medium";
        verdictTitle = "Label Spelling Issues Found";
      }
    }

    const preview = spellingIssues
      .slice(0, 3)
      .map((s) => `"${s.found}" instead of "${s.expected}"`)
      .join(", ");
    const spellingMsg = `Found ${spellingIssues.length} misspelled ${spellingIssues.length === 1 ? "word" : "words"} on the packaging (-${spellingPenalty}% score): ${preview}.`;

    if (!redFlags.some((f) => f.toLowerCase().includes("misspelled") || f.toLowerCase().includes("typo"))) {
      redFlags.unshift(spellingMsg);
    }

    checks.unshift({
      label: "Spelling & Label Text",
      status: spellingIssues.length >= 2 ? "fail" : "warn",
      detail: spellingMsg,
    });
  } else if (body.frontImage || body.backImage) {
    if (!checks.some((c) => c.label.toLowerCase().includes("spelling"))) {
      checks.push({
        label: "Spelling & Label Text",
        status: "pass",
        detail: "No spelling mistakes or print typos spotted on the visible label.",
      });
    }
  }

  const resolvedProductName = parsed.productName || originalProduct?.name;
  const resolvedBrand = parsed.brand || originalProduct?.brand;

  const ic = parsed.ingredientComparison;
  let referenceIngredients: string | undefined =
    originalProduct?.ingredients ||
    (ic?.referenceIngredients && String(ic.referenceIngredients).trim().length > 15
      ? String(ic.referenceIngredients).trim()
      : undefined);

  // If still missing reference ingredients (e.g. Nivea barcode without catalog ingredients),
  // search Open Beauty / Food Facts online using the brand + product name from the photo!
  if (!referenceIngredients && (resolvedBrand || resolvedProductName)) {
    const onlineMatch = await searchOnlineIngredients(
      resolvedBrand,
      resolvedProductName
    );
    if (onlineMatch) {
      referenceIngredients = onlineMatch;
    }
  }

  const ingredientMismatches: string[] = Array.isArray(ic?.mismatches)
    ? ic.mismatches.map(String).filter((s: string) => s.trim().length > 0).slice(0, 8)
    : [];

  if (ingredientMismatches.length > 0 || ic?.status === "mismatch") {
    const mismatchCount = Math.max(1, ingredientMismatches.length);
    const ingredientPenalty = Math.min(30, mismatchCount * 10);
    score = Math.max(8, score - ingredientPenalty);
    if (ic?.status === "mismatch") {
      score = Math.min(score, 52);
      if (riskLevel === "low") riskLevel = "medium";
    }
  }

  const ingredientComparison: IngredientComparison | undefined =
    ic || referenceIngredients
      ? {
          status:
            ic &&
            [
              "match",
              "partial",
              "mismatch",
              "reference_only",
              "unavailable",
            ].includes(ic.status)
              ? ic.status
              : referenceIngredients
                ? "reference_only"
                : "unavailable",
          summary: String(
            ic?.summary ||
              (referenceIngredients
                ? "Compare the reference ingredients list below against the back of your product."
                : "")
          ),
          referenceIngredients,
          detectedIngredients: ic?.detectedIngredients
            ? String(ic.detectedIngredients)
            : undefined,
          mismatches: ingredientMismatches,
          detailChecks: Array.isArray(ic?.detailChecks)
            ? ic.detailChecks.map(String).slice(0, 8)
            : [],
        }
      : buildReferenceIngredientComparison(body.lookup);

  return {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    engine: "gemini-vision",
    riskLevel,
    score,
    verdictTitle,
    summary,
    checks: checks.slice(0, 7),
    redFlags,
    nextSteps: Array.isArray(parsed.nextSteps)
      ? parsed.nextSteps.slice(0, 4)
      : [],
    verificationLinks,
    ingredientComparison,
    barcodePhotoMismatch,
    spellingIssues: spellingIssues.length > 0 ? spellingIssues : undefined,
    isUnlistedLocalOrNew: barcodePhotoMismatch?.detected
      ? false
      : isUnlistedLocalOrNew,
    barcode: barcode || undefined,
    batchCode: body.batchCode?.trim() || undefined,
    category: body.category ?? "general",
    productName: resolvedProductName,
    brand: resolvedBrand,
    quantity: originalProduct?.quantity,
    productImageUrl: originalProduct?.imageUrl,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as AnalyzeRequestBody;

    if (
      (body.frontImage && body.frontImage.length > MAX_IMAGE_DATA_URL_LENGTH) ||
      (body.backImage && body.backImage.length > MAX_IMAGE_DATA_URL_LENGTH)
    ) {
      return NextResponse.json(
        { error: "Image is too large. Please upload a smaller photo." },
        { status: 413 }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const barcode = body.barcode?.trim();
    const deviceId = body.deviceId?.trim() || "";
    const hasValidDeviceId = deviceId.length >= 6;
    const hasPhotos = Boolean(body.frontImage || body.backImage);
    const dailyLimit = getDailyAiLimit();

    let communityFlagCount = 0;
    if (barcode) {
      try {
        communityFlagCount = await getCommunityFlagCount(barcode);
      } catch {
        // non-fatal
      }
    }

    let usedToday = 0;
    let aiLimitReached = false;
    const rateKey = hasValidDeviceId ? deviceId : getClientFallbackKey(request);

    if (hasPhotos && apiKey && hasValidDeviceId) {
      let dbCount = 0;
      try {
        dbCount = await getDailyAiScanCount(deviceId);
      } catch {
        // fall back to in-memory counter
      }
      usedToday = Math.max(dbCount, getMemoryAiCount(rateKey));
      aiLimitReached = usedToday >= dailyLimit;
    }

    let report: AuthenticityReport | null = null;
    if (apiKey && hasPhotos && hasValidDeviceId && !aiLimitReached) {
      try {
        report = await runGeminiVisionAnalysis(
          body,
          apiKey,
          communityFlagCount
        );
        if (report) {
          incrementMemoryAiCount(rateKey);
          usedToday += 1;
        }
      } catch (err) {
        console.warn("Vision fallback to quick check:", err);
      }
    }

    if (!report) {
      report = buildHeuristicReport(body, communityFlagCount, {
        aiLimitReached,
        dailyLimit,
      });
    }

    if (deviceId) {
      try {
        await saveScan(deviceId, report);
      } catch (err) {
        console.warn("Failed to persist scan:", err);
      }
    }

    const remaining = Math.max(0, dailyLimit - usedToday);
    return NextResponse.json(report, {
      headers: {
        "X-VeriScan-AI-Remaining": String(remaining),
      },
    });
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
