import { describe, expect, it } from "vitest";

import {
  categoryForHour,
  imageType,
  likelyGrams,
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

// What the AI sends: a range for the weight, and nutrition per 100 g.
const { grams: _grams, ...rest } = roti;
void _grams;
const sent = {
  ...rest,
  size: "16 cm round, 0.3 cm high",
  gramsLow: 64,
  gramsHigh: 100,
  calories: 300,
  protein: 10,
  carbs: 60,
  fat: 3,
  saturatedFat: 0.5,
  fiber: 7.5,
  sugar: 1.25,
  sodium: 375,
};

describe("parsePhotoReply", () => {
  it("chooses the weight and works out the nutrition from it", () => {
    expect(parsePhotoReply(reply([sent]))).toEqual({
      name: "Lunch",
      items: [{ item: roti, range: [64, 100] }],
      confidence: "medium",
      notes: "",
    });
  });

  it("accepts a range the wrong way round, and an exact weight", () => {
    const swapped = { ...sent, gramsLow: 100, gramsHigh: 64 };
    const exact = { ...sent, gramsLow: 100, gramsHigh: 100 };
    const meal = parsePhotoReply(reply([swapped, exact]));
    expect(meal?.items[0]).toEqual({ item: roti, range: [64, 100] });
    expect(meal?.items[1].item).toMatchObject({ grams: 100, calories: 300 });
  });

  it("returns null when there is no food", () => {
    expect(parsePhotoReply('{"isFood":false}')).toBeNull();
  });

  it.each([
    ["nothing", ""],
    ["null", "null"],
    ["no foods", reply([])],
    ["a missing value", reply([{ ...sent, sugar: undefined }])],
    ["a negative value", reply([{ ...sent, protein: -1 }])],
    ["no weight", reply([{ ...sent, gramsLow: 0 }])],
    ["more than fat can have per 100 g", reply([{ ...sent, calories: 950 }])],
    ["too many foods", reply(Array(21).fill(sent))],
    ["no name", reply([sent], { foodName: " " })],
  ])("refuses %s", (_label, json) => {
    expect(() => parsePhotoReply(json)).toThrow();
  });

  it("asks for every value, the size and weight before nutrition", () => {
    const { required, propertyOrdering } =
      photoResponseSchema.properties.items.items;
    expect([...required].sort()).toEqual(Object.keys(sent).sort());
    expect(propertyOrdering.slice(2, 6)).toEqual([
      "size",
      "gramsLow",
      "gramsHigh",
      "calories",
    ]);
    expect(photoResponseSchema.propertyOrdering).toEqual(
      Object.keys(photoResponseSchema.properties),
    );
  });
});

describe("likelyGrams", () => {
  it.each([
    [100, 100, 100],
    [64, 100, 80],
    [100, 400, 200],
    [0.2, 0.4, 1],
  ])("%d to %d g is %d g", (low, high, grams) => {
    expect(likelyGrams(low, high)).toBe(grams);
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
