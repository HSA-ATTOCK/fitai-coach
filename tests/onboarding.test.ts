import { describe, expect, it } from "vitest";

import { isSetupComplete, targetWeightProblem } from "@/lib/onboarding";
import { formulaTargets } from "@/lib/stats";

const profile = { age: 30, height_cm: 175, weight_kg: 70, daily_calories: 2100 };

describe("isSetupComplete", () => {
  it("follows the setup record first", () => {
    expect(isSetupComplete(null, "completed")).toBe(true);
    expect(isSetupComplete(profile, "in_progress")).toBe(false);
  });

  it("accepts a filled-in profile from before setup existed", () => {
    expect(isSetupComplete(profile, null)).toBe(true);
    expect(isSetupComplete({ ...profile, weight_kg: null }, null)).toBe(false);
    expect(isSetupComplete(null, undefined)).toBe(false);
  });
});

describe("targetWeightProblem", () => {
  const base = { weightKg: 70, heightCm: 175 };

  it("accepts sensible targets", () => {
    expect(targetWeightProblem({ ...base, goal: "lose", targetWeightKg: 65 })).toBeNull();
    expect(targetWeightProblem({ ...base, goal: "gain", targetWeightKg: 75 })).toBeNull();
    expect(targetWeightProblem({ ...base, goal: "maintain", targetWeightKg: 70 })).toBeNull();
  });

  it("rejects the wrong direction and unhealthy targets", () => {
    expect(targetWeightProblem({ ...base, goal: "lose", targetWeightKg: 70 })).toBeTruthy();
    expect(targetWeightProblem({ ...base, goal: "lose", targetWeightKg: 50 })).toBeTruthy();
    expect(targetWeightProblem({ ...base, goal: "gain", targetWeightKg: 69 })).toBeTruthy();
  });
});

describe("formulaTargets", () => {
  const sexes = ["male", "female", "prefer_not_to_say"] as const;
  const activities = ["Sedentary", "Lightly active", "Moderately active", "Very active"];

  // Every answer setup accepts must produce targets the server accepts.
  it("always stays within the setup limits", () => {
    for (const sex of sexes)
      for (const age of [18, 40, 100])
        for (const heightCm of [100, 175, 250])
          for (const weightKg of [30, 70, 300])
            for (const goal of ["lose", "maintain", "gain"] as const)
              for (const activity of activities)
                for (const workoutDays of [0, 7]) {
                  const t = formulaTargets({ sex, age, heightCm, weightKg, goal, activity, workoutDays });
                  const energy = t.protein * 4 + t.carbs * 4 + t.fat * 9;

                  expect(t.calories).toBeGreaterThanOrEqual(1200);
                  expect(t.calories).toBeLessThanOrEqual(5000);
                  expect(t.protein).toBeGreaterThanOrEqual(20);
                  expect(t.protein).toBeLessThanOrEqual(Math.min(400, weightKg * 2.5));
                  expect(t.fat).toBeGreaterThanOrEqual(20);
                  expect(t.fat).toBeLessThanOrEqual(Math.min(250, weightKg * 2));
                  expect(t.carbs).toBeGreaterThanOrEqual(0);
                  expect(t.carbs).toBeLessThanOrEqual(800);
                  expect(t.water).toBeGreaterThanOrEqual(1500);
                  expect(t.water).toBeLessThanOrEqual(6000);
                  expect(energy).toBeGreaterThanOrEqual(t.calories * 0.65);
                  expect(energy).toBeLessThanOrEqual(t.calories * 1.25);
                }
  });

  it("uses the average when sex is not given", () => {
    const base = { age: 30, heightCm: 175, weightKg: 70, goal: "maintain" as const, activity: "Sedentary", workoutDays: 0 };
    const of = (sex: (typeof sexes)[number]) => formulaTargets({ ...base, sex }).calories;

    expect(of("prefer_not_to_say")).toBeGreaterThan(of("female"));
    expect(of("prefer_not_to_say")).toBeLessThan(of("male"));
  });
});
