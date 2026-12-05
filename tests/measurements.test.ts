import { describe, expect, it } from "vitest";

import { changes, fromCm, photosOf, readLength, toCm, type Measurement } from "@/lib/measurements";

const entry = (id: string, date: string, change: Partial<Measurement>): Measurement => ({
  id,
  measured_at: date,
  weight_kg: null,
  waist_cm: null,
  chest_cm: null,
  hips_cm: null,
  arm_cm: null,
  thigh_cm: null,
  neck_cm: null,
  body_fat_pct: null,
  notes: null,
  photos: [],
  ...change,
});

describe("measurements", () => {
  it("converts inches and checks sensible ranges", () => {
    expect(toCm(32, true)).toBe(81.3);
    expect(fromCm(81.3, true)).toBe(32);
    expect(readLength("", "Waist", false, 30, 250)).toBeNull();
    expect(readLength("82,5", "Waist", false, 30, 250)).toBe(82.5);
    expect(() => readLength("5", "Waist", false, 30, 250)).toThrow("Waist: enter between 30 and 250 cm.");
    expect(() => readLength("abc", "Waist", true, 30, 250)).toThrow("enter a number");
  });

  it("shows the change since the first entry with each measurement", () => {
    const list = [
      entry("b", "2026-11-20", { waist_cm: 84, weight_kg: 80 }),
      entry("a", "2026-11-01", { waist_cm: 88 }),
      entry("c", "2026-12-01", { waist_cm: 82.5, chest_cm: 100 }),
    ];
    expect(changes(list)).toEqual([
      { field: "weight_kg", latest: 80, change: null, since: "2026-11-20" },
      { field: "waist_cm", latest: 82.5, change: -5.5, since: "2026-11-01" },
      { field: "chest_cm", latest: 100, change: null, since: "2026-12-01" },
    ]);
  });

  it("finds the photos of one pose, oldest first", () => {
    const list = [
      entry("b", "2026-11-20", { photos: [{ pose: "front", path: "u/b/front.jpg" }] }),
      entry("a", "2026-11-01", { photos: [{ pose: "side", path: "u/a/side.jpg" }, { pose: "front", path: "u/a/front.jpg" }] }),
    ];
    expect(photosOf(list, "front").map(({ photo }) => photo.path)).toEqual(["u/a/front.jpg", "u/b/front.jpg"]);
    expect(photosOf(list, "back")).toEqual([]);
  });
});
