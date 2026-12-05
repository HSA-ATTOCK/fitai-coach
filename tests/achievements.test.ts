import { describe, expect, it } from "vitest";

import {
  badges,
  describeRecord,
  longestStreak,
  newRecords,
  personalRecords,
  waterGoalDays,
  type DoneSet,
  type History,
} from "@/lib/achievements";

const set = (exercise: string, weightKg: number, reps: number, date: string): DoneSet => ({
  exercise,
  weightKg,
  reps,
  date,
});

describe("personal records", () => {
  it("keeps the heaviest weight, then the most reps with it", () => {
    const records = personalRecords([
      set("Bench Press", 40, 10, "2026-11-01"),
      set("Bench Press", 50, 5, "2026-11-08"),
      set("Bench Press", 50, 6, "2026-11-15"),
      set("Bench Press", 45, 12, "2026-11-22"),
    ]);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ kind: "weight", value: 50, reps: 6, date: "2026-11-15" });
    expect(records[0].oneRepMax).toBeCloseTo(60);
    expect(describeRecord(records[0], (kg) => `${kg} kg`)).toBe("50 kg × 6");
  });

  it("counts reps for bodyweight and seconds for holds", () => {
    const records = personalRecords([
      set("Push-ups", 0, 20, "2026-11-01"),
      set("Push-ups", 0, 25, "2026-11-02"),
      set("Plank", 0, 90, "2026-11-03"),
      set("Plank", 0, 60, "2026-11-04"),
    ]);
    expect(records.map((record) => [record.exercise, record.kind, record.value])).toEqual([
      ["Plank", "seconds", 90],
      ["Push-ups", "reps", 25],
    ]);
  });

  it("finds new records, but not a first try", () => {
    const before = [set("Squat", 60, 5, "2026-11-01")];
    const now = [set("Squat", 65, 5, "2026-11-08"), set("Lunges", 10, 10, "2026-11-08")];
    expect(newRecords(before, now).map((record) => record.exercise)).toEqual(["Squat"]);
    expect(newRecords(before, [set("Squat", 60, 5, "2026-11-08")])).toEqual([]);
  });
});

describe("badges", () => {
  const history = (change: Partial<History> = {}): History => ({
    logged: [],
    workouts: [],
    meals: [],
    weights: [],
    water: [],
    waterGoalMl: 2000,
    records: 0,
    ...change,
  });

  it("counts the longest run of days, whatever the time of day", () => {
    expect(longestStreak(["2026-11-01T08:00", "2026-11-02T22:00", "2026-11-03T07:00", "2026-11-05T09:00"])).toBe(3);
    expect(longestStreak([])).toBe(0);
  });

  it("adds water per day before comparing with the goal", () => {
    expect(
      waterGoalDays(
        [
          { ml: 1500, at: "2026-11-01T08:00" },
          { ml: 600, at: "2026-11-01T18:00" },
          { ml: 2500, at: "2026-11-02T09:00" },
          { ml: 500, at: "2026-11-03T09:00" },
        ],
        2000,
      ),
    ).toBe(2);
  });

  it("shows earned badges and the next one of each kind", () => {
    const list = badges(
      history({ workouts: Array(12).fill("2026-11-01"), logged: ["2026-11-01T09:00", "2026-11-02T09:00", "2026-11-03T09:00"] }),
      new Date("2026-11-03T12:00"),
    );
    const workouts = list.filter((badge) => badge.id.startsWith("workouts"));
    expect(workouts.map((badge) => [badge.title, badge.earned, badge.progress])).toEqual([
      ["First workout", true, 1],
      ["10 workouts", true, 10],
      ["50 workouts", false, 12],
    ]);
    expect(list.find((badge) => badge.id === "streak-3")?.earned).toBe(true);
    expect(list.find((badge) => badge.id === "meals-1")).toMatchObject({ earned: false, progress: 0 });
  });
});
