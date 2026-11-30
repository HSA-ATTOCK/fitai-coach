import { describe, expect, it } from "vitest";

import { blendPose, buildBody, hasMotion, motionPath } from "@/lib/workout/body";
import { EXERCISES } from "@/lib/workout/exercises";
import { buildSkeleton, type Point } from "@/lib/workout/figure";
import { guideFor } from "@/lib/workout/guide";
import { AREAS, focusOf } from "@/lib/workout/muscles";

const byName = (name: string) => EXERCISES.find((item) => item.name === name)!;
const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("focus areas", () => {
  it.each(EXERCISES.map((item) => [item.name, item] as const))(
    "%s has some, and none twice",
    (_name, exercise) => {
      const { main, helping } = focusOf(exercise);
      expect(main.length).toBeGreaterThan(0);
      expect(new Set([...main, ...helping]).size).toBe(main.length + helping.length);
      for (const area of [...main, ...helping]) expect(AREAS[area]).toBeTruthy();
    },
  );

  it.each([
    ["Bench Press", ["chest"], ["triceps", "frontDelts"]],
    ["Reverse Fly", ["rearDelts"], ["midBack", "traps"]],
    ["Lateral Raises", ["sideDelts"], ["traps", "frontDelts"]],
    ["Romanian Deadlift", ["hamstrings"], ["glutes", "lowerBack"]],
    ["Fire Hydrants", ["outerHips"], ["glutes"]],
    ["Leg Raises", ["abs"], ["hipFlexors", "obliques"]],
    ["Swimming", ["lats", "frontDelts", "chest"], ["abs", "hamstrings", "lowerBack"]],
    ["Seated Forward Fold", ["hamstrings"], []],
  ])("%s", (name, main, helping) => {
    expect(focusOf(byName(name))).toEqual({ main, helping });
  });
});

describe("instructions", () => {
  it.each(EXERCISES.map((item) => [item.name, item] as const))(
    "%s has its own kind, in short sentences",
    (_name, exercise) => {
      const guide = guideFor(exercise);
      // The text for exercises that fit no kind.
      expect(guide.steps[2]).not.toBe("Come back with control.");
      for (const text of [...guide.steps, guide.breathing, guide.mistake, guide.easier]) {
        expect(text).toMatch(/^[A-Z].*\.$/);
        expect(text.length).toBeLessThan(120);
      }
    },
  );

  it.each([
    ["Leg Press", "plate"],
    ["Leg Press Calf Raise", "heels"],
    ["Hip Thrust", "lift your hips"],
    ["Glute Bridge Hold", "lift your hips"],
    ["Reverse Fly", "shoulder blades"],
    ["Chest Fly", "hugging"],
    ["Diamond Push-ups", "Lower your chest"],
    ["Bulgarian Split Squat", "bent knee"],
    ["Medicine Ball Slam", "Throw"],
  ])("%s talks about: %s", (name, words) => {
    expect(guideFor(byName(name)).steps.join(" ")).toContain(words);
  });
});

describe("pictures", () => {
  it.each(EXERCISES.map((item) => [item.name, item] as const))(
    "%s is drawn whole at every moment, with its focus visible",
    (_name, exercise) => {
      const { figure } = exercise;
      const focus = focusOf(exercise);

      for (const t of [0, 0.3, 0.5, 0.7, 1]) {
        const pose = blendPose(figure.start, figure.finish, t, figure.view);
        const shapes = buildBody(figure, pose, focus);
        for (const { d } of shapes) expect(d).not.toMatch(/NaN|Infinity|undefined/);
        expect(shapes.some(({ kind }) => kind === "main")).toBe(true);
      }
      expect(JSON.stringify(motionPath(figure) ?? [])).not.toContain("null");
    },
  );

  it("moves without jumps", () => {
    for (const { name, figure } of EXERCISES) {
      if (!hasMotion(figure)) continue;
      let before: Point[] | null = null;

      for (let i = 0; i <= 20; i++) {
        const s = buildSkeleton(
          figure.view,
          blendPose(figure.start, figure.finish, i / 20, figure.view),
        );
        const now = [s.hip, s.shoulder, ...s.arms.map((arm) => arm[2]), ...s.legs.map((leg) => leg[2])];
        if (before) {
          now.forEach((point, k) =>
            expect(gap(point, before![k]), `${name} at ${i}`).toBeLessThan(14),
          );
        }
        before = now;
      }
    }
  });

  it("keeps the hands on the bar and swings the shin", () => {
    for (const name of ["Pull-ups", "Push-ups"]) {
      const { figure } = byName(name);
      const hands = [0, 0.5, 1].map(
        (t) => buildSkeleton(figure.view, blendPose(figure.start, figure.finish, t, figure.view)).arms[0][2],
      );
      expect(gap(hands[0], hands[1]), name).toBeLessThan(5);
    }
    const { figure } = byName("Leg Extension");
    const knees = [0, 0.5, 1].map(
      (t) => buildSkeleton(figure.view, blendPose(figure.start, figure.finish, t, figure.view)).legs[0][1],
    );
    expect(gap(knees[0], knees[1])).toBeLessThan(9);
  });
});
