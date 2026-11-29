import { describe, expect, it } from "vitest";

import { sumIngredients } from "@/lib/nutrition";
import { createRateLimiter } from "@/lib/rate-limit";
import { safePath } from "@/lib/safe-path";

describe("safePath", () => {
  it("keeps internal paths", () => {
    expect(safePath("/exercise/build?category=back", "/x")).toBe(
      "/exercise/build?category=back",
    );
  });

  it.each([
    null,
    "",
    "dashboard",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/.//evil.example",
    "https://evil.example",
    "javascript:alert(1)",
  ])("rejects %j", (value) => {
    expect(safePath(value, "/dashboard")).toBe("/dashboard");
  });
});

describe("createRateLimiter", () => {
  it("limits each key and recovers after the window", () => {
    const check = createRateLimiter(2, 1000);

    expect(check("a", 0).ok).toBe(true);
    expect(check("a", 100).ok).toBe(true);
    expect(check("a", 200)).toEqual({ ok: false, retryAfterMs: 800 });
    expect(check("b", 200).ok).toBe(true);
    expect(check("a", 1001).ok).toBe(true);
  });
});

describe("sumIngredients", () => {
  it("adds and rounds", () => {
    const item = { name: "x", portion: "1", calories: 100.4, protein: 0.1, carbs: 0.2, fat: 1 };

    expect(sumIngredients([item, { ...item, protein: 0.2 }])).toEqual({
      calories: 201,
      protein: 0.3,
      carbs: 0.4,
      fat: 2,
    });
  });
});
