import { describe, expect, it } from "vitest";

import {
  CATEGORIES,
  EXERCISES,
  TEMPLATES,
  exerciseById,
} from "@/lib/workout/exercises";
import { MORE_EXERCISES } from "@/lib/workout/more-exercises";
import { buildSkeleton } from "@/lib/workout/figure";
import {
  completeSet,
  nextSet,
  planEntry,
  planFromDraft,
  toDraftExercise,
  workoutMinutes,
  workoutTotals,
  type WorkoutDraft,
} from "@/lib/workout/store";

function draft(): WorkoutDraft {
  const exercises = ["Bench Press", "Plank"].map((name) =>
    toDraftExercise({ ...planEntry(name), sets: 2 }),
  );

  return {
    name: "Test",
    startedAt: 0,
    updatedAt: 0,
    fromPlan: false,
    currentId: exercises[0].id,
    rest: null,
    exercises,
  };
}

describe("exercise library", () => {
  it("has unique ids and at least one exercise per category", () => {
    expect(new Set(EXERCISES.map((item) => item.id)).size).toBe(
      EXERCISES.length,
    );
    for (const category of CATEGORIES) {
      expect(EXERCISES.some((item) => item.category === category.id)).toBe(true);
    }
  });

  it("keeps hands and feet within reach", () => {
    for (const { name, figure } of MORE_EXERCISES) {
      for (const pose of [figure.start, figure.finish]) {
        for (const hand of [pose.hand, pose.hand2]) {
          if (hand) expect(Math.hypot(...hand), `${name} hand`).toBeLessThan(28.5);
        }
        for (const foot of [pose.foot, pose.foot2]) {
          if (!foot || figure.view === "front") continue;
          expect(
            Math.hypot(foot[0] - pose.hip[0], foot[1] - pose.hip[1]),
            `${name} foot`,
          ).toBeLessThan(40);
        }
      }
    }
  });

  it("only uses known exercises in templates", () => {
    for (const id of TEMPLATES.flatMap((template) => template.exercises)) {
      expect(exerciseById(id), id).toBeDefined();
    }
  });

  it.each(EXERCISES.map((item) => [item.name, item] as const))(
    "draws %s inside the canvas",
    (_name, { figure }) => {
      for (const pose of [figure.start, figure.finish]) {
        const body = buildSkeleton(figure.view, pose);
        const points = [body.head, ...body.torso, ...body.arms.flat(), ...body.legs.flat(), ...body.farArms.flat(), ...body.farLegs.flat()];

        for (const [x, y] of points) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(120);
          expect(y).toBeGreaterThanOrEqual(-14);
          expect(y).toBeLessThanOrEqual(98);
        }
      }
    },
  );
});

describe("live workout", () => {
  it("rests after a set and carries the weight forward", () => {
    const start = draft();
    const [bench] = start.exercises;
    bench.sets[0].weight_kg = 60;

    const after = completeSet(start, bench.id, bench.sets[0].id, 1000);

    expect(after.rest).toEqual({ total: 120, endsAt: 121000, paused: null });
    expect(after.exercises[0].sets[1].weight_kg).toBe(60);
    expect(nextSet(after)?.setIndex).toBe(1);
  });

  it("moves to the next exercise and stops resting at the end", () => {
    let value = draft();

    for (let i = 0; i < 3; i += 1) {
      const next = nextSet(value);
      value = completeSet(value, next!.exercise.id, next!.set.id, 0);
    }
    expect(value.currentId).toBe(value.exercises[1].id);

    const last = nextSet(value);
    value = completeSet(value, last!.exercise.id, last!.set.id, 0);
    expect(nextSet(value)).toBeNull();
    expect(value.rest).toBeNull();
  });

  it("leaves timed sets out of lifted volume", () => {
    const value = draft();
    for (const set of value.exercises.flatMap((item) => item.sets)) {
      Object.assign(set, { completed: true, weight_kg: 10, reps: 8 });
    }

    expect(workoutTotals(value.exercises)).toEqual({
      sets: 4,
      completed: 4,
      volume: 160,
    });
  });

  it("does not count hours left idle, and stays within a day", () => {
    const minute = 60000;
    const value = { ...draft(), updatedAt: 40 * minute };

    expect(workoutMinutes(value, 50 * minute)).toBe(50);
    expect(workoutMinutes(value, 600 * minute)).toBe(40);
    expect(workoutMinutes(value, 0)).toBe(1);
  });

  it("turns a workout back into a plan", () => {
    const value = draft();
    value.exercises[0].sets[1].weight_kg = 70;

    expect(planFromDraft(value.exercises)[0]).toMatchObject({
      exercise_name: "Bench Press",
      sets: 2,
      weight_kg: 70,
    });
  });
});
