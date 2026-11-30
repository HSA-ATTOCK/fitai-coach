import { z } from "zod";

import type { MealCategory, NutritionIngredient } from "@/types/fitness";

/** Larger photos are refused. The browser shrinks them well below this. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
export const MAX_NOTE_LENGTH = 300;

/** The nutrition fields of one food, in the order they are shown. */
export const MAIN_NUTRIENTS = [
  { field: "calories", label: "Calories", unit: "kcal", max: 5000 },
  { field: "protein", label: "Protein", unit: "g", max: 500 },
  { field: "carbs", label: "Carbs", unit: "g", max: 1000 },
  { field: "fat", label: "Fat", unit: "g", max: 500 },
] as const;

/** Only meals from a photo have these, so they can be missing. */
export const EXTRA_NUTRIENTS = [
  { field: "saturatedFat", label: "Saturated fat", unit: "g", max: 500 },
  { field: "fiber", label: "Fiber", unit: "g", max: 500 },
  { field: "sugar", label: "Sugar", unit: "g", max: 1000 },
  { field: "sodium", label: "Sodium", unit: "mg", max: 50000 },
] as const;

export const NUTRIENTS = [...MAIN_NUTRIENTS, ...EXTRA_NUTRIENTS];
export type NutrientField = (typeof NUTRIENTS)[number]["field"];

// The AI gives a range for the weight, and nutrition per 100 g. The weight is
// chosen and the nutrition is worked out here, so the two always agree.
const textFields = ["name", "portion", "size"];
const itemFields = [
  ...textFields,
  "gramsLow",
  "gramsHigh",
  ...NUTRIENTS.map(({ field }) => field),
];

export const photoResponseSchema = {
  type: "OBJECT",
  properties: {
    isFood: { type: "BOOLEAN" },
    scale: { type: "STRING" },
    foodName: { type: "STRING" },
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: Object.fromEntries(
          itemFields.map((field) => [
            field,
            { type: textFields.includes(field) ? "STRING" : "NUMBER" },
          ]),
        ),
        required: itemFields,
        propertyOrdering: itemFields,
      },
    },
    confidence: { type: "STRING", enum: ["low", "medium", "high"] },
    notes: { type: "STRING" },
  },
  required: ["isFood"],
  propertyOrdering: [
    "isFood",
    "scale",
    "foodName",
    "items",
    "confidence",
    "notes",
  ],
};

const oneDecimal = (value: number) => Math.round(value * 10) / 10;
const round = (field: NutrientField, value: number) =>
  field === "calories" || field === "sodium"
    ? Math.round(value)
    : oneDecimal(value);

const per100 = (max: number) => z.number().min(0).max(max);
const weight = z.number().positive().max(5000);

const itemSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    portion: z.string().trim().min(1).max(100),
    gramsLow: weight,
    gramsHigh: weight,
    // Pure fat has 900 kcal per 100 g, and pure salt 39,300 mg of sodium.
    calories: per100(905),
    protein: per100(100),
    carbs: per100(100),
    fat: per100(100),
    saturatedFat: per100(100),
    fiber: per100(100),
    sugar: per100(100),
    sodium: per100(40000),
  })
  .transform(({ name, portion, gramsLow, gramsHigh, ...nutrition }) => ({
    item: scaleToGrams(
      { name, portion, grams: 100, ...nutrition },
      likelyGrams(gramsLow, gramsHigh),
    ),
    range: [gramsLow, gramsHigh]
      .map((value) => Math.max(1, Math.round(value)))
      .sort((a, b) => a - b) as [number, number],
  }));

const replySchema = z.object({
  foodName: z.string().trim().min(1),
  items: z.array(itemSchema).min(1).max(20),
  confidence: z.enum(["low", "medium", "high"]).default("medium"),
  notes: z.string().trim().default(""),
});

export type PhotoMeal = {
  name: string;
  items: {
    item: NutritionIngredient;
    /** The lowest and highest likely weight, in grams. */
    range: [number, number];
  }[];
  confidence: "low" | "medium" | "high";
  notes: string;
};

/**
 * Checks the AI's JSON reply. Null means that the photo shows no food. Throws
 * when the reply cannot be used.
 */
export function parsePhotoReply(json: string): PhotoMeal | null {
  const raw = JSON.parse(json) as { isFood?: unknown } | null;
  if (raw?.isFood === false) return null;

  const { foodName, items, confidence, notes } = replySchema.parse(raw);

  return {
    name: foodName.slice(0, 100),
    items,
    confidence,
    notes: notes.slice(0, 300),
  };
}

/** The image type from the first bytes, or null for anything else. */
export function imageType(bytes: Uint8Array) {
  const text = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to));

  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (text(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (text(0, 4) === "RIFF" && text(8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * One weight from a range. The geometric mean sits a little below the middle,
 * because the high end of such a range is usually further from the truth.
 */
export function likelyGrams(low: number, high: number) {
  return Math.max(1, Math.round(Math.sqrt(low * high)));
}

/** The same food at another weight, with its nutrition in proportion. */
export function scaleToGrams(
  base: NutritionIngredient,
  grams: number,
): NutritionIngredient {
  if (!base.grams) return { ...base, grams };

  const factor = grams / base.grams;
  const scaled: NutritionIngredient = { ...base, grams };

  for (const { field, max } of NUTRIENTS) {
    const value = base[field];
    if (value !== undefined) {
      scaled[field] = Math.min(max, round(field, value * factor));
    }
  }

  return scaled;
}

/** Totals of the extra nutrients. Those that no food has are left out. */
export function sumExtras(ingredients: NutritionIngredient[]) {
  return EXTRA_NUTRIENTS.flatMap((nutrient) => {
    const values = ingredients.flatMap((item) => item[nutrient.field] ?? []);
    if (values.length === 0) return [];

    const total = values.reduce((sum, value) => sum + value, 0);
    return [{ ...nutrient, value: round(nutrient.field, total) }];
  });
}

/** The meal someone is most likely logging at this hour of their day. */
export function categoryForHour(hour: number): MealCategory {
  if (hour >= 4 && hour < 11) return "Breakfast";
  if (hour >= 11 && hour < 16) return "Lunch";
  if (hour >= 18 && hour < 23) return "Dinner";
  return "Snack";
}
