import { describe, expect, it } from "vitest";

import { progress } from "@/lib/workout/progression";

const sets = (...list: [number, number][]) => list.map(([reps, weight_kg]) => ({ reps, weight_kg }));
const base = { target: { reps: 10, sets: 3 }, timed: false, lower: false, incrementKg: 2.5 };

describe("progress with weights", () => {
  it("adds one step after every rep was done", () => {
    expect(progress({ ...base, history: [sets([10, 40], [10, 40], [11, 40])] })).toEqual({ weight: 42.5, reps: 10, change: "up", why: "hit" });
  });
  it("adds two steps for legs", () => {
    expect(progress({ ...base, lower: true, history: [sets([10, 60], [10, 60], [10, 60])] })?.weight).toBe(65);
  });
  it("needs every planned set, at the top weight", () => {
    expect(progress({ ...base, history: [sets([10, 40], [10, 40])] })?.change).toBe("same");
    expect(progress({ ...base, history: [sets([10, 40], [10, 37.5], [10, 40])] })?.change).toBe("same");
  });
  it("keeps the weight after a near miss", () => {
    expect(progress({ ...base, history: [sets([10, 40], [9, 40], [8, 40])] })).toEqual({ weight: 40, reps: 10, change: "same", why: "again" });
  });
  it("eases off after a hard session", () => {
    expect(progress({ ...base, history: [sets([6, 40], [5, 40], [5, 40])] })).toEqual({ weight: 35, reps: 10, change: "down", why: "far-short" });
  });
  it("eases off after two misses in a row at the same weight", () => {
    const result = progress({ ...base, history: [sets([10, 50], [9, 50], [8, 50]), sets([10, 50], [8, 50], [8, 50])] });
    expect(result).toEqual({ weight: 45, reps: 10, change: "down", why: "missed-twice" });
  });
  it("does not count a miss at another weight", () => {
    expect(progress({ ...base, history: [sets([10, 50], [9, 50], [8, 50]), sets([10, 47.5], [8, 47.5], [8, 47.5])] })?.change).toBe("same");
  });
  it("works in pounds", () => {
    const lb = 0.45359237;
    const result = progress({ ...base, incrementKg: 5 * lb, history: [sets([10, 45 * lb], [10, 45 * lb], [10, 45 * lb])] });
    expect(Math.round(result!.weight / lb)).toBe(50);
    const lighter = progress({ ...base, incrementKg: 5 * lb, history: [sets([4, 100 * lb], [4, 100 * lb], [4, 100 * lb])] });
    expect(Math.round(lighter!.weight / lb)).toBe(90);
  });
  it("never goes below one step", () => {
    expect(progress({ ...base, history: [sets([2, 2.5], [2, 2.5], [2, 2.5])] })?.weight).toBe(2.5);
  });
});

describe("progress without weights", () => {
  it("adds reps after a full session", () => {
    expect(progress({ ...base, history: [sets([10, 0], [12, 0], [11, 0])] })).toEqual({ weight: 0, reps: 11, change: "up", why: "hit" });
    expect(progress({ ...base, target: { reps: 15, sets: 3 }, history: [sets([16, 0], [16, 0], [17, 0])] })?.reps).toBe(18);
  });
  it("drops to what was done when it was far too many", () => {
    expect(progress({ ...base, history: [sets([5, 0], [4, 0], [4, 0])] })).toEqual({ weight: 0, reps: 4, change: "down", why: "far-short" });
  });
  it("adds seconds to timed exercises", () => {
    expect(progress({ ...base, timed: true, target: { reps: 30, sets: 3 }, history: [sets([30, 0], [35, 0], [30, 0])] })?.reps).toBe(35);
    expect(progress({ ...base, timed: true, target: { reps: 60, sets: 2 }, history: [sets([60, 0], [60, 0])] })?.reps).toBe(70);
    expect(progress({ ...base, timed: true, target: { reps: 60, sets: 2 }, history: [sets([20, 0], [25, 0])] })).toMatchObject({ reps: 25, change: "down" });
  });
  it("needs a previous session", () => {
    expect(progress({ ...base, history: [] })).toBeNull();
    expect(progress({ ...base, history: [[]] })).toBeNull();
  });
});
