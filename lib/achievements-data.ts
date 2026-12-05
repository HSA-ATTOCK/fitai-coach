import type { SupabaseClient } from "@supabase/supabase-js";

import { personalRecords, type DoneSet, type History } from "@/lib/achievements";

const PAGE = 1000;

/** Every row a query returns, a page at a time. */
async function readAll<T>(
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await query(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

/** Completed sets with their exercise and day. `before` leaves out newer ones. */
export async function loadSets(
  supabase: SupabaseClient,
  userId: string,
  options: { names?: string[]; before?: string } = {},
): Promise<DoneSet[]> {
  const exercises = await readAll<{ id: string; exercise_name: string; created_at: string }>((from, to) => {
    let query = supabase
      .from("workout_exercises")
      .select("id, exercise_name, created_at")
      .eq("user_id", userId);
    if (options.names) query = query.in("exercise_name", options.names);
    if (options.before) query = query.lt("created_at", options.before);
    return query.order("created_at", { ascending: true }).range(from, to);
  });
  if (exercises.length === 0) return [];

  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const ids = [...byId.keys()];
  const sets: { exercise_id: string; reps: number; weight_kg: number; completed: boolean }[] = [];

  // Short lists keep the address short.
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    sets.push(
      ...(await readAll((from, to) =>
        supabase
          .from("workout_sets")
          .select("exercise_id, reps, weight_kg, completed")
          .eq("user_id", userId)
          .in("exercise_id", chunk)
          .order("exercise_id", { ascending: true })
          .range(from, to),
      )),
    );
  }

  return sets.flatMap((set) => {
    const exercise = byId.get(set.exercise_id);
    return set.completed && exercise
      ? [
          {
            exercise: exercise.exercise_name,
            reps: Number(set.reps),
            weightKg: Number(set.weight_kg),
            date: exercise.created_at,
          },
        ]
      : [];
  });
}

/** Everything the badges count. */
export async function loadHistory(supabase: SupabaseClient, userId: string) {
  const times = (table: string) =>
    readAll<{ logged_at: string }>((from, to) =>
      supabase
        .from(table)
        .select("logged_at")
        .eq("user_id", userId)
        .order("logged_at", { ascending: true })
        .range(from, to),
    );

  const [sets, meals, weights, activities, water, workoutRows, profile] = await Promise.all([
    loadSets(supabase, userId),
    times("meals"),
    times("weight_logs"),
    times("activities"),
    readAll<{ amount_ml: number; logged_at: string }>((from, to) =>
      supabase
        .from("water_logs")
        .select("amount_ml, logged_at")
        .eq("user_id", userId)
        .order("logged_at", { ascending: true })
        .range(from, to),
    ),
    readAll<{ activity_id: string }>((from, to) =>
      supabase
        .from("workout_exercises")
        .select("activity_id")
        .eq("user_id", userId)
        .order("activity_id", { ascending: true })
        .range(from, to),
    ),
    supabase.from("profiles").select("daily_water_ml").eq("id", userId).maybeSingle(),
  ]);

  const records = personalRecords(sets);
  const at = (rows: { logged_at: string }[]) => rows.map((row) => row.logged_at);

  const history: History = {
    logged: [...at(meals), ...at(weights), ...at(activities), ...water.map((row) => row.logged_at)],
    workouts: [...new Set(workoutRows.map((row) => row.activity_id))],
    meals: at(meals),
    weights: at(weights),
    water: water.map((row) => ({ ml: Number(row.amount_ml), at: row.logged_at })),
    waterGoalMl: Number(profile.data?.daily_water_ml ?? 0),
    records: records.length,
  };

  return { history, records };
}
