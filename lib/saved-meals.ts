import { z } from "zod";

import { sumIngredients } from "@/lib/nutrition";
import type { FoodEntry, MealCategory, NutritionIngredient } from "@/types/fitness";

export interface SavedMeal {
  id: string;
  kind: "meal" | "recipe";
  name: string;
  meal_type: Lowercase<MealCategory> | null;
  servings: number;
  ingredients: NutritionIngredient[];
  notes: string | null;
  last_used_at: string | null;
}

const number = z.coerce.number().finite().min(0).catch(0);

const itemSchema = z.object({
  name: z.string().trim().min(1).max(100),
  portion: z.string().trim().max(100).catch(""),
  calories: number,
  protein: number,
  carbs: number,
  fat: number,
  grams: z.coerce.number().positive().optional().catch(undefined),
  saturatedFat: number.optional(),
  fiber: number.optional(),
  sugar: number.optional(),
  sodium: number.optional(),
});

/** Ingredients from the database. Items that make no sense are left out. */
export const ingredientsSchema = z
  .array(z.unknown())
  .catch([])
  .transform((items) =>
    items.flatMap((item) => {
      const parsed = itemSchema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    }),
  );

const round = (value: number, places = 1) => Math.round(value * 10 ** places) / 10 ** places;

/** The ingredients of a number of portions. */
export function portionOf(saved: Pick<SavedMeal, "ingredients" | "servings">, portions: number) {
  const factor = portions / (saved.servings || 1);
  if (factor === 1) return saved.ingredients;

  return saved.ingredients.map((item) => {
    const scaled: NutritionIngredient = {
      ...item,
      calories: Math.round(item.calories * factor),
      protein: round(item.protein * factor),
      carbs: round(item.carbs * factor),
      fat: round(item.fat * factor),
    };
    for (const field of ["grams", "saturatedFat", "fiber", "sugar", "sodium"] as const) {
      const value = item[field];
      if (value !== undefined) scaled[field] = field === "sodium" || field === "grams" ? Math.round(value * factor) : round(value * factor);
    }
    return scaled;
  });
}

/** Nutrition of one portion. */
export const perPortion = (saved: Pick<SavedMeal, "ingredients" | "servings">) =>
  sumIngredients(portionOf(saved, 1));

/** The meal to log, as the database stores it. */
export function mealToLog(
  saved: Pick<SavedMeal, "name" | "kind" | "ingredients" | "servings" | "meal_type">,
  portions: number,
  category: MealCategory,
  at = new Date(),
) {
  const ingredients = portionOf(saved, portions);
  const totals = sumIngredients(ingredients);
  const name =
    saved.kind === "recipe"
      ? `${saved.name} (${portions === 1 ? "1 portion" : `${portions} portions`})`
      : saved.name;

  return {
    meal_type: category.toLowerCase(),
    description: name.slice(0, 100),
    calories: totals.calories,
    protein_g: totals.protein,
    carbs_g: totals.carbs,
    fat_g: totals.fat,
    ingredients,
    logged_at: at.toISOString(),
  };
}

/** A logged meal, ready to save as a usual meal. */
export function savedFromMeal(entry: FoodEntry) {
  const ingredients: NutritionIngredient[] = entry.ingredients?.length
    ? entry.ingredients
    : [
        {
          name: entry.name,
          portion: "1 serving",
          calories: entry.calories,
          protein: entry.protein,
          carbs: entry.carbs,
          fat: entry.fat,
        },
      ];

  return {
    kind: "meal" as const,
    name: entry.name.slice(0, 100),
    meal_type: entry.category.toLowerCase() as Lowercase<MealCategory>,
    servings: 1,
    ingredients,
  };
}
