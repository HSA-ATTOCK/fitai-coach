import { describe, expect, it } from "vitest";

import {
  categoryForHour,
  imageType,
  NUTRIENTS,
  parsePhotoReply,
  photoResponseSchema,
  scaleToGrams,
  sumExtras,
} from "@/lib/meal-photo";

const roti = {
  name: "Roti",
  portion: "2 medium",
  grams: 80,
  calories: 240,
  protein: 8,
  carbs: 48,
  fat: 2.4,
  saturatedFat: 0.4,
  fiber: 6,
  sugar: 1,
  sodium: 300,
};
const reply = (items: unknown[], rest = {}) =>
  JSON.stringify({ isFood: true, foodName: "Lunch", items, ...rest });

describe("parsePhotoReply", () => {
  it("rounds the numbers and fills in what is optional", () => {
    const meal = parsePhotoReply(
      reply([{ ...roti, grams: 80.4, calories: 240.6, fat: 2.44, sodium: 300.5 }]),
    );
    expect(meal).toEqual({
      name: "Lunch",
      items: [{ ...roti, calories: 241, fat: 2.4, sodium: 301 }],
      confidence: "medium",
      notes: "",
    });
  });

  it("returns null when there is no food", () => {
    expect(parsePhotoReply('{"isFood":false}')).toBeNull();
  });

  it.each([
    ["nothing", ""],
    ["null", "null"],
    ["no foods", reply([])],
    ["a missing value", reply([{ ...roti, sugar: undefined }])],
    ["a negative value", reply([{ ...roti, protein: -1 }])],
    ["no weight", reply([{ ...roti, grams: 0 }])],
    ["an impossible value", reply([{ ...roti, calories: 9000 }])],
    ["too many foods", reply(Array(21).fill(roti))],
    ["no name", reply([roti], { foodName: " " })],
  ])("refuses %s", (_label, json) => {
    expect(() => parsePhotoReply(json)).toThrow();
  });

  it("asks for every nutrient, weight before nutrition", () => {
    const { required, propertyOrdering } =
      photoResponseSchema.properties.items.items;
    expect(required).toEqual(Object.keys(roti));
    expect(propertyOrdering.indexOf("grams")).toBeLessThan(
      propertyOrdering.indexOf("calories"),
    );
  });
});

describe("imageType", () => {
  const bytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

  it("knows the three formats by their first bytes", () => {
    expect(imageType(bytes("\xff\xd8\xff\xe0"))).toBe("image/jpeg");
    expect(imageType(bytes("\x89PNG\r\n\x1a\n...."))).toBe("image/png");
    expect(imageType(bytes("RIFF....WEBPVP8 "))).toBe("image/webp");
  });

  it.each(["", "<svg>", "GIF89a", "RIFF....WAVE", "%PDF-1.7"])(
    "refuses %j",
    (text) => expect(imageType(bytes(text))).toBeNull(),
  );
});

describe("scaleToGrams", () => {
  it("keeps nutrition in proportion and the description as it was", () => {
    expect(scaleToGrams(roti, 40)).toEqual({
      ...roti,
      grams: 40,
      calories: 120,
      protein: 4,
      carbs: 24,
      fat: 1.2,
      saturatedFat: 0.2,
      fiber: 3,
      sugar: 0.5,
      sodium: 150,
    });
  });

  it("does not invent values that are missing, or go over the limits", () => {
    const plain = { name: "x", portion: "1", grams: 10, calories: 900, protein: 0, carbs: 0, fat: 0 };
    const big = scaleToGrams(plain, 5000);
    expect(big.calories).toBe(5000);
    expect("fiber" in big).toBe(false);
    expect(scaleToGrams({ ...plain, grams: undefined }, 50)).toEqual({ ...plain, grams: 50 });
  });
});

describe("sumExtras", () => {
  it("adds what is known and leaves out the rest", () => {
    const { fiber, name, portion, calories, protein, carbs, fat } = roti;
    const some = { name, portion, calories, protein, carbs, fat };
    expect(sumExtras([some])).toEqual([]);
    expect(sumExtras([some, { ...some, fiber }, { ...some, fiber: 0.14 }])).toMatchObject([
      { field: "fiber", value: 6.1 },
    ]);
    expect(sumExtras([roti])).toHaveLength(NUTRIENTS.length - 4);
  });
});

describe("categoryForHour", () => {
  it.each([
    [3, "Snack"],
    [8, "Breakfast"],
    [13, "Lunch"],
    [17, "Snack"],
    [20, "Dinner"],
    [23, "Snack"],
  ])("%i o'clock is %s", (hour, category) => {
    expect(categoryForHour(hour)).toBe(category);
  });
});
