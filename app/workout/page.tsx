"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Dumbbell,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from "lucide-react";

import { Dialog } from "@/components/ui/dialog";
import { ExerciseDemo, ExerciseFigure } from "@/components/workout/exercise-figure";
import { ExerciseGuideDialog, FocusAreas } from "@/components/workout/exercise-guide";
import { ExerciseLibrary } from "@/components/workout/exercise-library";
import { HoldTimer } from "@/components/workout/hold-timer";
import { NumberField } from "@/components/workout/number-field";
import { prepareSound, RestTimer } from "@/components/workout/rest-timer";
import { WeightField } from "@/components/workout/weight-field";
import {
  describeRecord,
  newRecords,
  type DoneSet,
  type PersonalRecord,
} from "@/lib/achievements";
import { loadSets } from "@/lib/achievements-data";
import { notifyDataUpdated } from "@/lib/data-events";
import { useUnits } from "@/lib/hooks/use-units";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";
import {
  fetchRecentSets,
  savePlan,
  saveWorkout,
  type LastSet,
} from "@/lib/workout/api";
import { exerciseByName, type GroupId } from "@/lib/workout/exercises";
import { progress } from "@/lib/workout/progression";
import {
  completeSet,
  nextSet,
  planEntry,
  planFromDraft,
  setDraft,
  toDraftExercise,
  updateDraft,
  useDraft,
  workoutTotals,
  type DraftExercise,
  type DraftSet,
  type WorkoutDraft,
} from "@/lib/workout/store";

interface Summary {
  name: string;
  minutes: number;
  fromPlan: boolean;
  exercises: DraftExercise[];
  startedAt: number;
}

const isTimed = (name: string) => exerciseByName(name)?.timed ?? false;

function describeSet(
  name: string,
  set: LastSet,
  format: (kg: number) => string,
) {
  const amount = isTimed(name) ? `${set.reps} sec` : `${set.reps} reps`;
  return set.weight_kg > 0 ? `${format(set.weight_kg)} × ${amount}` : amount;
}

/** Why today's numbers differ from the plan, in plain words. */
function progressionText(
  exercise: DraftExercise,
  format: (kg: number) => string,
) {
  const p = exercise.progression;
  if (!p) return "";
  const unit = isTimed(exercise.exercise_name) ? "seconds" : "reps";

  if (p.weight > 0) {
    if (p.change === "up") return `You did every rep last time, so the weight goes up to ${format(p.weight)}.`;
    if (p.why === "missed-twice") return `Two hard sessions in a row: ${format(p.weight)} today, then build back up.`;
    if (p.change === "down") return `Last time was hard, so ${format(p.weight)} today. Build back with good form.`;
    return `Same weight as last time, ${format(p.weight)}. Aim for ${p.reps} reps on every set.`;
  }
  if (p.change === "up") return `You did every rep last time: ${p.reps} ${unit} per set today.`;
  if (p.change === "down") return `Last time was hard: ${p.reps} ${unit} per set today, then build back up.`;
  return `Aim for ${p.reps} ${unit} on every set.`;
}

function Elapsed({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);

    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);

  const seconds =
    now === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
  const hours = Math.floor(seconds / 3600);
  const pad = (value: number) => String(value).padStart(2, "0");

  return (
    <span className="tabular-nums">
      {hours > 0 && `${hours}:`}
      {pad(Math.floor(seconds / 60) % 60)}:{pad(seconds % 60)}
    </span>
  );
}

/** Keeps the screen on during a workout where the browser supports it. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let active = true;

    async function request() {
      try {
        if (document.visibilityState !== "visible") return;
        const next = await navigator.wakeLock?.request("screen");
        if (active) lock = next ?? null;
        else void next?.release();
      } catch {
        // Not supported or refused, for example on low battery.
      }
    }

    request();
    document.addEventListener("visibilitychange", request);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}

function LiveWorkout({
  userId,
  draft,
  onFinished,
  onDiscard,
}: {
  userId: string;
  draft: WorkoutDraft;
  onFinished: (summary: Summary) => void;
  onDiscard: () => void;
}) {
  const [supabase] = useState(() => createClient());
  // The last two sessions of each exercise, and the names they were loaded for.
  const [history, setHistory] = useState<{ names: string[]; sets: Record<string, LastSet[][]> } | null>(null);
  const [picking, setPicking] = useState(draft.exercises.length === 0);
  const [category, setCategory] = useState<GroupId>("chest");
  const [confirm, setConfirm] = useState<"discard" | "finish" | null>(null);
  const [saving, setSaving] = useState(false);
  const [guide, setGuide] = useState(false);
  const [error, setError] = useState("");
  const cardRef = useRef<HTMLElement>(null);

  const { label: unitLabel, format, fromKg, incrementKg } = useUnits();

  useWakeLock();

  const names = draft.exercises.map((exercise) => exercise.exercise_name);
  const nameKey = JSON.stringify(names);

  useEffect(() => {
    let active = true;

    const wanted = JSON.parse(nameKey) as string[];
    fetchRecentSets(supabase, userId, wanted)
      .then((result) => {
        if (active) setHistory({ names: wanted, sets: result });
      })
      .catch((err) => {
        console.error("Previous sets could not be loaded:", err);
        if (active) setHistory({ names: wanted, sets: {} });
      });

    return () => {
      active = false;
    };
  }, [supabase, userId, nameKey]);

  // Today's numbers follow the last sessions: more after success, less after a struggle.
  useEffect(() => {
    if (!history) return;
    const ready = (exercise: DraftExercise) =>
      exercise.progression === undefined && history.names.includes(exercise.exercise_name);
    if (!draft.exercises.some(ready)) return;

    updateDraft(userId, (value) => ({
      ...value,
      exercises: value.exercises.map((exercise) => {
        if (!ready(exercise)) return exercise;
        if (exercise.sets.some((set) => set.completed)) return { ...exercise, progression: null };

        const info = exerciseByName(exercise.exercise_name);
        const first = exercise.sets[0];
        const next = progress({
          target: { reps: first.reps, sets: exercise.sets.length },
          history: history.sets[exercise.exercise_name] ?? [],
          timed: info?.timed ?? false,
          lower: info?.category === "lower",
          incrementKg,
        });
        if (!next) return { ...exercise, progression: null };

        return {
          ...exercise,
          sets: exercise.sets.map((set) => ({ ...set, weight_kg: next.weight, reps: next.reps })),
          progression: { ...next, planWeight: first.weight_kg, planReps: first.reps },
        };
      }),
    }));
  }, [history, draft.exercises, userId, incrementKg]);

  const lastSets: Record<string, LastSet[]> = Object.fromEntries(
    Object.entries(history?.sets ?? {}).map(([name, list]) => [name, list[0]]),
  );

  const totals = workoutTotals(draft.exercises);
  const next = nextSet(draft);
  const current =
    draft.exercises.find((exercise) => exercise.id === draft.currentId) ??
    draft.exercises[0];

  function editExercise(
    id: string,
    change: (exercise: DraftExercise) => DraftExercise,
  ) {
    updateDraft(userId, (value) => ({
      ...value,
      exercises: value.exercises.map((exercise) =>
        exercise.id === id ? change(exercise) : exercise,
      ),
    }));
  }

  function editSet(exerciseId: string, setId: string, values: Partial<DraftSet>) {
    editExercise(exerciseId, (exercise) => ({
      ...exercise,
      sets: exercise.sets.map((set) =>
        set.id === setId ? { ...set, ...values } : set,
      ),
    }));
  }

  function complete(exerciseId: string, setId: string) {
    prepareSound();
    updateDraft(userId, (value) =>
      completeSet(value, exerciseId, setId, Date.now()),
    );
    setError("");
  }

  function addExercise(name: string) {
    const exercise = toDraftExercise(planEntry(name));

    updateDraft(userId, (value) => ({
      ...value,
      currentId: nextSet(value) ? value.currentId : exercise.id,
      exercises: [...value.exercises, exercise],
    }));
  }

  function removeExercise(id: string) {
    updateDraft(userId, (value) => {
      const exercises = value.exercises.filter((exercise) => exercise.id !== id);
      return {
        ...value,
        exercises,
        currentId: exercises[0]?.id ?? null,
        rest: exercises.length === 0 ? null : value.rest,
      };
    });
  }

  async function finish() {
    if (totals.completed === 0) {
      setConfirm(null);
      setError("Complete at least one set before finishing.");
      return;
    }

    if (next && confirm !== "finish") {
      setConfirm("finish");
      return;
    }

    setConfirm(null);
    setSaving(true);
    setError("");

    try {
      const minutes = await saveWorkout(supabase, userId, draft);

      onFinished({
        name: draft.name,
        minutes,
        fromPlan: draft.fromPlan,
        exercises: draft.exercises,
        startedAt: draft.startedAt,
      });
      setDraft(userId, null);
      notifyDataUpdated();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save your workout.",
      );
      setSaving(false);
    }
  }

  const info = current && exerciseByName(current.exercise_name);
  const timed = info?.timed ?? false;
  const last = current && lastSets[current.exercise_name];
  const changed =
    current?.progression &&
    (current.progression.weight !== current.progression.planWeight ||
      current.progression.reps !== current.progression.planReps);
  const currentNext = next && next.exercise.id === current?.id ? next : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <h1 className="sr-only">Workout in progress</h1>
      <header className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/exercise"
            className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white"
          >
            <ArrowLeft size={15} /> Keep for later
          </Link>
          <p className="text-sm font-bold text-lime-300">
            <Elapsed startedAt={draft.startedAt} />
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            aria-label="Workout name"
            value={draft.name}
            maxLength={100}
            onChange={(event) =>
              updateDraft(userId, (value) => ({
                ...value,
                name: event.target.value,
              }))
            }
            className="min-w-0 flex-1 rounded-xl border border-transparent bg-transparent min-h-11 py-1 text-2xl font-bold text-white outline-none focus:border-white/10 focus:px-3 sm:text-3xl"
          />
          <div className="flex gap-2 *:flex-1 sm:*:flex-none">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                confirm === "discard"
                  ? onDiscard()
                  : setConfirm("discard")
              }
              onBlur={() => setConfirm(null)}
              className="min-h-11 rounded-xl border border-white/10 px-4 text-sm font-semibold text-zinc-400 hover:border-red-400/40 hover:text-red-300 disabled:opacity-40"
            >
              {confirm === "discard" ? "Confirm discard" : "Discard"}
            </button>
            <button
              type="button"
              disabled={saving || draft.exercises.length === 0}
              onClick={finish}
              className="min-h-11 rounded-xl bg-lime-300 px-5 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-40"
            >
              {saving
                ? "Saving..."
                : confirm === "finish"
                  ? `Skip ${totals.sets - totals.completed} sets & finish`
                  : "Finish workout"}
            </button>
          </div>
        </div>

        <div>
          <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-lime-300 transition-all"
              style={{
                width: `${totals.sets ? (totals.completed / totals.sets) * 100 : 0}%`,
              }}
            />
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            {totals.completed} of {totals.sets} sets ·{" "}
            {Math.round(fromKg(totals.volume)).toLocaleString()} {unitLabel} lifted
          </p>
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-400/20 bg-red-400/5 p-3 text-sm text-red-300"
        >
          {error}
        </p>
      )}

      {draft.exercises.length > 0 && (
        <nav
          aria-label="Exercises in this workout"
          className="flex gap-2 overflow-x-auto pb-1"
        >
          {draft.exercises.map((exercise) => {
            const item = exerciseByName(exercise.exercise_name);
            const done = exercise.sets.filter((set) => set.completed).length;
            const isCurrent = exercise.id === current?.id;

            return (
              <button
                key={exercise.id}
                type="button"
                aria-current={isCurrent ? "step" : undefined}
                onClick={() => {
                  updateDraft(userId, (value) => ({
                    ...value,
                    currentId: exercise.id,
                  }));
                  cardRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "nearest",
                  });
                }}
                className={`w-28 shrink-0 rounded-xl border p-2 text-left transition ${
                  isCurrent
                    ? "border-lime-300 bg-lime-300/10"
                    : "border-white/[0.07] bg-[#111512] hover:border-white/20"
                }`}
              >
                <span className="flex h-14 items-center justify-center">
                  {item ? (
                    <ExerciseFigure
                      exercise={item}
                      className="h-full"
                    />
                  ) : (
                    <Dumbbell size={20} className="text-zinc-400" />
                  )}
                </span>
                <span className="mt-1 line-clamp-2 block text-xs font-semibold leading-4 text-white">
                  {exercise.exercise_name}
                </span>
                <span
                  className={`text-xs ${done === exercise.sets.length ? "text-lime-300" : "text-zinc-400"}`}
                >
                  {done}/{exercise.sets.length} sets
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPicking(true)}
            className="flex w-24 shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 text-xs font-semibold text-zinc-400 hover:text-lime-300"
          >
            <Plus size={18} /> Add
          </button>
        </nav>
      )}

      {current ? (
        <section
          ref={cardRef}
          className="grid gap-5 rounded-2xl border border-white/[0.07] bg-[#111512] p-4 sm:p-6 md:grid-cols-[300px_minmax(0,1fr)]"
        >
          <div>
            <div className="rounded-2xl bg-[#0c0f0d] p-2 md:p-4">
              {info ? (
                <ExerciseDemo
                  key={info.id}
                  exercise={info}
                  label={`Demonstration of ${info.name}`}
                  className="mx-auto w-full max-w-[220px] md:max-w-[280px]"
                />
              ) : (
                <div className="flex h-44 items-center justify-center">
                  <Dumbbell size={40} className="text-zinc-400" />
                </div>
              )}
            </div>
            {info && (
              <>
                <p className="mt-3 text-xs font-semibold text-lime-300">
                  {info.muscle} · {info.gear}
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-400">
                  {info.cue}
                </p>
                <div className="mt-3">
                  <FocusAreas exercise={info} />
                </div>
                <button
                  type="button"
                  onClick={() => setGuide(true)}
                  className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 text-sm font-semibold text-zinc-200 hover:bg-white/5"
                >
                  <BookOpen size={16} aria-hidden="true" /> How to do it
                </button>
                {guide && (
                  <ExerciseGuideDialog
                    exercise={info}
                    onClose={() => setGuide(false)}
                  />
                )}
              </>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-xl font-bold text-white">
                {current.exercise_name}
              </h2>
              <button
                type="button"
                aria-label={`Remove ${current.exercise_name} from workout`}
                onClick={() => {
                  if (
                    !current.sets.some((set) => set.completed) ||
                    window.confirm(
                      `Remove ${current.exercise_name} and its completed sets?`,
                    )
                  ) {
                    removeExercise(current.id);
                  }
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:text-red-300"
              >
                <Trash2 size={16} />
              </button>
            </div>

            {last && (
              <p className="mt-1 text-xs text-zinc-400">
                Last time:{" "}
                {last
                  .map((set) => describeSet(current.exercise_name, set, format))
                  .join(", ")}
              </p>
            )}

            {current.progression && (
              <div
                className={`mt-3 rounded-xl border px-3 py-2.5 text-xs ${
                  current.progression.change === "down"
                    ? "border-amber-300/25 bg-amber-300/5 text-amber-100"
                    : "border-lime-300/25 bg-lime-300/5 text-lime-100"
                }`}
              >
                <p className="flex gap-2">
                  {current.progression.change === "up" ? (
                    <TrendingUp size={15} className="mt-0.5 shrink-0 text-lime-300" aria-hidden="true" />
                  ) : current.progression.change === "down" ? (
                    <TrendingDown size={15} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
                  ) : (
                    <Sparkles size={15} className="mt-0.5 shrink-0 text-lime-300" aria-hidden="true" />
                  )}
                  <span>{progressionText(current, format)}</span>
                </p>
                {changed && !current.sets.some((set) => set.completed) && (
                  <button
                    type="button"
                    onClick={() =>
                      editExercise(current.id, (exercise) => ({
                        ...exercise,
                        progression: null,
                        sets: exercise.sets.map((set) =>
                          set.completed
                            ? set
                            : {
                                ...set,
                                weight_kg: exercise.progression?.planWeight ?? set.weight_kg,
                                reps: exercise.progression?.planReps ?? set.reps,
                              },
                        ),
                      }))
                    }
                    className="mt-1 min-h-11 font-semibold text-zinc-300 underline underline-offset-2 hover:text-white"
                  >
                    Use the plan&apos;s numbers
                  </button>
                )}
              </div>
            )}

            <div className="mt-4 grid grid-cols-[22px_minmax(0,1fr)_minmax(0,1fr)_44px] sm:grid-cols-[28px_minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              <span>Set</span>
              <span className="text-center">Weight ({unitLabel})</span>
              <span className="text-center">{timed ? "Seconds" : "Reps"}</span>
              <span className="sr-only">Done</span>
            </div>

            <div className="mt-2 space-y-2">
              {current.sets.map((set, index) => {
                const isNext = currentNext?.set.id === set.id;

                return (
                  <div
                    key={set.id}
                    className={`grid grid-cols-[22px_minmax(0,1fr)_minmax(0,1fr)_44px] sm:grid-cols-[28px_minmax(0,1fr)_minmax(0,1fr)_44px] items-center gap-2 rounded-xl p-1 ${
                      isNext
                        ? "bg-lime-300/10 ring-1 ring-lime-300/40"
                        : set.completed
                          ? "opacity-60"
                          : ""
                    }`}
                  >
                    <span className="text-center text-sm font-bold text-zinc-300">
                      {index + 1}
                    </span>
                    <WeightField
                      label={`Set ${index + 1} weight`}
                      kg={set.weight_kg}
                      onChange={(weight_kg) =>
                        editSet(current.id, set.id, { weight_kg })
                      }
                    />
                    <NumberField
                      label={`Set ${index + 1} ${timed ? "seconds" : "reps"}`}
                      value={set.reps}
                      min={1}
                      max={timed ? 7200 : 1000}
                      step={timed ? 5 : 1}
                      integer
                      onChange={(reps) => editSet(current.id, set.id, { reps })}
                    />
                    <button
                      type="button"
                      aria-pressed={set.completed}
                      aria-label={
                        set.completed
                          ? `Undo set ${index + 1}`
                          : `Complete set ${index + 1}`
                      }
                      onClick={() =>
                        set.completed
                          ? editSet(current.id, set.id, { completed: false })
                          : complete(current.id, set.id)
                      }
                      className={`flex h-11 w-11 items-center justify-center rounded-xl transition ${
                        set.completed
                          ? "bg-lime-300 text-zinc-950"
                          : "border border-white/15 text-zinc-400 hover:border-lime-300 hover:text-lime-300"
                      }`}
                    >
                      <Check size={18} />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-4">
                <button
                  type="button"
                  onClick={() =>
                    editExercise(current.id, (exercise) => ({
                      ...exercise,
                      sets: [
                        ...exercise.sets,
                        {
                          ...exercise.sets[exercise.sets.length - 1],
                          id: crypto.randomUUID(),
                          completed: false,
                        },
                      ],
                    }))
                  }
                  className="min-h-11 min-w-11 text-xs font-bold text-lime-300 hover:text-lime-200"
                >
                  + Add set
                </button>
                {current.sets.length > 1 &&
                  !current.sets[current.sets.length - 1].completed && (
                    <button
                      type="button"
                      onClick={() =>
                        editExercise(current.id, (exercise) => ({
                          ...exercise,
                          sets: exercise.sets.slice(0, -1),
                        }))
                      }
                      className="min-h-11 text-xs font-bold text-zinc-400 hover:text-white"
                    >
                      Remove last
                    </button>
                  )}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-zinc-400">Rest (sec)</span>
                <div className="w-32">
                  <NumberField
                    label="Rest seconds"
                    value={current.rest_seconds}
                    min={0}
                    max={600}
                    step={15}
                    integer
                    onChange={(rest_seconds) =>
                      editExercise(current.id, (exercise) => ({
                        ...exercise,
                        rest_seconds,
                      }))
                    }
                  />
                </div>
              </div>
            </div>

            {currentNext && timed && (
              <HoldTimer
                key={`${currentNext.set.id}-${currentNext.set.reps}`}
                seconds={currentNext.set.reps}
                onDone={() => complete(current.id, currentNext.set.id)}
              />
            )}

            {currentNext ? (
              <button
                type="button"
                onClick={() => complete(current.id, currentNext.set.id)}
                className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-lime-300 text-base font-bold text-zinc-950 hover:bg-lime-200"
              >
                <Check size={20} /> Complete set {currentNext.setIndex + 1}
              </button>
            ) : next ? (
              <button
                type="button"
                onClick={() =>
                  updateDraft(userId, (value) => ({
                    ...value,
                    currentId: next.exercise.id,
                  }))
                }
                className="mt-5 min-h-14 w-full rounded-2xl border border-lime-300/40 text-base font-bold text-lime-300 hover:bg-lime-300/5"
              >
                Next exercise: {next.exercise.exercise_name}
              </button>
            ) : (
              <div className="mt-5 rounded-2xl border border-lime-300/30 bg-lime-300/5 p-4 text-center text-sm font-semibold text-lime-200">
                All sets done. Finish the workout or add another exercise.
              </div>
            )}
          </div>
        </section>
      ) : (
        !picking && (
          <button
            type="button"
            onClick={() => setPicking(true)}
            className="flex min-h-40 w-full flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/15 text-sm font-semibold text-zinc-400 hover:text-lime-300"
          >
            <Plus size={24} /> Add your first exercise
          </button>
        )
      )}

      {draft.rest && next && (
        <RestTimer
          userId={userId}
          rest={draft.rest}
          next={`${next.exercise.exercise_name}, set ${next.setIndex + 1} of ${next.exercise.sets.length} (${describeSet(next.exercise.exercise_name, next.set, format)})`}
        />
      )}

      {picking && (
        <Dialog
          labelledBy="picker-title"
          onClose={() => setPicking(false)}
          className="max-w-5xl"
        >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 id="picker-title" className="text-lg font-bold text-white">
                Add exercises
              </h2>
              <button
                type="button"
                onClick={() => setPicking(false)}
                className="flex min-h-11 items-center gap-2 rounded-xl bg-lime-300 px-4 text-sm font-bold text-zinc-950"
              >
                {names.length > 0 ? "Done" : "Close"} <X size={15} />
              </button>
            </div>
            <ExerciseLibrary
              category={category}
              onCategoryChange={setCategory}
              selected={names}
              onPick={addExercise}
            />
        </Dialog>
      )}
    </div>
  );
}

function FinishedWorkout({
  userId,
  summary,
  onClose,
}: {
  userId: string;
  summary: Summary;
  onClose: () => void;
}) {
  const [supabase] = useState(() => createClient());
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const totals = workoutTotals(summary.exercises);
  const { label: unitLabel, fromKg, format } = useUnits();
  const [records, setRecords] = useState<PersonalRecord[]>([]);

  // Best sets of this workout that beat everything before it.
  useEffect(() => {
    let active = true;
    const now: DoneSet[] = summary.exercises.flatMap((exercise) =>
      exercise.sets
        .filter((set) => set.completed)
        .map((set) => ({
          exercise: exercise.exercise_name,
          reps: set.reps,
          weightKg: set.weight_kg,
          date: new Date().toISOString(),
        })),
    );
    if (now.length === 0) return;

    loadSets(supabase, userId, {
      names: [...new Set(now.map((set) => set.exercise))],
      before: new Date(summary.startedAt).toISOString(),
    })
      .then((before) => {
        if (active) setRecords(newRecords(before, now));
      })
      .catch((error) => console.error("Records could not be checked:", error));

    return () => {
      active = false;
    };
  }, [supabase, userId, summary]);

  async function save() {
    setSaving(true);

    try {
      await savePlan(supabase, userId, {
        name: summary.name.trim() || "My Workout",
        exercises: planFromDraft(summary.exercises),
      });
      setSaved(true);
      setMessage("Saved to My plans.");
      notifyDataUpdated();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save this plan.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg py-10 text-center">
      <CheckCircle2 size={56} className="mx-auto text-lime-300" />
      <h1 className="mt-4 text-3xl font-bold text-white">Workout saved</h1>
      <p className="mt-2 text-sm text-zinc-400">{summary.name}</p>

      <dl className="mt-6 grid grid-cols-3 gap-3">
        {[
          ["Minutes", summary.minutes],
          ["Sets", totals.completed],
          [
            `${unitLabel} lifted`,
            Math.round(fromKg(totals.volume)).toLocaleString(),
          ],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-2xl border border-white/[0.07] bg-[#111512] p-4"
          >
            <dt className="text-[11px] uppercase tracking-wider text-zinc-400">
              {label}
            </dt>
            <dd className="mt-2 text-2xl font-bold text-lime-300">{value}</dd>
          </div>
        ))}
      </dl>

      {records.length > 0 && (
        <section
          aria-label="New personal records"
          className="mt-6 rounded-2xl border border-lime-300/40 bg-lime-300/[0.08] p-4 text-left"
        >
          <p className="flex items-center gap-2 font-bold text-lime-300">
            <Trophy size={18} aria-hidden="true" />
            {records.length === 1 ? "New personal record!" : `${records.length} new personal records!`}
          </p>
          <ul className="mt-2 space-y-1 text-sm text-white">
            {records.map((record) => (
              <li key={record.exercise} className="flex justify-between gap-3">
                <span>{record.exercise}</span>
                <strong>{describeRecord(record, format)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      {message && (
        <p role="status" className="mt-4 text-sm text-zinc-300">
          {message}
        </p>
      )}

      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        {!summary.fromPlan && !saved && (
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="min-h-12 flex-1 rounded-xl border border-white/10 text-sm font-semibold text-zinc-200 hover:bg-white/5 disabled:opacity-40"
          >
            {saving ? "Saving..." : "Save as a plan"}
          </button>
        )}
        <Link
          href="/exercise"
          onNavigate={onClose}
          className="flex min-h-12 flex-1 items-center justify-center rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200"
        >
          Back to exercises
        </Link>
      </div>
    </div>
  );
}

export default function WorkoutPage() {
  const userId = useUserId();
  const draft = useDraft(userId);
  const [summary, setSummary] = useState<Summary | null>(null);

  if (userId && draft) {
    return (
      <LiveWorkout
        key={draft.startedAt}
        userId={userId}
        draft={draft}
        onFinished={setSummary}
        onDiscard={() => {
          setSummary(null);
          setDraft(userId, null);
        }}
      />
    );
  }

  if (userId && summary) {
    return (
      <FinishedWorkout
        userId={userId}
        summary={summary}
        onClose={() => setSummary(null)}
      />
    );
  }

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <Dumbbell size={36} className="text-zinc-400" />
      <p className="mt-4 text-sm text-zinc-400">
        {userId === undefined
          ? "Loading your workout..."
          : "No workout in progress."}
      </p>
      {userId !== undefined && (
        <Link
          href="/exercise"
          className="mt-5 flex min-h-12 items-center rounded-xl bg-lime-300 px-6 text-sm font-bold text-zinc-950 hover:bg-lime-200"
        >
          Choose a workout
        </Link>
      )}
    </div>
  );
}
