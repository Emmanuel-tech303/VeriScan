export interface DecodedBatchResult {
  kind: "loreal" | "beiersdorf" | "nafdac" | "generic";
  valid: boolean;
  status: "pass" | "warn" | "fail" | "info";
  label: string;
  detail: string;
  manufacturedDate?: string;
  isExpired?: boolean;
  isFuture?: boolean;
  evidenceUrl?: string;
}

// L'Oreal Group (CeraVe, La Roche-Posay, Garnier, L'Oreal, Maybelline, Kiehl's, Lancome)
// Year codes skip I, O, Q, W.
const LOREAL_YEARS: Record<string, number> = {
  R: 2018,
  S: 2019,
  T: 2020,
  U: 2021,
  V: 2022,
  X: 2023,
  Y: 2024,
  Z: 2025,
  A: 2026,
  B: 2027,
  C: 2028,
};

const LOREAL_MONTHS: Record<string, { month: number; name: string }> = {
  "1": { month: 1, name: "January" },
  "2": { month: 2, name: "February" },
  "3": { month: 3, name: "March" },
  "4": { month: 4, name: "April" },
  "5": { month: 5, name: "May" },
  "6": { month: 6, name: "June" },
  "7": { month: 7, name: "July" },
  "8": { month: 8, name: "August" },
  "9": { month: 9, name: "September" },
  O: { month: 10, name: "October" },
  N: { month: 11, name: "November" },
  D: { month: 12, name: "December" },
};

const LOREAL_BRANDS = [
  "cerave",
  "la roche",
  "garnier",
  "oreal",
  "maybelline",
  "kiehl",
  "lancome",
  "lancôme",
  "vichy",
  "nyx",
  "ysl",
  "yves saint laurent",
  "biotherm",
  "skinceuticals",
];

// Nigerian NAFDAC Registration Number patterns, e.g. A4-1234, 04-5678, B4-1234L, 02-1234, A7-100234
const NAFDAC_NRN_REGEX = /^([A-Z]\d|\d{2})-\d{4,6}[A-Z]?$/i;

export function isNafdacNumber(input: string): boolean {
  const cleaned = input.trim().toUpperCase().replace(/^NAFDAC\s*(REG\.?\s*NO\.?:?)?\s*/i, "");
  return NAFDAC_NRN_REGEX.test(cleaned);
}

function isLorealGroup(brand?: string): boolean {
  if (!brand) return false;
  const lower = brand.toLowerCase();
  return LOREAL_BRANDS.some((b) => lower.includes(b));
}

export function decodeBatchCode(
  rawInput: string,
  brand?: string,
  now = new Date()
): DecodedBatchResult | null {
  const cleaned = rawInput.trim().toUpperCase();
  if (!cleaned) return null;

  // 1. Check if it's a NAFDAC Registration Number
  const strippedNafdac = cleaned.replace(/^NAFDAC\s*(REG\.?\s*NO\.?:?)?\s*/i, "");
  if (NAFDAC_NRN_REGEX.test(strippedNafdac)) {
    return {
      kind: "nafdac",
      valid: true,
      status: "pass",
      label: "NAFDAC Reg. No.",
      detail: `Format "${strippedNafdac}" matches a standard NAFDAC Registration Number. Verify the product name directly on NAFDAC NAPAMS or Greenbook.`,
      evidenceUrl: "https://registration.nafdac.gov.ng/",
    };
  }

  // 2. Check L'Oreal Group (CeraVe, La Roche-Posay, Garnier, etc.) 6-character code (e.g. 40X901)
  const loreal6 = /^[A-Z0-9]{2}([A-Z])([1-9OND])[A-Z0-9]{2}$/.exec(cleaned);
  if (loreal6 && (isLorealGroup(brand) || /^[0-9]{2}[RSTUVXYZABC][1-9OND][0-9]{2}$/.test(cleaned))) {
    const yearChar = loreal6[1];
    const monthChar = loreal6[2];
    const year = LOREAL_YEARS[yearChar];
    const monthInfo = LOREAL_MONTHS[monthChar];

    if (year && monthInfo) {
      const mfgDate = new Date(Date.UTC(year, monthInfo.month - 1, 1));
      const monthsOld =
        (now.getUTCFullYear() - year) * 12 + (now.getUTCMonth() + 1 - monthInfo.month);
      const isFuture = monthsOld < -1;
      const isExpired = monthsOld > 36;

      if (isFuture) {
        return {
          kind: "loreal",
          valid: false,
          status: "fail",
          label: "Batch Code Date",
          detail: `Batch "${cleaned}" decodes to ${monthInfo.name} ${year}, which is in the future. Double-check the code or treat as suspicious.`,
          manufacturedDate: `${monthInfo.name} ${year}`,
          isFuture: true,
          evidenceUrl: "https://www.checkfresh.com/",
        };
      }

      if (isExpired) {
        return {
          kind: "loreal",
          valid: true,
          status: "warn",
          label: "Batch Code Date",
          detail: `Batch "${cleaned}" was made in ${monthInfo.name} ${year} (${monthsOld} months ago, past the typical 36-month unopened shelf life).`,
          manufacturedDate: `${monthInfo.name} ${year}`,
          isExpired: true,
          evidenceUrl: "https://www.checkfresh.com/",
        };
      }

      return {
        kind: "loreal",
        valid: true,
        status: "pass",
        label: "Batch Code Date",
        detail: `Batch "${cleaned}" decodes to ${monthInfo.name} ${year} (within the standard 36-month shelf life). Confirm this exact code is printed on both the box and bottle.`,
        manufacturedDate: `${monthInfo.name} ${year}`,
        evidenceUrl: "https://www.checkfresh.com/",
      };
    }
  }

  // 3. Check L'Oreal short 4-character Julian format (e.g. Y060)
  const loreal4 = /^([RSTUVXYZABC])(\d{3})$/.exec(cleaned);
  if (loreal4 && isLorealGroup(brand)) {
    const year = LOREAL_YEARS[loreal4[1]];
    const dayOfYear = Number(loreal4[2]);
    if (year && dayOfYear >= 1 && dayOfYear <= 366) {
      const mfgDate = new Date(Date.UTC(year, 0, dayOfYear));
      const labelDate = mfgDate.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      const monthsOld =
        (now.getUTCFullYear() - mfgDate.getUTCFullYear()) * 12 +
        (now.getUTCMonth() - mfgDate.getUTCMonth());
      const isFuture = monthsOld < -1;
      const isExpired = monthsOld > 36;

      return {
        kind: "loreal",
        valid: !isFuture,
        status: isFuture ? "fail" : isExpired ? "warn" : "pass",
        label: "Batch Code Date",
        detail: isFuture
          ? `Batch "${cleaned}" decodes to ${labelDate} (in the future), which is a strong red flag.`
          : isExpired
            ? `Batch "${cleaned}" was made in ${labelDate} (over 36 months ago).`
            : `Batch "${cleaned}" decodes to ${labelDate} (within normal shelf life).`,
        manufacturedDate: labelDate,
        isFuture,
        isExpired,
        evidenceUrl: "https://www.checkfresh.com/",
      };
    }
  }

  // 4. Generic batch code format sanity check
  if (cleaned.length < 3 || cleaned.length > 20 || !/^[A-Z0-9\-_/]+$/.test(cleaned)) {
    return {
      kind: "generic",
      valid: false,
      status: "warn",
      label: "Batch Code",
      detail: "Batch code format looks unusual compared to standard manufacturer lot numbers.",
    };
  }

  return {
    kind: "generic",
    valid: true,
    status: "pass",
    label: "Batch Code",
    detail: `Batch code "${cleaned}" looks properly formatted. Make sure the same code appears on both the outer box and inner bottle.`,
    evidenceUrl: "https://www.checkfresh.com/",
  };
}
