interface OpenFactsSearchProduct {
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  ingredients_text?: string;
  ingredients_text_en?: string;
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

async function queryOpenFactsSearch(
  baseUrl: string,
  searchTerms: string,
  brandHint?: string
): Promise<string | null> {
  try {
    const url =
      `${baseUrl}/cgi/search.pl?search_terms=${encodeURIComponent(searchTerms)}` +
      `&search_simple=1&action=process&json=1&page_size=6` +
      `&fields=product_name,product_name_en,brands,ingredients_text,ingredients_text_en`;

    const res = await fetch(url, {
      signal: AbortSignal.timeout(4500),
      headers: {
        "User-Agent": "VeriScanPWA/1.0 (product-authenticity-scanner)",
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { products?: OpenFactsSearchProduct[] };
    const products = Array.isArray(data?.products) ? data.products : [];
    if (products.length === 0) return null;

    const normalizedBrand = brandHint ? normalizeText(brandHint) : "";

    // Prefer entries that match the brand and have a real ingredients list
    for (const p of products) {
      const ingredients = (p.ingredients_text_en || p.ingredients_text || "").trim();
      if (ingredients.length < 15) continue;

      if (normalizedBrand) {
        const entryBrands = normalizeText(p.brands || p.product_name || "");
        if (entryBrands.includes(normalizedBrand)) {
          return ingredients;
        }
      } else {
        return ingredients;
      }
    }

    // Fallback: first entry with a non-empty ingredients list
    for (const p of products) {
      const ingredients = (p.ingredients_text_en || p.ingredients_text || "").trim();
      if (ingredients.length >= 20) return ingredients;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Searches Open Beauty Facts and Open Food Facts by brand + product name
 * to retrieve an online reference ingredients list when a barcode record lacks one.
 */
export async function searchOnlineIngredients(
  brand?: string,
  productName?: string
): Promise<string | null> {
  const cleanBrand = brand?.trim() || "";
  const cleanName = productName?.trim() || "";
  const query = [cleanBrand, cleanName].filter(Boolean).join(" ").trim();
  if (query.length < 3) return null;

  const beautyMatch = await queryOpenFactsSearch(
    "https://world.openbeautyfacts.org",
    query,
    cleanBrand || undefined
  );
  if (beautyMatch) return beautyMatch;

  // Retry with shorter name (first 4 words) if full product title was too specific
  const shortQuery = query.split(/\s+/).slice(0, 4).join(" ");
  if (shortQuery !== query) {
    const shorterBeauty = await queryOpenFactsSearch(
      "https://world.openbeautyfacts.org",
      shortQuery,
      cleanBrand || undefined
    );
    if (shorterBeauty) return shorterBeauty;
  }

  return queryOpenFactsSearch(
    "https://world.openfoodfacts.org",
    shortQuery,
    cleanBrand || undefined
  );
}
