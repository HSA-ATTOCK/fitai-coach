import { describe, expect, it } from "vitest";

import { buildReply, responseSchema } from "@/lib/chat/reply";
import { EXERCISES, exerciseByName, inGroup } from "@/lib/workout/exercises";
import { atHome, homeGear } from "@/lib/workout/home";
import { focusOf } from "@/lib/workout/muscles";
import {
  alternativesFor,
  difficulty,
  planByRules,
  poolFor,
  programFromAi,
  replaceExercise,
  savedPlans,
  type PlanRequest,
} from "@/lib/workout/plan-rules";

const base: PlanRequest = {
  days: 3,
  minutes: 45,
  place: "home",
  gear: [],
  level: "beginner",
  goal: "maintain",
  focus: "",
  avoid: "",
};
const byName = (name: string) => exerciseByName(name)!;

describe("home workouts", () => {
  it("holds every exercise that needs no gym", () => {
    const home = EXERCISES.filter((exercise) => inGroup(exercise, "home"));
    expect(home.length).toBeGreaterThan(150);
    expect(home.map((exercise) => exercise.name)).toEqual(
      expect.arrayContaining(["Push-ups", "Bodyweight Squat", "Goblet Squat", "Band Row", "Plank", "Cat-Cow"]),
    );
  });

  it.each([
    ["Barbell Squat", null],
    ["Lat Pulldown", null],
    ["Leg Press", null],
    ["Dumbbell Chest Press", null],
    ["Chest Dips", null],
    ["Pull-ups", "Bar"],
    ["Jump Rope", "Rope"],
    ["Push-ups", "none"],
    ["Goblet Squat", "Dumbbell"],
    ["Band Row", "Band"],
  ])("%s needs %s", (name, gear) => {
    expect(homeGear(byName(name))).toBe(gear);
  });

  it("only uses equipment that the person has", () => {
    expect(atHome(byName("Goblet Squat"), [])).toBe(false);
    expect(atHome(byName("Goblet Squat"), ["Dumbbell"])).toBe(true);
    expect(atHome(byName("Push-ups"), [])).toBe(true);
  });
});

const requests: PlanRequest[] = [];
for (const days of [1, 2, 3, 4, 5, 6, 7])
  for (const place of ["home", "gym"] as const)
    for (const level of ["beginner", "advanced"] as const)
      for (const goal of ["lose", "gain"] as const)
        for (const gear of [[], ["Dumbbell", "Band"]] as PlanRequest["gear"][])
          requests.push({ ...base, days, place, level, goal, gear, minutes: days % 2 ? 30 : 75 });

describe("plans made by the rules", () => {
  it.each(requests.map((request) => [JSON.stringify(request), request] as const))(
    "%s",
    (_label, request) => {
      const plan = planByRules(request);
      const allowed = new Set(poolFor(request).map((exercise) => exercise.name));

      expect(plan.days).toHaveLength(request.days);
      for (const day of plan.days) {
        const names = day.exercises.map((entry) => entry.exercise_name);
        expect(names.length).toBeGreaterThanOrEqual(2);
        expect(names.length).toBeLessThanOrEqual(9);
        expect(new Set(names).size).toBe(names.length);
        for (const name of names) expect(allowed.has(name), name).toBe(true);
        for (const entry of day.exercises) {
          expect(entry.sets).toBeGreaterThan(0);
          expect(entry.reps).toBeGreaterThan(0);
        }
      }
    },
  );

  it("gives beginners only easy and medium exercises", () => {
    for (const day of planByRules({ ...base, place: "gym", days: 6 }).days) {
      for (const entry of day.exercises) expect(difficulty(byName(entry.exercise_name))).toBe(0);
    }
  });

  it("trains the whole body over the week", () => {
    const areas = new Set(
      planByRules({ ...base, place: "gym", days: 4, level: "intermediate" }).days.flatMap((day) =>
        day.exercises.flatMap((entry) => focusOf(byName(entry.exercise_name)).main),
      ),
    );
    for (const area of ["chest", "lats", "quads", "hamstrings", "abs"] as const) {
      expect(areas.has(area), area).toBe(true);
    }
  });

  it("leaves out what the person must avoid", () => {
    const plan = planByRules({ ...base, avoid: "no push-ups please" });
    expect(plan.days.flatMap((day) => day.exercises.map((entry) => entry.exercise_name))).not.toContain("Push-ups");
  });

  it("saves one workout per day with a clear name", () => {
    const plan = planByRules({ ...base, days: 2 });
    expect(savedPlans(plan).map((saved) => saved.name)).toEqual([
      "2-day home plan: Day 1, Full body A",
      "2-day home plan: Day 2, Full body B",
    ]);
  });
});

describe("changing an exercise", () => {
  it("offers exercises for the same muscles that fit the equipment", () => {
    const options = alternativesFor("Push-ups", base);
    expect(options.length).toBeGreaterThan(1);
    for (const option of options) {
      expect(focusOf(option).main).toContain("chest");
      expect(atHome(option, [])).toBe(true);
    }
  });

  it("skips exercises that are already in the day", () => {
    const options = alternativesFor("Push-ups", base, ["Knee Push-ups"]);
    expect(options.map((option) => option.name)).not.toContain("Knee Push-ups");
  });

  it("swaps only that exercise, in the same place", () => {
    const plan = planByRules(base);
    const name = plan.days[0].exercises[1].exercise_name;
    const swapped = replaceExercise(plan, 0, name, byName("Wall Push-ups"), base);
    expect(swapped.days[0].exercises[1].exercise_name).toBe("Wall Push-ups");
    expect(swapped.days[0].exercises.length).toBe(plan.days[0].exercises.length);
    expect(swapped.days[1]).toEqual(plan.days[1]);
  });
});

describe("the AI's plan", () => {
  const day = (ids: string[]) => ({
    name: "Full body",
    focus: "",
    exercises: ids.map((id) => ({ id, sets: 3, reps: 12, rest: 60 })),
  });

  it("is accepted with exercises from the library", () => {
    const plan = programFromAi(
      { name: "My plan", notes: "Go slow.", days: [day(["push-ups", "bodyweight-squat", "plank"])] },
      { ...base, days: 1 },
    );
    expect(plan?.days[0].exercises.map((entry) => entry.exercise_name)).toEqual(["Push-ups", "Bodyweight Squat", "Plank"]);
    // Timed exercises keep a sensible length.
    expect(plan?.days[0].exercises[2].reps).toBeGreaterThanOrEqual(10);
  });

  it("drops unknown, unsuitable and repeated exercises", () => {
    const plan = programFromAi(
      { name: "x", days: [day(["push-ups", "made-up", "barbell-squat", "push-ups", "plank"])] },
      { ...base, days: 1 },
    );
    expect(plan?.days[0].exercises.map((entry) => entry.exercise_name)).toEqual(["Push-ups", "Plank"]);
  });

  it("is refused when it does not fit the request", () => {
    expect(programFromAi({ name: "x", days: [day(["push-ups", "plank"])] }, { ...base, days: 2 })).toBeNull();
    expect(programFromAi({ name: "x", days: [day(["barbell-squat", "lat-pulldown"])] }, { ...base, days: 1 })).toBeNull();
    expect(programFromAi("nonsense", base)).toBeNull();
  });
});

describe("asking the chat for a plan", () => {
  it("passes on only what the person said", () => {
    const { action } = buildReply(
      JSON.stringify({
        text: "I'll make it.",
        actionType: "plan",
        plan: { days: 9, minutes: 40, place: "home", gear: ["Dumbbell", "Dumbbell", "Laser"], level: "beginner", avoid: "bad knees" },
      }),
    );
    expect(action).toMatchObject({
      kind: "plan",
      entry: { request: { days: 7, minutes: 45, place: "home", level: "beginner", avoid: "bad knees" } },
    });
    expect(action?.kind === "plan" && action.entry.request.gear).toBeFalsy();
  });

  it("works with no details at all", () => {
    const { action } = buildReply(JSON.stringify({ text: "Sure.", actionType: "plan" }));
    expect(action).toMatchObject({ kind: "plan", entry: { request: {} } });
    expect(responseSchema.propertyOrdering).toContain("plan");
  });
});
