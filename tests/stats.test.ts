import { describe, expect, it } from "vitest";

import {
  currentStreak,
  estimateCalories,
  estimateOneRepMax,
  kgToLb,
  lbToKg,
  round,
  suggestTargets,
} from "@/lib/stats";

const at = (day: number) => new Date(2026, 10, day, 12).toISOString();

describe("currentStreak", () => {
  const today = new Date(2026, 10, 29);

  it("counts back from today and ignores duplicates", () => {
    expect(currentStreak([at(29), at(29), at(28), at(27), at(25)], today)).toBe(3);
  });

  it("keeps yesterday's streak until today is over", () => {
    expect(currentStreak([at(28), at(27)], today)).toBe(2);
  });

  it("is zero after a missed day", () => {
    expect(currentStreak([at(27)], today)).toBe(0);
    expect(currentStreak([], today)).toBe(0);
  });
});

describe("weights", () => {
  it.each([45, 135, 225, 2.5])("round-trips %d lb through stored kg", (lb) => {
    expect(round(kgToLb(round(lbToKg(lb), 2)), 1)).toBe(lb);
  });

  it("estimates a one-rep max only where it is meaningful", () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(90, 10)).toBe(120);
    expect(estimateOneRepMax(50, 20)).toBeNull();
    expect(estimateOneRepMax(0, 10)).toBeNull();
  });

  it("estimates workout calories", () => {
    expect(estimateCalories(72, 60)).toBe(360);
  });
});

describe("suggestTargets", () => {
  const base = {
    sex: "male" as const,
    age: 30,
    heightCm: 180,
    weightKg: 80,
    activity: "moderate",
    goal: "maintain" as const,
  };

  it("matches the formula and adds up", () => {
    const result = suggestTargets(base)!;
    const energy = result.protein * 4 + result.carbs * 4 + result.fat * 9;

    expect(result.calories).toBe(2750);
    expect(Math.abs(energy - result.calories)).toBeLessThan(20);
  });

  it("never goes below the minimum", () => {
    const small = { ...base, sex: "female" as const, age: 80, heightCm: 145, weightKg: 40, activity: "sedentary", goal: "lose" as const };

    expect(suggestTargets(small)!.calories).toBe(1200);
  });

  it("declines minors and unusual values", () => {
    expect(suggestTargets({ ...base, age: 17 })).toBeNull();
    expect(suggestTargets({ ...base, weightKg: NaN })).toBeNull();
  });
});
