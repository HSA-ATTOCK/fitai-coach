import { describe, expect, it } from "vitest";

import { nutritionFor, productFromOff, productUrl, validBarcode } from "@/lib/barcode";

const off = (nutriments: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  status: 1,
  code: "4006381333931",
  product: { product_name: "Oat biscuits", brands: "Brand A, Brand B", nutriments, ...extra },
});

const label = {
  "energy-kcal_100g": 450,
  proteins_100g: 8,
  carbohydrates_100g: 62,
  fat_100g: 18.5,
  "saturated-fat_100g": 7,
  sugars_100g: 22,
  fiber_100g: 4,
  sodium_100g: 0.4,
};

describe("validBarcode", () => {
  it("accepts real codes", () => {
    expect(validBarcode("4006381333931")).toBe(true); // EAN-13
    expect(validBarcode("96385074")).toBe(true); // EAN-8
    expect(validBarcode("036000291452")).toBe(true); // UPC-A
  });

  it("refuses wrong check digits, lengths and letters", () => {
    expect(validBarcode("4006381333932")).toBe(false);
    expect(validBarcode("12345")).toBe(false);
    expect(validBarcode("40063813339a1")).toBe(false);
    expect(validBarcode("")).toBe(false);
  });
});

describe("productFromOff", () => {
  it("reads the label per 100 g", () => {
    const product = productFromOff(off(label, { serving_quantity: "30", serving_size: "3 biscuits (30 g)" }))!;
    expect(product.name).toBe("Oat biscuits");
    expect(product.brand).toBe("Brand A");
    expect(product.servingGrams).toBe(30);
    expect(product.servingLabel).toBe("3 biscuits (30 g)");
    expect(product.per100).toMatchObject({ calories: 450, protein: 8, carbs: 62, fat: 18.5, sodium: 400 });
  });

  it("works out kcal from kJ and sodium from salt", () => {
    const product = productFromOff(off({ energy_100g: 1883, proteins_100g: 8, carbohydrates_100g: 62, fat_100g: 18, salt_100g: 1 }))!;
    expect(product.per100.calories).toBe(450);
    expect(product.per100.sodium).toBe(400);
  });

  it("accepts numbers written with a comma", () => {
    expect(productFromOff(off({ ...label, fat_100g: "18,5" }))!.per100.fat).toBe(18.5);
  });

  it("returns null when the product is missing or has no label", () => {
    expect(productFromOff({ status: 0 })).toBeNull();
    expect(productFromOff(null)).toBeNull();
    expect(productFromOff(off({ "energy-kcal_100g": 450 }))).toBeNull();
    expect(productFromOff(off({ ...label, "energy-kcal_100g": 4500 }))).toBeNull();
  });

  it("ignores odd servings and non-https pictures", () => {
    const product = productFromOff(off(label, { serving_quantity: 5000, image_front_small_url: "http://x/y.jpg" }))!;
    expect(product.servingGrams).toBeNull();
    expect(product.image).toBeNull();
  });

  it("gives a name even when the database has none", () => {
    expect(productFromOff({ status: 1, product: { nutriments: label } })!.name).toBe("Packaged food");
  });
});

describe("nutritionFor", () => {
  it("scales the label to the grams eaten", () => {
    const item = nutritionFor(productFromOff(off(label))!, 30);
    expect(item).toMatchObject({ name: "Brand A Oat biscuits", grams: 30, portion: "30 g", calories: 135, protein: 2.4, carbs: 18.6, fat: 5.6, sugar: 6.6, sodium: 120 });
  });
});

describe("productUrl", () => {
  it("asks Open Food Facts only for the fields used", () => {
    expect(productUrl("96385074")).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/96385074\.json\?fields=/);
  });
});
