import type { ProductLookupData } from "@/lib/barcode";

/**
 * Curated reference catalog of high-demand / frequently counterfeited products
 * with clean English titles, accurate sizes, and verified authentic INCI ingredients.
 * Live product images are automatically fetched from Open Beauty/Food Facts & UPCitemdb.
 */
const VERIFIED_CATALOG: Record<string, ProductLookupData> = {
  "3337875597395": {
    found: true,
    source: "Open Beauty Facts",
    registryUrl: "https://world.openbeautyfacts.org/product/3337875597395",
    name: "CeraVe Daily Moisturising Lotion (Dry to Very Dry Skin)",
    brand: "CeraVe",
    quantity: "473 ml",
    categories: "Skincare, Body & Face Moisturizers",
    ingredients:
      "Aqua / Water, Glycerin, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Cetyl Alcohol, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Dimethicone, Ceteareth-20, Behentrimonium Methosulfate, Methylparaben, Sodium Lauroyl Lactylate, Cholesterol, Disodium EDTA, Dipotassium Phosphate, Propylparaben, Hydrolyzed Hyaluronic Acid, Phytosphingosine, Xanthan Gum, Polysorbate 20, Polyglyceryl-3 Diisostearate",
  },
  "3337875597197": {
    found: true,
    source: "Open Beauty Facts",
    registryUrl: "https://world.openbeautyfacts.org/product/3337875597197",
    name: "CeraVe Foaming Cleanser (Normal to Oily Skin)",
    brand: "CeraVe",
    quantity: "236 ml",
    categories: "Skincare, Facial Cleansers",
    ingredients:
      "Aqua / Water, Cocamidopropyl Hydroxysultaine, Glycerin, Sodium Lauroyl Sarcosinate, Propanediol, PEG-150 Pentaerythrityl Tetrastearate, Niacinamide, PEG-6 Caprylic/Capric Glycerides, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Sodium Methyl Cocoyl Taurate, Sodium Benzoate, Sodium Chloride, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium EDTA, Citric Acid, Tetrasodium EDTA, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin",
  },
  "3017620422003": {
    found: true,
    source: "Open Food Facts",
    registryUrl: "https://world.openfoodfacts.org/product/3017620422003",
    name: "Nutella Hazelnut Spread with Cocoa",
    brand: "Ferrero",
    quantity: "400 g",
    categories: "Spreads, Chocolate Spreads",
    ingredients:
      "Sugar, Palm Oil, Hazelnuts (13%), Skimmed Milk Powder (8.7%), Fat-Reduced Cocoa (7.4%), Emulsifier: Lecithins (Soya), Vanillin",
  },
  "036000291452": {
    found: true,
    source: "UPCitemdb",
    registryUrl: "https://www.upcitemdb.com/upc/036000291452",
    name: "Kleenex Everyday Facial Tissues",
    brand: "Kleenex",
    quantity: "160 Tissues",
    categories: "Household, Facial Tissues",
  },
  "769915190311": {
    found: true,
    source: "Open Beauty Facts",
    registryUrl: "https://world.openbeautyfacts.org/product/769915190311",
    name: "The Ordinary Niacinamide 10% + Zinc 1%",
    brand: "The Ordinary",
    quantity: "30 ml",
    categories: "Skincare, Facial Serums",
    ingredients:
      "Aqua (Water), Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol, Chlorphenesin",
  },
};

export function lookupVerifiedCatalog(
  normalizedCode: string
): ProductLookupData | null {
  return VERIFIED_CATALOG[normalizedCode] ?? null;
}
