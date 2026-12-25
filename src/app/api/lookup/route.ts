import { NextRequest, NextResponse } from "next/server";
import {
  validateBarcode,
  type BarcodeLookupResponse,
  type ProductLookupData,
  type VerificationLink,
} from "@/lib/barcode";
import { getCommunityFlagCount, getVerifiedProductFromDb } from "@/lib/db";
import { lookupVerifiedCatalog } from "@/lib/catalog";
import { searchOnlineIngredients } from "@/lib/online-ingredients";

async function fetchOpenFacts(
  baseUrl: string,
  code: string,
  source: ProductLookupData["source"]
): Promise<ProductLookupData | null> {
  try {
    const res = await fetch(
      `${baseUrl}/api/v2/product/${encodeURIComponent(code)}.json`,
      {
        signal: AbortSignal.timeout(5000),
        headers: {
          "User-Agent": "VeriScanPWA/1.0 (product-authenticity-scanner)",
        },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.status !== 1 || !data?.product) return null;

    const p = data.product;
    return {
      found: true,
      source,
      registryUrl: `${baseUrl}/product/${encodeURIComponent(code)}`,
      name: p.product_name_en || p.product_name || p.generic_name || undefined,
      brand: p.brands || undefined,
      quantity: p.quantity || undefined,
      categories: p.categories || undefined,
      imageUrl:
        p.image_front_url || p.image_url || p.image_front_small_url || undefined,
      countries: p.countries || undefined,
      ingredients: p.ingredients_text_en || p.ingredients_text || undefined,
    };
  } catch {
    return null;
  }
}

async function fetchUpcItemDb(code: string): Promise<ProductLookupData | null> {
  try {
    const res = await fetch(
      `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(code)}`,
      {
        signal: AbortSignal.timeout(4500),
        headers: { Accept: "application/json" },
        cache: "no-store",
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const item = data?.items?.[0];
    if (!item) return null;

    const cleanTitle =
      typeof item.title === "string"
        ? item.title.replace(/\(random packaging\)/gi, "").trim()
        : undefined;

    return {
      found: true,
      source: "UPCitemdb",
      registryUrl: `https://www.upcitemdb.com/upc/${encodeURIComponent(code)}`,
      name: cleanTitle || undefined,
      brand: item.brand || undefined,
      quantity: item.size || undefined,
      categories: item.category || undefined,
      imageUrl: Array.isArray(item.images) ? item.images[0] : undefined,
    };
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")?.trim() ?? "";
  if (!code) {
    return NextResponse.json(
      { error: "Missing barcode parameter" },
      { status: 400 }
    );
  }

  const validation = validateBarcode(code);
  let product: ProductLookupData = { found: false, source: "None" };

  if (validation.isNumericGtin) {
    const [dbProduct, beauty, food, general] = await Promise.all([
      getVerifiedProductFromDb(validation.normalized),
      fetchOpenFacts(
        "https://world.openbeautyfacts.org",
        validation.normalized,
        "Open Beauty Facts"
      ),
      fetchOpenFacts(
        "https://world.openfoodfacts.org",
        validation.normalized,
        "Open Food Facts"
      ),
      fetchOpenFacts(
        "https://world.openproductsfacts.org",
        validation.normalized,
        "Open Products Facts"
      ),
    ]);

    const curated = dbProduct ?? lookupVerifiedCatalog(validation.normalized);

    const liveOpenFacts = beauty || food || general;
    const liveIngredients =
      beauty?.ingredients || food?.ingredients || general?.ingredients;
    const liveImage =
      beauty?.imageUrl || food?.imageUrl || general?.imageUrl;

    if (curated) {
      product = {
        ...curated,
        imageUrl: liveImage || curated.imageUrl,
        ingredients: curated.ingredients || liveIngredients,
      };
      if (!product.imageUrl) {
        const upc = await fetchUpcItemDb(validation.normalized);
        if (upc?.imageUrl) product.imageUrl = upc.imageUrl;
      }
    } else if (liveOpenFacts) {
      product = {
        ...liveOpenFacts,
        imageUrl: liveImage || liveOpenFacts.imageUrl,
        ingredients: liveIngredients || liveOpenFacts.ingredients,
      };
      if (!product.imageUrl) {
        const upc = await fetchUpcItemDb(validation.normalized);
        if (upc?.imageUrl) product.imageUrl = upc.imageUrl;
      }
    } else {
      const upc = await fetchUpcItemDb(validation.normalized);
      if (upc) product = upc;
    }

    // If product was found (e.g. Nivea via UPCitemdb or Open Beauty Facts) without ingredients,
    // search Open Beauty / Food Facts online by brand + product name to pull the reference list.
    if (product.found && !product.ingredients && (product.name || product.brand)) {
      const onlineIngredients = await searchOnlineIngredients(
        product.brand,
        product.name
      );
      if (onlineIngredients) {
        product.ingredients = onlineIngredients;
      }
    }
  }

  let communityFlagCount = 0;
  try {
    communityFlagCount = await getCommunityFlagCount(validation.normalized);
  } catch {
    // non-fatal if db unavailable
  }

  const verificationLinks: VerificationLink[] = [];
  if (product.found && product.registryUrl) {
    verificationLinks.push({
      label: `Open ${product.source}`,
      url: product.registryUrl,
    });
  }
  if (validation.isNumericGtin) {
    if (validation.gs1VerifyUrl) {
      verificationLinks.push({
        label: "Verify Brand on GS1",
        url: validation.gs1VerifyUrl,
      });
    }
    if (product.source !== "UPCitemdb") {
      verificationLinks.push({
        label: "Check on UPCitemdb",
        url: `https://www.upcitemdb.com/upc/${encodeURIComponent(validation.normalized)}`,
      });
    }
    verificationLinks.push({
      label: "Compare Packaging Photos",
      url: `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(
        product.name
          ? `${product.brand ?? ""} ${product.name} packaging`.trim()
          : validation.normalized
      )}`,
    });
  }

  const dedupedLinks: VerificationLink[] = [];
  const seenUrls = new Set<string>();
  for (const link of verificationLinks) {
    if (!seenUrls.has(link.url)) {
      seenUrls.add(link.url);
      dedupedLinks.push(link);
    }
  }

  const response: BarcodeLookupResponse = {
    validation,
    product,
    verificationLinks: dedupedLinks,
    communityFlagCount,
  };

  return NextResponse.json(response);
}
