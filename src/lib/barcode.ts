export type ProductCategory =
  | "skincare"
  | "food_supplements"
  | "tech_accessories"
  | "fashion_luxury"
  | "general";

export interface BarcodeValidation {
  raw: string;
  normalized: string;
  format: "EAN-13" | "UPC-A" | "EAN-8" | "GTIN-14" | "QR / Other";
  isNumericGtin: boolean;
  checksumValid: boolean | null;
  expectedCheckDigit: number | null;
  actualCheckDigit: number | null;
  gs1Origin: string | null;
  gs1VerifyUrl: string | null;
}

export interface ProductLookupData {
  found: boolean;
  source:
    | "Open Beauty Facts"
    | "Open Food Facts"
    | "Open Products Facts"
    | "UPCitemdb"
    | "None";
  registryUrl?: string;
  name?: string;
  brand?: string;
  quantity?: string;
  categories?: string;
  imageUrl?: string;
  countries?: string;
  ingredients?: string;
}

export interface BarcodeLookupResponse {
  validation: BarcodeValidation;
  product: ProductLookupData;
  verificationLinks: VerificationLink[];
  communityFlagCount?: number;
}

export interface VerificationCheck {
  label: string;
  status: "pass" | "warn" | "fail" | "info";
  detail: string;
  evidenceUrl?: string;
}

export interface VerificationLink {
  label: string;
  url: string;
}

export interface IngredientComparison {
  status: "match" | "partial" | "mismatch" | "reference_only" | "unavailable";
  summary: string;
  referenceIngredients?: string;
  detectedIngredients?: string;
  mismatches: string[];
  detailChecks: string[];
}

export interface BarcodePhotoMismatch {
  detected: boolean;
  scannedProduct: string;
  photoProduct: string;
  message: string;
}

export interface SpellingIssue {
  found: string;
  expected: string;
  location: string;
}

export interface AuthenticityReport {
  id: string;
  createdAt: string;
  engine: "gemini-vision" | "heuristic";
  riskLevel: "low" | "medium" | "high";
  score: number; // 0-100 authenticity confidence
  verdictTitle: string;
  summary: string;
  checks: VerificationCheck[];
  redFlags: string[];
  nextSteps: string[];
  verificationLinks: VerificationLink[];
  ingredientComparison?: IngredientComparison;
  barcodePhotoMismatch?: BarcodePhotoMismatch;
  spellingIssues?: SpellingIssue[];
  isUnlistedLocalOrNew?: boolean;
  barcode?: string;
  batchCode?: string;
  category: ProductCategory;
  productName?: string;
  brand?: string;
  quantity?: string;
  productImageUrl?: string;
}

export interface FlaggedBatch {
  code: string;
  reason: string;
  reportedAt: string;
}

export const PRODUCT_CATEGORIES: {
  id: ProductCategory;
  label: string;
  hint: string;
}[] = [
  {
    id: "skincare",
    label: "Skincare & Cosmetics",
    hint: "Checks batch codes, typography, PAO symbol & label quality",
  },
  {
    id: "food_supplements",
    label: "Food & Supplements",
    hint: "Checks nutrition panels, seals, expiry & Open Food Facts match",
  },
  {
    id: "tech_accessories",
    label: "Tech & Accessories",
    hint: "Checks serial labels, regulatory marks (CE/FCC) & box fonts",
  },
  {
    id: "fashion_luxury",
    label: "Sneakers & Apparel",
    hint: "Checks size tags, logos, stitching & box label alignment",
  },
  {
    id: "general",
    label: "General Retail",
    hint: "General barcode, spelling & packaging consistency inspection",
  },
];

export function validateBarcode(rawInput: string): BarcodeValidation {
  const raw = rawInput.trim();
  const digitsOnly = raw.replace(/\s+/g, "");
  const isAllDigits = /^\d+$/.test(digitsOnly);

  if (!isAllDigits || ![8, 12, 13, 14].includes(digitsOnly.length)) {
    return {
      raw,
      normalized: raw,
      format: "QR / Other",
      isNumericGtin: false,
      checksumValid: null,
      expectedCheckDigit: null,
      actualCheckDigit: null,
      gs1Origin: null,
      gs1VerifyUrl: null,
    };
  }

  const formatMap: Record<number, BarcodeValidation["format"]> = {
    8: "EAN-8",
    12: "UPC-A",
    13: "EAN-13",
    14: "GTIN-14",
  };

  // Standard GS1 Mod-10 checksum
  const digits = digitsOnly.split("").map(Number);
  const actualCheckDigit = digits[digits.length - 1];
  const payload = digits.slice(0, -1).reverse();

  const sum = payload.reduce(
    (acc, digit, idx) => acc + digit * (idx % 2 === 0 ? 3 : 1),
    0
  );
  const expectedCheckDigit = (10 - (sum % 10)) % 10;
  const checksumValid = expectedCheckDigit === actualCheckDigit;

  // Only attach GS1 country prefix when the barcode checksum is actually valid
  const ean13 = digitsOnly.length === 12 ? `0${digitsOnly}` : digitsOnly;
  const gs1Origin =
    checksumValid && ean13.length >= 13
      ? lookupGs1Prefix(Number(ean13.slice(0, 3)))
      : null;

  const gs1VerifyUrl = checksumValid
    ? `https://www.gs1.org/services/verified-by-gs1/results?gtin=${encodeURIComponent(
        digitsOnly
      )}`
    : null;

  return {
    raw,
    normalized: digitsOnly,
    format: formatMap[digitsOnly.length],
    isNumericGtin: true,
    checksumValid,
    expectedCheckDigit,
    actualCheckDigit,
    gs1Origin,
    gs1VerifyUrl,
  };
}

function lookupGs1Prefix(prefix: number): string {
  if (prefix >= 0 && prefix <= 19) return "US & Canada (GS1 US)";
  if (prefix >= 30 && prefix <= 39) return "US Drugs (NDC)";
  if (prefix >= 60 && prefix <= 139) return "US & Canada";
  if (prefix >= 300 && prefix <= 379) return "France";
  if (prefix >= 400 && prefix <= 440) return "Germany";
  if (prefix >= 450 && prefix <= 459) return "Japan";
  if (prefix >= 460 && prefix <= 469) return "Russia";
  if (prefix === 471) return "Taiwan";
  if (prefix === 489) return "Hong Kong";
  if (prefix >= 490 && prefix <= 499) return "Japan";
  if (prefix >= 500 && prefix <= 509) return "United Kingdom";
  if (prefix >= 520 && prefix <= 521) return "Greece";
  if (prefix === 539) return "Ireland";
  if (prefix >= 540 && prefix <= 549) return "Belgium & Luxembourg";
  if (prefix === 560) return "Portugal";
  if (prefix >= 570 && prefix <= 579) return "Denmark";
  if (prefix === 590) return "Poland";
  if (prefix === 600 || prefix === 601) return "South Africa";
  if (prefix === 615) return "Nigeria";
  if (prefix === 616) return "Kenya";
  if (prefix === 622) return "Egypt";
  if (prefix === 628) return "Saudi Arabia";
  if (prefix === 629) return "United Arab Emirates";
  if (prefix >= 640 && prefix <= 649) return "Finland";
  if (prefix >= 690 && prefix <= 699) return "China";
  if (prefix >= 700 && prefix <= 709) return "Norway";
  if (prefix === 729) return "Israel";
  if (prefix >= 730 && prefix <= 739) return "Sweden";
  if (prefix === 750) return "Mexico";
  if (prefix >= 754 && prefix <= 755) return "Canada";
  if (prefix >= 760 && prefix <= 769) return "Switzerland";
  if (prefix >= 789 && prefix <= 790) return "Brazil";
  if (prefix >= 800 && prefix <= 839) return "Italy";
  if (prefix >= 840 && prefix <= 849) return "Spain";
  if (prefix >= 868 && prefix <= 869) return "Turkey";
  if (prefix >= 870 && prefix <= 879) return "Netherlands";
  if (prefix === 880) return "South Korea";
  if (prefix === 885) return "Thailand";
  if (prefix === 888) return "Singapore";
  if (prefix === 890) return "India";
  if (prefix === 893) return "Vietnam";
  if (prefix === 899) return "Indonesia";
  if (prefix >= 900 && prefix <= 919) return "Austria";
  if (prefix >= 930 && prefix <= 939) return "Australia";
  if (prefix >= 940 && prefix <= 949) return "New Zealand";
  return `GS1 Prefix ${String(prefix).padStart(3, "0")}`;
}

export function validateBatchCode(batch: string): {
  validFormat: boolean;
  note: string;
} {
  const cleaned = batch.trim();
  if (!cleaned) {
    return {
      validFormat: false,
      note: "No batch/lot code entered.",
    };
  }
  if (cleaned.length < 3 || cleaned.length > 20) {
    return {
      validFormat: false,
      note: "Unusual batch code length (most legitimate lot codes are 3–16 alphanumeric characters).",
    };
  }
  if (!/^[A-Za-z0-9\-_/]+$/.test(cleaned)) {
    return {
      validFormat: false,
      note: "Contains unusual symbols rarely seen in stamped manufacturer batch codes.",
    };
  }
  return {
    validFormat: true,
    note: `Batch code "${cleaned.toUpperCase()}" matches standard alphanumeric lot formatting.`,
  };
}
