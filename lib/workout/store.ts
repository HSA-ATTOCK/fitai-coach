"use client";

import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";

import { exerciseByName } from "@/lib/workout/exercises";

/**
 * The workout in progress. It lives in localStorage, per account, so it
 * survives reloads and is shared between pages and tabs.
 */
const setSchema = z.object({
  id: z.string(),
  reps: z.number().finite(),
  weight_kg: z.number().finite(),
  completed: z.boolean(),
});

const exerciseSchema = z.object({
  id: z.string(),
  exercise_name: z.string(),
  rest_seconds: z.number().finite(),
  sets: z.array(setSchema).min(1),
  /**
   * The change made from the last sessions, with the plan's numbers to go
   * back to. Null once checked with nothing to change, missing until then.
   */
  progression: z
    .object({
      change: z.enum(["up", "down", "same"]),
      why: z.enum(["hit", "missed-twice", "far-short", "again"]),
      weight: z.number().finite(),
      reps: z.number().finite(),
      planWeight: z.number().finite(),
      planReps: z.number().finite(),
    })
    .nullable()
    .optional(),
});

const draftSchema = z.object({
  name: z.string(),
  startedAt: z.number().finite(),
  updatedAt: z.number().finite(),
  fromPlan: z.boolean(),
  currentId: z.string().nullable(),
  rest: z
    .object({
      total: z.number().finite(),
      endsAt: z.number().finite(),
      /** Milliseconds left while paused. */
      paused: z.number().finite().nullable(),
    })
    .nullable(),
  exercises: z.array(exerciseSchema),
});

export type WorkoutDraft = z.infer<typeof draftSchema>;
export type DraftExercise = z.infer<typeof exerciseSchema>;
export type DraftSet = z.infer<typeof setSchema>;

export interface PlanExercise {
  exercise_name: string;
  sets: number;
  reps: number;
  weight_kg: number;
  rest_seconds: number;
}

const storageKey = (userId: string) => `fitai:active-workout:${userId}`;
const listeners = new Set<() => void>();

// Parsed drafts by raw JSON, so snapshots stay referentially stable.
const cache = new Map<string, { raw: string; draft: WorkoutDraft | null }>();
// Used when localStorage is full or blocked.
const memory = new Map<string, string | null>();

function readRaw(key: string) {
  const held = memory.get(key);
  if (held !== undefined) return held;

  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse(raw: string) {
  try {
    const result = draftSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function getDraft(userId: string): WorkoutDraft | null {
  const key = storageKey(userId);
  const raw = readRaw(key);
  if (raw === null) return null;

  const cached = cache.get(key);
  if (cached?.raw === raw) return cached.draft;

  const draft = parse(raw);
  cache.set(key, { raw, draft });
  return draft;
}

export function setDraft(userId: string, draft: WorkoutDraft | null) {
  const key = storageKey(userId);
  const raw = draft && JSON.stringify(draft);

  try {
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
    memory.delete(key);
  } catch (error) {
    console.error("Workout could not be stored in this browser:", error);
    memory.set(key, raw);
  }

  listeners.forEach((listener) => listener());
}

export function updateDraft(
  userId: string,
  change: (draft: WorkoutDraft) => WorkoutDraft,
) {
  const draft = getDraft(userId);
  if (draft) setDraft(userId, { ...change(draft), updatedAt: Date.now() });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useDraft(userId: string | null | undefined) {
  const read = useCallback(() => (userId ? getDraft(userId) : null), [userId]);
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Default plan entry for an exercise, from the library when it is known. */
export function planEntry(name: string): PlanExercise {
  const info = exerciseByName(name);

  return {
    exercise_name: info?.name ?? name,
    sets: info?.sets ?? 3,
    reps: info?.reps ?? 10,
    weight_kg: 0,
    rest_seconds: info?.rest ?? 90,
  };
}

export function toDraftExercise(entry: PlanExercise): DraftExercise {
  return {
    id: crypto.randomUUID(),
    exercise_name: entry.exercise_name,
    rest_seconds: entry.rest_seconds,
    sets: Array.from({ length: Math.max(1, entry.sets) }, () => ({
      id: crypto.randomUUID(),
      reps: entry.reps,
      weight_kg: entry.weight_kg,
      completed: false,
    })),
  };
}

/** Starts a workout, asking first if it would replace one in progress. */
export function startWorkout(
  userId: string,
  name: string,
  plan: PlanExercise[],
  fromPlan: boolean,
) {
  if (
    getDraft(userId) &&
    !window.confirm(
      "You have an unfinished workout. Discard it and start a new one?",
    )
  ) {
    return false;
  }

  const exercises = plan.map(toDraftExercise);
  const now = Date.now();

  setDraft(userId, {
    name,
    startedAt: now,
    updatedAt: now,
    fromPlan,
    currentId: exercises[0]?.id ?? null,
    rest: null,
    exercises,
  });

  return true;
}

const unfinished = (exercise: DraftExercise) =>
  exercise.sets.some((set) => !set.completed);

/** The set to do next: in the selected exercise, or the next unfinished one. */
export function nextSet(draft: WorkoutDraft) {
  const index = Math.max(
    0,
    draft.exercises.findIndex((exercise) => exercise.id === draft.currentId),
  );
  const ordered = [
    ...draft.exercises.slice(index),
    ...draft.exercises.slice(0, index),
  ];
  const exercise = ordered.find(unfinished);
  if (!exercise) return null;

  const setIndex = exercise.sets.findIndex((set) => !set.completed);
  return { exercise, set: exercise.sets[setIndex], setIndex };
}

/** Completes a set, moves on to the next one and starts the rest timer. */
export function completeSet(
  draft: WorkoutDraft,
  exerciseId: string,
  setId: string,
  now: number,
): WorkoutDraft {
  const done = draft.exercises
    .find((exercise) => exercise.id === exerciseId)
    ?.sets.find((set) => set.id === setId);
  if (!done) return draft;

  const exercises = draft.exercises.map((exercise) => {
    if (exercise.id !== exerciseId) return exercise;

    return {
      ...exercise,
      sets: exercise.sets.map((set) => {
        if (set.id === setId) return { ...set, completed: true };

        // Carry the weight just lifted into sets that have none yet.
        return !set.completed && set.weight_kg === 0
          ? { ...set, weight_kg: done.weight_kg }
          : set;
      }),
    };
  });

  const updated = { ...draft, exercises, currentId: exerciseId };
  const next = nextSet(updated);
  if (!next) return { ...updated, rest: null };

  const total =
    exercises.find((exercise) => exercise.id === exerciseId)?.rest_seconds ?? 0;

  return {
    ...updated,
    currentId: next.exercise.id,
    rest:
      total > 0 ? { total, endsAt: now + total * 1000, paused: null } : null,
  };
}

const IDLE_LIMIT_MS = 2 * 60 * 60 * 1000;

/**
 * Workout length in minutes. If the workout was left untouched for hours, time
 * after the last change is not counted.
 */
export function workoutMinutes(draft: WorkoutDraft, now: number) {
  const end = now - draft.updatedAt > IDLE_LIMIT_MS ? draft.updatedAt : now;

  return Math.min(
    1440,
    Math.max(1, Math.round((end - draft.startedAt) / 60000)),
  );
}

export function workoutTotals(exercises: DraftExercise[]) {
  let sets = 0;
  let completed = 0;
  let volume = 0;

  for (const exercise of exercises) {
    // Seconds are not repetitions, so timed sets add no lifting volume.
    const timed = exerciseByName(exercise.exercise_name)?.timed ?? false;

    for (const set of exercise.sets) {
      sets += 1;
      if (!set.completed) continue;

      completed += 1;
      if (!timed) volume += set.reps * set.weight_kg;
    }
  }

  return { sets, completed, volume: Math.round(volume) };
}

/** Turns a finished workout into a reusable plan. */
export function planFromDraft(exercises: DraftExercise[]): PlanExercise[] {
  return exercises.map((exercise) => {
    const best = exercise.sets.reduce((a, b) =>
      b.weight_kg > a.weight_kg ? b : a,
    );

    return {
      exercise_name: exercise.exercise_name,
      sets: exercise.sets.length,
      reps: best.reps,
      weight_kg: best.weight_kg,
      rest_seconds: exercise.rest_seconds,
    };
  });
}
