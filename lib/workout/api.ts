import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { estimateCalories } from "@/lib/stats";
import {
  workoutMinutes,
  type PlanExercise,
  type WorkoutDraft,
} from "@/lib/workout/store";

const planExercisesSchema = z.array(
  z.object({
    exercise_name: z.string().min(1),
    sets: z.number().int().min(1).max(20),
    reps: z.number().int().min(1),
    weight_kg: z.number().min(0),
    rest_seconds: z.number().int().min(0),
  }),
);

export interface WorkoutPlan {
  id: string;
  name: string;
  exercises: PlanExercise[];
}

// Supabase errors are not always Error instances, so keep their message.
function fail(error: { message: string; code?: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205") {
    throw new Error(
      "Saved plans are not set up yet. Run the workout_plans migration in Supabase.",
    );
  }

  throw new Error(error.message);
}

function toPlan(row: { id: string; name: string; exercises: unknown }) {
  const parsed = planExercisesSchema.safeParse(row.exercises);
  return {
    id: row.id,
    name: row.name,
    exercises: parsed.success ? parsed.data : [],
  };
}

export async function listPlans(
  supabase: SupabaseClient,
  userId: string,
): Promise<WorkoutPlan[]> {
  const { data, error } = await supabase
    .from("workout_plans")
    .select("id, name, exercises")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });

  if (error) fail(error);
  return (data ?? []).map(toPlan);
}

export async function savePlan(
  supabase: SupabaseClient,
  userId: string,
  plan: { id?: string; name: string; exercises: PlanExercise[] },
) {
  const values = {
    name: plan.name.trim(),
    exercises: plan.exercises,
    updated_at: new Date().toISOString(),
  };

  const { error } = plan.id
    ? await supabase
        .from("workout_plans")
        .update(values)
        .eq("id", plan.id)
        .eq("user_id", userId)
    : await supabase
        .from("workout_plans")
        .insert({ ...values, user_id: userId });

  if (error) fail(error);
}

export async function deletePlan(
  supabase: SupabaseClient,
  userId: string,
  planId: string,
) {
  const { error } = await supabase
    .from("workout_plans")
    .delete()
    .eq("id", planId)
    .eq("user_id", userId);

  if (error) fail(error);
}

export interface LastSet {
  reps: number;
  weight_kg: number;
}

/**
 * Completed sets from the most recent times each exercise was tracked, newest
 * first: up to `sessions` of them.
 */
export async function fetchRecentSets(
  supabase: SupabaseClient,
  userId: string,
  names: string[],
  sessions = 2,
): Promise<Record<string, LastSet[][]>> {
  if (names.length === 0) return {};

  const { data: rows, error } = await supabase
    .from("workout_exercises")
    .select("id, exercise_name, created_at")
    .eq("user_id", userId)
    .in("exercise_name", names)
    .order("created_at", { ascending: false })
    .limit(300);

  if (error) fail(error);

  const recent = new Map<string, string[]>();
  for (const row of rows ?? []) {
    const ids = recent.get(row.exercise_name) ?? [];
    if (ids.length < sessions) recent.set(row.exercise_name, [...ids, row.id]);
  }
  if (recent.size === 0) return {};

  const { data: sets, error: setsError } = await supabase
    .from("workout_sets")
    .select("exercise_id, set_number, reps, weight_kg, completed")
    .eq("user_id", userId)
    .in("exercise_id", [...recent.values()].flat())
    .order("set_number", { ascending: true });

  if (setsError) fail(setsError);

  const result: Record<string, LastSet[][]> = {};
  for (const [name, ids] of recent) {
    const list = ids
      .map((id) =>
        (sets ?? [])
          .filter((set) => set.exercise_id === id && set.completed)
          .map((set) => ({ reps: Number(set.reps), weight_kg: Number(set.weight_kg) })),
      )
      .filter((session) => session.length > 0);
    if (list.length > 0) result[name] = list;
  }

  return result;
}

/** Completed sets from the most recent time each exercise was tracked. */
export async function fetchLastSets(
  supabase: SupabaseClient,
  userId: string,
  names: string[],
): Promise<Record<string, LastSet[]>> {
  const recent = await fetchRecentSets(supabase, userId, names, 1);
  return Object.fromEntries(Object.entries(recent).map(([name, list]) => [name, list[0]]));
}

/** Runs an id filter in batches, so the request URL stays short. */
export async function inChunks<T>(
  ids: string[],
  query: (
    ids: string[],
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));

  const results = await Promise.all(chunks.map((chunk) => query(chunk)));

  return results.flatMap(({ data, error }) => {
    if (error) fail(error);
    return data ?? [];
  });
}

/** Deletes a workout with its sets and exercises. */
export async function deleteWorkout(
  supabase: SupabaseClient,
  userId: string,
  activityId: string,
) {
  for (const [table, column] of [
    ["workout_sets", "activity_id"],
    ["workout_exercises", "activity_id"],
    ["activities", "id"],
  ] as const) {
    const { error } = await supabase
      .from(table)
      .delete()
      .eq(column, activityId)
      .eq("user_id", userId);

    if (error) fail(error);
  }
}

/** Saves the exercises that have at least one completed set. */
export async function saveWorkout(
  supabase: SupabaseClient,
  userId: string,
  draft: WorkoutDraft,
) {
  const performed = draft.exercises.filter((exercise) =>
    exercise.sets.some((set) => set.completed),
  );
  if (performed.length === 0) {
    throw new Error("Complete at least one set before finishing.");
  }

  const minutes = workoutMinutes(draft, Date.now());

  // Without a saved body weight there is nothing to estimate from.
  const { data: profile } = await supabase
    .from("profiles")
    .select("weight_kg")
    .eq("id", userId)
    .maybeSingle();
  const bodyWeight = Number(profile?.weight_kg ?? 0);

  const { data: activity, error: activityError } = await supabase
    .from("activities")
    .insert({
      user_id: userId,
      entry_source: "workout_tracker",
      activity_type: draft.name.trim().toLowerCase() || "workout",
      duration_minutes: minutes,
      calories_burned: estimateCalories(bodyWeight, minutes),
      notes: "Gym workout recorded in Exercise tracker",
      logged_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (activityError) fail(activityError);

  try {
    for (const exercise of performed) {
      const done = exercise.sets.filter((set) => set.completed);
      const average = (field: "reps" | "weight_kg") =>
        done.reduce((sum, set) => sum + set[field], 0) / done.length;

      const { data: saved, error: exerciseError } = await supabase
        .from("workout_exercises")
        .insert({
          activity_id: activity.id,
          user_id: userId,
          exercise_name: exercise.exercise_name,
          sets: done.length,
          reps: Math.round(average("reps")),
          weight_kg: Math.round(average("weight_kg") * 100) / 100,
          notes: null,
        })
        .select("id")
        .single();

      if (exerciseError) fail(exerciseError);

      const { error: setsError } = await supabase.from("workout_sets").insert(
        exercise.sets.map((set, index) => ({
          activity_id: activity.id,
          exercise_id: saved.id,
          user_id: userId,
          set_number: index + 1,
          reps: set.reps,
          weight_kg: set.weight_kg,
          completed: set.completed,
        })),
      );

      if (setsError) fail(setsError);
    }
  } catch (error) {
    // Remove the session if its exercises or sets could not be saved.
    const { error: rollbackError } = await supabase
      .from("activities")
      .delete()
      .eq("id", activity.id)
      .eq("user_id", userId);

    if (rollbackError) console.error("Workout rollback failed:", rollbackError);
    throw error;
  }

  return minutes;
}
