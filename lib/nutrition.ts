import type { NutritionIngredient } from "@/types/fitness";

/** Meal totals for a list of ingredients, rounded for display and storage. */
export function sumIngredients(ingredients: NutritionIngredient[]) {
  const total = (field: "calories" | "protein" | "carbs" | "fat") =>
    ingredients.reduce((sum, ingredient) => sum + ingredient[field], 0);

  const oneDecimal = (value: number) => Math.round(value * 10) / 10;

  return {
    calories: Math.round(total("calories")),
    protein: oneDecimal(total("protein")),
    carbs: oneDecimal(total("carbs")),
    fat: oneDecimal(total("fat")),
  };
}
