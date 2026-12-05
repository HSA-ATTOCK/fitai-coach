import { describe, expect, it } from "vitest";

import { ingredientsSchema, mealToLog, perPortion, portionOf, savedFromMeal } from "@/lib/saved-meals";

const recipe = {
  kind: "recipe" as const,
  name: "Biryani",
  meal_type: null,
  servings: 4,
  ingredients: [
    { name: "Chicken", portion: "500 g", grams: 500, calories: 800, protein: 120, carbs: 0, fat: 32, sodium: 400 },
    { name: "Rice", portion: "2 cups", calories: 1200, protein: 24, carbs: 260, fat: 2 },
  ],
};

describe("saved meals", () => {
  it("works out one portion of a recipe", () => {
    expect(perPortion(recipe)).toEqual({ calories: 500, protein: 36, carbs: 65, fat: 8.5 });
    expect(portionOf(recipe, 2)[0]).toMatchObject({ calories: 400, grams: 250, sodium: 200 });
  });

  it("logs portions with a clear name", () => {
    const meal = mealToLog(recipe, 1.5, "Dinner", new Date("2026-12-05T19:00:00Z"));
    expect(meal).toMatchObject({ description: "Biryani (1.5 portions)", meal_type: "dinner", calories: 750, logged_at: "2026-12-05T19:00:00.000Z" });
    expect(mealToLog({ ...recipe, kind: "meal", servings: 1 }, 1, "Lunch").description).toBe("Biryani");
  });

  it("saves a meal without ingredients as one item", () => {
    const saved = savedFromMeal({ id: "x", name: "Toast", category: "Breakfast", date: "", calories: 200, protein: 6, carbs: 30, fat: 5 });
    expect(saved).toMatchObject({ meal_type: "breakfast", servings: 1, ingredients: [{ name: "Toast", calories: 200 }] });
  });

  it("cleans ingredients from the database", () => {
    expect(ingredientsSchema.parse([{ name: "Egg", calories: "70", protein: 6, carbs: null, fat: 5 }, { name: "" }])).toEqual([
      { name: "Egg", portion: "", calories: 70, protein: 6, carbs: 0, fat: 5 },
    ]);
    expect(ingredientsSchema.parse([{ name: "Egg", portion: "1", calories: "70", protein: 6, carbs: 0, fat: 5 }])[0].calories).toBe(70);
    expect(ingredientsSchema.parse("nonsense")).toEqual([]);
  });
});
