import { describe, expect, it } from "vitest";

import { reportByRules, reportFromAi, safeTargets, weekStart, weekStats } from "@/lib/checkin";

const base = {
  meals: [] as { at: string; calories: number; protein: number }[],
  water: [] as { at: string; ml: number }[],
  weights: [] as { at: string; kg: number }[],
  activities: [] as { at: string; minutes: number; workout: boolean }[],
  targets: { calories: 2000, protein: 120, waterMl: 2500 },
  goal: "lose",
  offsetMinutes: -300,
};

describe("weekly check-in", () => {
  it("adds up days in the person's own time zone", () => {
    const stats = weekStats({
      ...base,
      // 20:00 UTC is already the next day at UTC+5.
      meals: [
        { at: "2026-11-30T08:00:00Z", calories: 600, protein: 30 },
        { at: "2026-11-30T20:00:00Z", calories: 900, protein: 40 },
        { at: "2026-12-01T09:00:00Z", calories: 1500, protein: 80 },
      ],
      weights: [{ at: "2026-12-03T06:00:00Z", kg: 79.4 }, { at: "2026-11-29T06:00:00Z", kg: 80 }],
      activities: [{ at: "2026-12-02T17:00:00Z", minutes: 45, workout: true }, { at: "2026-12-02T18:00:00Z", minutes: 30, workout: false }],
    });
    expect(stats).toMatchObject({ mealDays: 2, avgCalories: 1500, avgProtein: 75, workouts: 1, activeMinutes: 75, weightStart: 80, weightEnd: 79.4, loggedDays: 5 });
  });

  it("keeps target changes small, and only with enough logging", () => {
    const stats = weekStats({ ...base, meals: ["01", "02", "03", "04"].map((d) => ({ at: `2026-12-${d}T12:00:00Z`, calories: 2000, protein: 100 })) });
    expect(safeTargets(stats, { calories: 1500, protein: 200, waterMl: 2500 })).toEqual({ calories: 1800, protein: 132, waterMl: 2500 });
    expect(safeTargets(stats, { calories: 2000, protein: 120, waterMl: 2500 })).toBeNull();
    expect(safeTargets(weekStats(base), { calories: 1800, protein: 120, waterMl: 2500 })).toBeNull();
  });

  it("refuses target changes from the AI without enough meals logged", () => {
    const report = reportFromAi(
      { summary: "Fine week.", wins: ["Logged."], focus: [], changeTargets: true, calories: 1800, protein: 130, waterMl: 2600, reason: "Slow progress." },
      weekStats(base),
    );
    expect(report).toMatchObject({ summary: "Fine week.", targets: null, reason: "" });
    expect(reportFromAi({ wins: [] }, weekStats(base))).toBeNull();
  });

  it("still gives a check-in without the AI", () => {
    const report = reportByRules(weekStats(base));
    expect(report.byRules).toBe(true);
    expect(report.focus.length).toBeGreaterThan(0);
  });

  it("finds Monday of the week", () => {
    expect(weekStart(new Date(2026, 11, 6))).toBe("2026-11-30");
    expect(weekStart(new Date(2026, 10, 30))).toBe("2026-11-30");
  });
});
