import { z } from "zod";

import type { ExerciseInfo } from "@/lib/workout/exercise-builder";
import { EXERCISES, exerciseById } from "@/lib/workout/exercises";
import { atHome, HOME_GEAR, type HomeGear } from "@/lib/workout/home";
import { focusOf, type Area } from "@/lib/workout/muscles";
import type { PlanExercise } from "@/lib/workout/store";

// ---- what someone asks for --------------------------------------------------

export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export const GOALS = ["lose", "gain", "maintain"] as const;

export const planRequestSchema = z.object({
  days: z.number().int().min(1).max(7),
  minutes: z.number().int().min(15).max(120),
  place: z.enum(["home", "gym"]),
  gear: z.array(z.enum(HOME_GEAR.map(({ id }) => id) as [HomeGear, ...HomeGear[]])).max(10),
  level: z.enum(LEVELS),
  goal: z.enum(GOALS),
  /** What the person wants more of, in their words. */
  focus: z.string().trim().max(200).default(""),
  /** Injuries and exercises to avoid. */
  avoid: z.string().trim().max(300).default(""),
});

export type PlanRequest = z.infer<typeof planRequestSchema>;

export interface PlanDay {
  name: string;
  focus: string;
  exercises: PlanExercise[];
}

export interface WorkoutProgram {
  name: string;
  notes: string;
  days: PlanDay[];
  /** Made by the rules here because the AI could not answer. */
  byRules?: boolean;
}

// Hard to learn without a coach, or a lot of strength.
const HARD =
  /pistol|dragon|handstand|nordic|l-sit|toes to bar|snatch|clean|jerk|plyometric|tuck jumps|box jumps|turkish|man makers|devil|single-leg romanian|overhead squat|pendlay|good morning|rack pull|wall ball|sumo deadlift|^deadlift|trap bar|power|v-ups|jackknife|hanging leg raise|skull|ab wheel/i;
const MEDIUM = /diamond|pull-ups|chin-ups|negative|dips|bulgarian|jump lunges|squat jumps|burpees|renegade|spiderman|scissor|bicycle|front squat|barbell squat|romanian/i;

export function difficulty(exercise: ExerciseInfo) {
  return HARD.test(exercise.name) ? 2 : MEDIUM.test(exercise.name) ? 1 : 0;
}

/** The exercises that fit where, with what and how well someone trains. */
export function poolFor(request: Pick<PlanRequest, "place" | "gear" | "level">) {
  const top = LEVELS.indexOf(request.level);
  return EXERCISES.filter(
    (exercise) =>
      difficulty(exercise) <= top &&
      (request.place === "gym" || atHome(exercise, request.gear)),
  );
}

// ---- how a week is split ------------------------------------------------------

type DayKind = "full" | "upper" | "lower" | "push" | "pull" | "legs" | "mobility";

const SPLITS: Record<number, DayKind[]> = {
  1: ["full"],
  2: ["full", "full"],
  3: ["full", "full", "full"],
  4: ["upper", "lower", "upper", "lower"],
  5: ["push", "pull", "legs", "upper", "lower"],
  6: ["push", "pull", "legs", "push", "pull", "legs"],
  7: ["push", "pull", "legs", "mobility", "push", "pull", "legs"],
};

const DAY_NAMES: Record<DayKind, [string, string]> = {
  full: ["Full body", "Legs, chest, back, shoulders and core"],
  upper: ["Upper body", "Chest, back, shoulders and arms"],
  lower: ["Lower body", "Thighs, buttocks, calves and core"],
  push: ["Push", "Chest, shoulders and triceps"],
  pull: ["Pull", "Back, biceps and the backs of the shoulders"],
  legs: ["Legs", "Thighs, buttocks and calves"],
  mobility: ["Mobility and recovery", "Stretching and easy movement"],
};

/** The areas to train, most important first. */
const SLOTS: Record<DayKind, (Area | "cardio" | "stretch")[]> = {
  full: ["quads", "chest", "lats", "hamstrings", "midBack", "frontDelts", "abs", "glutes", "midBack", "triceps", "biceps", "calves", "obliques"],
  upper: ["chest", "lats", "sideDelts", "midBack", "chest", "triceps", "biceps", "rearDelts", "abs"],
  lower: ["quads", "hamstrings", "glutes", "abs", "calves", "quads", "outerHips", "obliques"],
  push: ["chest", "frontDelts", "chest", "sideDelts", "triceps", "triceps", "abs"],
  pull: ["lats", "midBack", "lats", "rearDelts", "biceps", "biceps", "forearms", "abs"],
  legs: ["quads", "hamstrings", "glutes", "abs", "calves", "quads", "innerThighs"],
  mobility: ["stretch", "stretch", "stretch", "stretch", "stretch", "stretch"],
};

/** A related area, for when an area has few exercises. */
const NEAR: Partial<Record<Area, Area>> = {
  hamstrings: "glutes",
  glutes: "hamstrings",
  lats: "midBack",
  midBack: "lats",
  quads: "glutes",
  chest: "triceps",
  frontDelts: "sideDelts",
  abs: "obliques",
};

/** How many exercises fit in this many minutes. */
export const exerciseCount = (minutes: number) =>
  Math.min(9, Math.max(3, Math.round((minutes - 5) / 8)));

/** Sets, repetitions and rest for a goal and level. */
export function dose(exercise: ExerciseInfo, request: Pick<PlanRequest, "goal" | "level">): PlanExercise {
  const beginner = request.level === "beginner";
  const entry: PlanExercise = {
    exercise_name: exercise.name,
    sets: exercise.sets,
    reps: exercise.reps,
    weight_kg: 0,
    rest_seconds: exercise.rest,
  };
  if (exercise.timed || exercise.category === "mobility") return entry;

  const [sets, reps, rest] =
    request.goal === "gain"
      ? [beginner ? 3 : 4, 10, 90]
      : request.goal === "lose"
        ? [3, 14, 45]
        : [3, 12, 60];
  return { ...entry, sets, reps, rest_seconds: rest };
}

const isStretch = (exercise: ExerciseInfo) => exercise.category === "mobility";
const isCardio = (exercise: ExerciseInfo) => exercise.category === "cardio";

/** A plan made by these rules, when the AI cannot make one. */
export function planByRules(request: PlanRequest): WorkoutProgram {
  const pool = poolFor(request);
  const used = new Map<string, number>();
  // Pulling needs something to pull: a bar, a band or a weight.
  const canPull = request.place === "gym" || request.gear.some((gear) => gear !== "Rope" && gear !== "Stability ball" && gear !== "Ab wheel");
  const kinds: DayKind[] = canPull
    ? SPLITS[request.days]
    : Array.from({ length: request.days }, (_, index) => (index === 6 ? "mobility" : "full"));
  const count = exerciseCount(request.minutes);
  const avoid = request.avoid.toLowerCase();
  // Simple, low-risk choices first for beginners.
  const ranked = [...pool].sort((a, b) =>
    request.level === "beginner" ? difficulty(a) - difficulty(b) : 0,
  );

  const pick = (slot: Area | "cardio" | "stretch", day: Set<string>, round: number, kind: DayKind) => {
    const fits = ranked.filter((exercise) => {
      if (day.has(exercise.id)) return false;
      // Whole-body moves belong on whole-body days.
      if (kind !== "full" && exercise.category === "full") return false;
      if (avoid && avoid.includes(exercise.name.toLowerCase())) return false;
      if (slot === "cardio") return isCardio(exercise) && exercise.timed;
      if (slot === "stretch") return isStretch(exercise);
      return !isStretch(exercise) && !isCardio(exercise) && focusOf(exercise).main.includes(slot);
    });
    // The same choice on every day is boring: a related area may do instead.
    const near = NEAR[slot as Area];
    const fewest = (list: ExerciseInfo[]) =>
      Math.min(...list.map((exercise) => used.get(exercise.id) ?? 0));
    if (near && (fits.length === 0 || fewest(fits) > 0)) {
      const other = ranked.filter(
        (exercise) =>
          !day.has(exercise.id) &&
          !isStretch(exercise) &&
          !isCardio(exercise) &&
          (kind === "full" || exercise.category !== "full") &&
          focusOf(exercise).main.includes(near) &&
          (used.get(exercise.id) ?? 0) < (fits.length ? fewest(fits) : 99),
      );
      if (other.length > 0) fits.splice(0, fits.length, ...other);
    }
    if (fits.length === 0) return null;
    const best = fits.filter((exercise) => (used.get(exercise.id) ?? 0) === fewest(fits));
    return best[round % best.length];
  };

  const days = kinds.map((kind, index) => {
    const chosen = new Set<string>();
    const round = kinds.slice(0, index).filter((other) => other === kind).length;
    const slots = [...SLOTS[kind]];
    if (request.goal === "lose" && kind !== "mobility") slots.splice(Math.min(count - 1, slots.length), 0, "cardio");

    const exercises: ExerciseInfo[] = [];
    for (const slot of slots) {
      if (exercises.length >= count) break;
      const found = pick(slot, chosen, round, kind);
      if (!found) continue;
      chosen.add(found.id);
      used.set(found.id, (used.get(found.id) ?? 0) + 1);
      exercises.push(found);
    }

    const [name, focus] = DAY_NAMES[kind];
    const letter = kinds.filter((other) => other === kind).length > 1 ? ` ${"ABC"[round] ?? round + 1}` : "";
    return {
      name: `${name}${letter}`,
      focus,
      exercises: exercises.map((exercise) => dose(exercise, request)),
    };
  });

  return {
    name: `${request.days}-day ${request.place === "home" ? "home" : "gym"} plan`,
    notes:
      "Warm up for five minutes first. Choose a weight that leaves two or three more repetitions in you, and rest a day between hard sessions for the same muscles.",
    days,
    byRules: true,
  };
}

// ---- changing one exercise ------------------------------------------------------

/** Exercises that could take this one's place, the closest first. */
export function alternativesFor(
  name: string,
  request: Pick<PlanRequest, "place" | "gear" | "level">,
  taken: string[] = [],
) {
  const target = EXERCISES.find((exercise) => exercise.name === name);
  if (!target) return [];

  const main = focusOf(target).main;
  const skip = new Set([name, ...taken]);

  return poolFor(request)
    .filter(
      (exercise) =>
        !skip.has(exercise.name) &&
        isStretch(exercise) === isStretch(target) &&
        isCardio(exercise) === isCardio(target),
    )
    .map((exercise) => {
      const theirs = focusOf(exercise).main;
      const shared = theirs.filter((area) => main.includes(area)).length;
      return { exercise, score: shared * 10 + (exercise.category === target.category ? 3 : 0) - Math.abs(theirs.length - main.length) };
    })
    .filter(({ score }) => score >= 10)
    .sort((a, b) => b.score - a.score)
    .map(({ exercise }) => exercise);
}

/** One exercise replaced, keeping its place in the day. */
export function replaceExercise(
  program: WorkoutProgram,
  day: number,
  name: string,
  replacement: ExerciseInfo,
  request: Pick<PlanRequest, "goal" | "level">,
): WorkoutProgram {
  return {
    ...program,
    days: program.days.map((item, index) =>
      index !== day
        ? item
        : {
            ...item,
            exercises: item.exercises.map((entry) =>
              entry.exercise_name === name ? dose(replacement, request) : entry,
            ),
          },
    ),
  };
}

// ---- checking the AI's answer ---------------------------------------------------

const aiEntry = z.object({
  id: z.string(),
  sets: z.number().int().min(1).max(8),
  reps: z.number().int().min(1).max(3600),
  rest: z.number().int().min(0).max(300),
});

export const aiProgramSchema = z.object({
  name: z.string().trim().min(1).max(60),
  notes: z.string().trim().max(400).default(""),
  days: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        focus: z.string().trim().max(80).default(""),
        exercises: z.array(aiEntry).min(2).max(10),
      }),
    )
    .min(1)
    .max(7),
});

/**
 * Turns the AI's answer into a plan, or null when it does not fit the request.
 * Unknown or unsuitable exercises are left out, not trusted.
 */
export function programFromAi(raw: unknown, request: PlanRequest): WorkoutProgram | null {
  const parsed = aiProgramSchema.safeParse(raw);
  if (!parsed.success || parsed.data.days.length !== request.days) return null;

  const allowed = new Set(poolFor(request).map((exercise) => exercise.id));
  const days = parsed.data.days.map((day) => {
    const seen = new Set<string>();
    const exercises = day.exercises.flatMap(({ id, sets, reps, rest }) => {
      const exercise = exerciseById(id);
      if (!exercise || !allowed.has(id) || seen.has(id)) return [];
      seen.add(id);
      return [
        {
          exercise_name: exercise.name,
          sets,
          // Timed exercises keep sensible lengths.
          reps: exercise.timed ? Math.min(Math.max(reps, 10), 3600) : Math.min(reps, 50),
          weight_kg: 0,
          rest_seconds: rest,
        },
      ];
    });
    return { name: day.name, focus: day.focus, exercises };
  });

  if (days.some((day) => day.exercises.length < 2)) return null;
  return { name: parsed.data.name, notes: parsed.data.notes, days };
}

// ---- a plan stored as the app's saved workouts ----------------------------------

/** The saved workouts, one per day. */
export function savedPlans(program: WorkoutProgram) {
  return program.days.map((day, index) => ({
    name: `${program.name.slice(0, 40)}: Day ${index + 1}, ${day.name}`.slice(0, 100),
    exercises: day.exercises,
  }));
}
