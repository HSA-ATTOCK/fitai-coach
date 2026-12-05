import type { NutritionIngredient } from "@/types/fitness";

export interface Product {
  code: string;
  name: string;
  brand: string;
  image: string | null;
  /** Grams in one serving, when the package says. */
  servingGrams: number | null;
  servingLabel: string | null;
  /** Nutrition per 100 g. Sodium in mg. */
  per100: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    saturatedFat?: number;
    sugar?: number;
    fiber?: number;
    sodium?: number;
  };
}

/** EAN-8, UPC-A, EAN-13 or GTIN-14, with a correct check digit. */
export function validBarcode(code: string) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const digits = code.split("").map(Number);
  const check = digits.pop()!;
  const sum = digits
    .reverse()
    .reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

const num = (value: unknown) => {
  const parsed = typeof value === "string" ? Number(value.replace(",", ".")) : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};
const round1 = (value: number) => Math.round(value * 10) / 10;

/** A product from Open Food Facts, or null when it lacks basic nutrition. */
export function productFromOff(json: unknown): Product | null {
  const data = json as { status?: number; code?: string; product?: Record<string, unknown> } | null;
  const product = data?.product;
  if (!product || data?.status === 0) return null;

  const n = (product.nutriments ?? {}) as Record<string, unknown>;
  const kcal = num(n["energy-kcal_100g"]) ?? (num(n["energy_100g"]) !== undefined ? num(n["energy_100g"])! / 4.184 : undefined);
  const protein = num(n["proteins_100g"]);
  const carbs = num(n["carbohydrates_100g"]);
  const fat = num(n["fat_100g"]);
  if (kcal === undefined || protein === undefined || carbs === undefined || fat === undefined) return null;
  // Per 100 g, nothing has more than 900 kcal.
  if (kcal > 950) return null;

  const sodiumGrams = num(n["sodium_100g"]) ?? (num(n["salt_100g"]) !== undefined ? num(n["salt_100g"])! / 2.5 : undefined);
  const name = String(product.product_name ?? product.generic_name ?? "").trim();

  return {
    code: String(data?.code ?? product.code ?? ""),
    name: name || "Packaged food",
    brand: String(product.brands ?? "").split(",")[0].trim(),
    image: typeof product.image_front_small_url === "string" && product.image_front_small_url.startsWith("https://") ? product.image_front_small_url : null,
    servingGrams: num(product.serving_quantity) && num(product.serving_quantity)! <= 2000 ? num(product.serving_quantity)! : null,
    servingLabel: typeof product.serving_size === "string" && product.serving_size.trim() ? product.serving_size.trim().slice(0, 60) : null,
    per100: {
      calories: Math.round(kcal),
      protein: round1(protein),
      carbs: round1(carbs),
      fat: round1(fat),
      saturatedFat: num(n["saturated-fat_100g"]),
      sugar: num(n["sugars_100g"]),
      fiber: num(n["fiber_100g"]),
      sodium: sodiumGrams === undefined ? undefined : Math.round(sodiumGrams * 1000),
    },
  };
}

/** The food as eaten: this many grams of it. */
export function nutritionFor(product: Product, grams: number): NutritionIngredient {
  const factor = grams / 100;
  const { per100 } = product;
  const item: NutritionIngredient = {
    name: [product.brand, product.name].filter(Boolean).join(" ").slice(0, 100),
    portion: `${Math.round(grams)} g`,
    grams: Math.round(grams),
    calories: Math.round(per100.calories * factor),
    protein: round1(per100.protein * factor),
    carbs: round1(per100.carbs * factor),
    fat: round1(per100.fat * factor),
  };
  if (per100.saturatedFat !== undefined) item.saturatedFat = round1(per100.saturatedFat * factor);
  if (per100.sugar !== undefined) item.sugar = round1(per100.sugar * factor);
  if (per100.fiber !== undefined) item.fiber = round1(per100.fiber * factor);
  if (per100.sodium !== undefined) item.sodium = Math.round(per100.sodium * factor);
  return item;
}

export const productUrl = (code: string) =>
  `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,generic_name,brands,image_front_small_url,serving_size,serving_quantity,nutriments`;
