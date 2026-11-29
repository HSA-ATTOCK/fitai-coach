
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CalendarDays,
  Dumbbell,
  Flame,
  Clock3,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { StrengthPanel } from "@/components/workout/strength-panel";
import { WorkoutHub } from "@/components/workout/workout-hub";
import { onDataUpdated } from "@/lib/data-events";
import { useToday } from "@/lib/hooks/use-today";
import { useUnits } from "@/lib/hooks/use-units";
import { createClient } from "@/lib/supabase/client";
import { deleteWorkout, inChunks } from "@/lib/workout/api";
import { exerciseByName } from "@/lib/workout/exercises";

type Exercise = {
  id: string;
  exercise_name: string;
  sets: number;
  reps: number;
  weight_kg: number;
  notes: string | null;
  set_details: WorkoutSet[];
};

type Workout = {
  id: string;
  activity_type: string;
  duration_minutes: number;
  calories_burned: number;
  logged_at: string;
  notes: string | null;
  entry_source: "ai_chat" | "workout_tracker" | "manual";
  exercises: Exercise[];
};

type Range = 1 | 7 | 30 | 90;
type WorkoutSet = {
  id: string;
  set_number: number;
  reps: number;
  weight_kg: number;
  completed: boolean;
};

const chartTooltip = {
  contentStyle: {
    background: "#171b18",
    border: "1px solid #303730",
    borderRadius: 12,
    color: "#f4f7f3",
  },
  itemStyle: { color: "#b7ff3c" },
  labelStyle: { color: "#a4ada5" },
};

function formatWorkoutName(value: string) {
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function dayKey(value: string | Date) {
  const date = new Date(value);

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function MetricCard({
  label,
  value,
  unit,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string;
  unit: string;
  detail: string;
  icon: typeof Activity;
}) {
  return (
    <div className="rounded-2xl border border-white/5 bg-[#111512] p-5 transition-colors hover:bg-[#151a16]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          {label}
        </p>
        <Icon size={19} className="shrink-0 text-lime-300" />
      </div>

      <div className="mt-5 flex items-baseline gap-2">
        <span className="text-3xl font-bold tracking-tight text-white">
          {value}
        </span>
        <span className="text-sm text-lime-300">{unit}</span>
      </div>

      <p className="mt-3 text-xs leading-5 text-zinc-400">{detail}</p>
    </div>
  );
}

export default function ExercisePage() {
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [range, setRange] = useState<Range>(7);
const today = useToday();
  const [expandedWorkout, setExpandedWorkout] = useState<string | null>(null);
  const [supabase] = useState(() => createClient());
  const { format } = useUnits();

  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  async function removeWorkout(id: string) {
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error("Please log in again.");

      await deleteWorkout(supabase, data.user.id, id);
      setWorkouts((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Unable to delete workout.",
      );
    } finally {
      setConfirmDelete(null);
    }
  }

  const loadWorkouts = useCallback(async () => {
      // Save the completed workout to Supabase
    try {
      setLoadError("");

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        throw new Error("Please log in to view your workouts.");
      }

      // The longest range shown is 90 days.
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() - 89);

      const { data: activities, error: activityError } = await supabase
        .from("activities")
        .select(
  "id, activity_type, duration_minutes, calories_burned, logged_at, notes, entry_source",
)
        .eq("user_id", user.id)
        .gte("logged_at", since.toISOString())
        .order("logged_at", { ascending: false });

      if (activityError) throw activityError;

      const activityRows = activities ?? [];

      if (activityRows.length === 0) {
        setWorkouts([]);
        return;
      }

      const activityIds = activityRows.map((activity) => activity.id);

      const exerciseRows = await inChunks(activityIds, (ids) =>
        supabase
          .from("workout_exercises")
          .select(
            "id, activity_id, exercise_name, sets, reps, weight_kg, notes",
          )
          .eq("user_id", user.id)
          .in("activity_id", ids)
          .order("created_at", { ascending: true }),
      );
            // Load individual sets for all exercises
      const setMap = new Map<string, WorkoutSet[]>();

      if (exerciseRows.length > 0) {
        const exerciseIds = exerciseRows.map((exercise) => exercise.id);

        const workoutSetRows = await inChunks(exerciseIds, (ids) =>
          supabase
            .from("workout_sets")
            .select("id, exercise_id, set_number, reps, weight_kg, completed")
            .eq("user_id", user.id)
            .in("exercise_id", ids)
            .order("set_number", { ascending: true }),
        );

        for (const set of workoutSetRows) {
          const existing = setMap.get(set.exercise_id) ?? [];

          existing.push({
            id: set.id,
            set_number: Number(set.set_number),
            reps: Number(set.reps),
            weight_kg: Number(set.weight_kg),
            completed: set.completed,
          });

          setMap.set(set.exercise_id, existing);
        }
      }

      const exerciseMap = new Map<string, Exercise[]>();

      for (const exercise of exerciseRows) {
        const existing = exerciseMap.get(exercise.activity_id) ?? [];

                existing.push({
          id: exercise.id,
          exercise_name: exercise.exercise_name,
          sets: Number(exercise.sets),
          reps: Number(exercise.reps),
          weight_kg: Number(exercise.weight_kg),
          notes: exercise.notes,
          set_details: setMap.get(exercise.id) ?? [],
        });

        exerciseMap.set(exercise.activity_id, existing);
      }

      const result: Workout[] = activityRows
        .filter((activity) => (exerciseMap.get(activity.id) ?? []).length > 0)
        .map((activity) => ({
          id: activity.id,
          activity_type: activity.activity_type,
          duration_minutes: Number(activity.duration_minutes ?? 0),
          calories_burned: Number(activity.calories_burned ?? 0),
          logged_at: activity.logged_at,
          notes: activity.notes,
          entry_source: activity.entry_source,
          exercises: exerciseMap.get(activity.id) ?? [],
        }));

      setWorkouts(result);
    } catch (error) {
      console.error("Workout loading error:", error);

      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load your workouts.",
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);
  useEffect(() => {
    let active = true;

    async function refresh() {
      if (!active) return;
      await loadWorkouts();
    }

    refresh();

    window.addEventListener("focus", refresh);
    const unsubscribe = onDataUpdated(refresh);

    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      unsubscribe();
    };
  }, [loadWorkouts]);

  const filteredWorkouts = useMemo(() => {
  if (!today) return [];

  const start = new Date(today);
  start.setDate(start.getDate() - (range - 1));

  const end = new Date(today);
  end.setHours(23, 59, 59, 999);

  return workouts.filter((workout) => {
    const date = new Date(workout.logged_at);
    return date >= start && date <= end;
  });
}, [workouts, range, today]);

  const totalMinutes = filteredWorkouts.reduce(
    (sum, workout) => sum + workout.duration_minutes,
    0,
  );

  const totalCalories = filteredWorkouts.reduce(
    (sum, workout) => sum + workout.calories_burned,
    0,
  );

  const totalExercises = filteredWorkouts.reduce(
    (sum, workout) => sum + workout.exercises.length,
    0,
  );

  
const chartData = useMemo(() => {
  if (!today) return [];

  const chartToday = new Date(today);
  chartToday.setHours(0, 0, 0, 0);

  const days = range;

  const result: {
    date: string;
    label: string;
    minutes: number;
  }[] = [];

  for (let offset = days - 1; offset >= 0; offset--) {
    const date = new Date(chartToday);
    date.setDate(date.getDate() - offset);

    const key = dayKey(date);

    const minutes = filteredWorkouts
      .filter((workout) => dayKey(workout.logged_at) === key)
      .reduce(
        (sum, workout) => sum + workout.duration_minutes,
        0,
      );

    result.push({
      date: key,
      label: date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      minutes,
    });
  }

  return result;
}, [filteredWorkouts, range, today]);

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-6">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-lime-300" />
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime-300">
              Strength &amp; training
            </span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Exercise &amp; Workouts
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">
            Pick a muscle group or a plan, train set by set, and review your
            progress.
          </p>
        </div>

        <button
          type="button"
          onClick={loadWorkouts}
          disabled={loading}
          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#111512] px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          Refresh workouts
        </button>
      </div>


      <WorkoutHub />

      <h2 className="pt-4 text-xl font-bold text-white">Your progress</h2>

      {/* Range filter */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-white/5 bg-[#111512] p-1 sm:w-fit">
        {(
          [
            { days: 1, label: "TODAY" },
            { days: 7, label: "7 DAYS" },
            { days: 30, label: "30 DAYS" },
            { days: 90, label: "90 DAYS" },
          ] as const
        ).map(({ days, label }) => (
          <button
            key={days}
            type="button"
            onClick={() => setRange(days)}
            aria-pressed={range === days}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
              range === days
                ? "bg-lime-300 text-zinc-950"
                : "text-zinc-400 hover:bg-zinc-800 hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/5 p-4 text-sm text-red-300"
        >
          {loadError}
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Workouts"
          value={String(filteredWorkouts.length)}
          unit="sessions"
          detail="Gym sessions in selected period"
          icon={Dumbbell}
        />

        <MetricCard
          label="Active time"
          value={String(totalMinutes)}
          unit="min"
          detail="Total workout duration"
          icon={Clock3}
        />

        <MetricCard
          label="Calories burned"
          value={totalCalories.toLocaleString()}
          unit="kcal"
          detail="Recorded workout calories"
          icon={Flame}
        />

        <MetricCard
          label="Exercises"
          value={String(totalExercises)}
          unit="total"
          detail="Individual exercises completed"
          icon={Activity}
        />
      </div>

      {/* Weekly activity chart */}
      <section className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
        <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-white">
              Workout activity
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Minutes spent training each day
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-lime-300">
            <CalendarDays size={15} />
            {range === 1 ? "Today" : `Last ${range} days`}
          </div>
        </div>

        <div className="h-[260px] w-full">
          {loading ? (
            <div className="flex h-full items-center justify-center text-sm text-zinc-400">
              Loading workout chart...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#292f2a"
                  strokeDasharray="3 3"
                  vertical={false}
                />

                <XAxis
                  dataKey="label"
                  tick={{ fill: "#858e86", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  interval={range === 1 || range === 7 ? 0 : range === 30 ? 4 : 13}
                />

                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#858e86", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />

                <Tooltip
                  {...chartTooltip}
                  formatter={(value) => [`${value} min`, "Workout time"]}
                />

                <Bar
                  dataKey="minutes"
                  fill="#b7ff3c"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <StrengthPanel workouts={workouts} />

      {/* Workout history */}
      <section className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
        <div className="mb-5">
          <h2 className="text-base font-bold text-white">
            Recent workout history
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Open a workout to see its exercises and lifting details.
          </p>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-400">
            Loading your workouts...
          </div>
        ) : filteredWorkouts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-[#0c0f0d] px-4 py-12 text-center">
            <Dumbbell size={30} className="mx-auto text-zinc-400" />

            <h3 className="mt-3 text-sm font-semibold text-white">
              No workouts in this period
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-xs leading-5 text-zinc-400">
              Finish a workout above, or log one through FitAI Assistant, and
              it will appear here with all its exercises.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredWorkouts.map((workout) => {
              const expanded = expandedWorkout === workout.id;

              return (
                <div
                  key={workout.id}
                  className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0c0f0d]"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedWorkout(expanded ? null : workout.id)
                    }
                    aria-expanded={expanded}
                    className="flex w-full flex-col justify-between gap-3 p-4 text-left transition hover:bg-white/[0.02] sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
                        <Dumbbell size={20} />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
  <p className="truncate text-sm font-semibold text-white">
    {formatWorkoutName(workout.activity_type)}
  </p>

  <span
    className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${
      workout.entry_source === "ai_chat"
        ? "border-blue-400/20 bg-blue-400/10 text-blue-300"
        : workout.entry_source === "workout_tracker"
          ? "border-lime-400/20 bg-lime-400/10 text-lime-300"
          : "border-zinc-500/20 bg-zinc-500/10 text-zinc-400"
    }`}
  >
    {workout.entry_source === "ai_chat"
      ? "AI Added"
      : workout.entry_source === "workout_tracker"
        ? "Workout Tracker"
        : "Manually Added"}
  </span>
</div>

                        <p className="mt-1 text-xs text-zinc-400">
                          {formatDate(workout.logged_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pl-14 text-xs text-zinc-400 sm:pl-0">
                      <span className="flex items-center gap-1.5">
                        <Clock3 size={14} />
                        {workout.duration_minutes} min
                      </span>

                      <span className="flex items-center gap-1.5">
                        <Activity size={14} />
                        {workout.exercises.length} exercises
                      </span>

                      <span className="text-lime-300">
                        {expanded ? (
                          <ChevronUp size={17} />
                        ) : (
                          <ChevronDown size={17} />
                        )}
                      </span>
                    </div>
                  </button>

                  {expanded && (
                    <div className="space-y-2 border-t border-white/[0.06] p-3 sm:p-4">
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            confirmDelete === workout.id
                              ? removeWorkout(workout.id)
                              : setConfirmDelete(workout.id)
                          }
                          onBlur={() => setConfirmDelete(null)}
                          className="min-h-10 rounded-lg px-3 text-xs font-semibold text-zinc-400 hover:text-red-300"
                        >
                          {confirmDelete === workout.id
                            ? "Confirm delete"
                            : "Delete workout"}
                        </button>
                      </div>
                      {workout.exercises.map((exercise, index) => (
                        <div
                          key={exercise.id}
                          className="rounded-xl border border-white/[0.06] bg-[#151916] p-3 sm:p-4"
                        >
                          <p className="text-sm font-semibold text-lime-300">
                            {index + 1}. {exercise.exercise_name}
                          </p>

                                                    {exercise.set_details.length > 0 ? (
                            <div className="mt-4 space-y-2">
                              <div className="grid grid-cols-4 gap-2 px-2 text-[10px] font-medium uppercase text-zinc-400">
                                <span>Set</span>
                                <span>Weight</span>
                                <span>{exerciseByName(exercise.exercise_name)?.timed ? "Time" : "Reps"}</span>
                                <span>Status</span>
                              </div>

                              {exercise.set_details.map((set) => (
                                <div
                                  key={set.id}
                                  className="grid grid-cols-4 items-center gap-2 rounded-lg bg-[#0c0f0d] p-3"
                                >
                                  <span className="text-xs font-semibold text-white">
                                    Set {set.set_number}
                                  </span>

                                  <span className="text-xs font-bold text-white">
                                    {format(set.weight_kg)}
                                  </span>

                                  <span className="text-xs font-bold text-white">
                                    {set.reps}
                                    {exerciseByName(exercise.exercise_name)?.timed && " sec"}
                                  </span>

                                  <span
                                    className={`text-[10px] font-semibold ${
                                      set.completed
                                        ? "text-lime-300"
                                        : "text-zinc-400"
                                    }`}
                                  >
                                    {set.completed ? "Completed" : "Skipped"}
                                  </span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="mt-3 grid grid-cols-3 gap-2">
                              <div className="rounded-lg bg-[#0c0f0d] p-2">
                                <p className="text-[10px] text-zinc-400">
                                  Sets
                                </p>
                                <p className="mt-1 text-sm font-bold text-white">
                                  {exercise.sets}
                                </p>
                              </div>

                              <div className="rounded-lg bg-[#0c0f0d] p-2">
                                <p className="text-[10px] text-zinc-400">
                                  Reps (average)
                                </p>
                                <p className="mt-1 text-sm font-bold text-white">
                                  {exercise.reps}
                                </p>
                              </div>

                              <div className="rounded-lg bg-[#0c0f0d] p-2">
                                <p className="text-[10px] text-zinc-400">
                                  Weight (average)
                                </p>
                                <p className="mt-1 text-sm font-bold text-white">
                                  {format(exercise.weight_kg)}
                                </p>
                              </div>
                            </div>
                          )}

                          {exercise.notes && (
                            <p className="mt-3 text-xs text-zinc-400">
                              {exercise.notes}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <p className="text-center text-[10px] leading-5 text-zinc-400">
        Workout statistics are calculated from your saved exercise records.
        Calorie values are estimates when supplied.
      </p>
    </div>
  );
}
