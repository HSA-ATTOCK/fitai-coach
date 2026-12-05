"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Dumbbell, Pencil, Play, Plus, Sparkles, Trash2 } from "lucide-react";

import { ExerciseFigure } from "@/components/workout/exercise-figure";
import { PlanMaker } from "@/components/workout/plan-maker";
import { onDataUpdated } from "@/lib/data-events";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";
import { deletePlan, listPlans, type WorkoutPlan } from "@/lib/workout/api";
import {
  CATEGORIES,
  EXERCISES,
  inGroup,
  TEMPLATES,
  exerciseById,
  exerciseByName,
} from "@/lib/workout/exercises";
import {
  planEntry,
  startWorkout,
  useDraft,
  workoutTotals,
  type PlanExercise,
} from "@/lib/workout/store";

const HOME = EXERCISES.filter((exercise) => inGroup(exercise, "home"));
const HOME_COUNT = HOME.length;
const HOME_PREVIEW = ["push-ups", "bodyweight-squat", "glute-bridge"].flatMap(
  (id) => HOME.find((exercise) => exercise.id === id) ?? [],
);

function PlanCard({
  name,
  detail,
  exercises,
  onStart,
  children,
}: {
  name: string;
  detail: string;
  exercises: PlanExercise[];
  onStart: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`flex rounded-2xl border border-white/[0.07] bg-[#0c0f0d] p-3 sm:flex-col sm:items-stretch sm:p-4 ${
        children ? "flex-col" : "items-center gap-3 sm:gap-0"
      }`}
    >
      <div
        className={`flex shrink-0 -space-x-2 ${
          children ? "" : "max-sm:space-x-0 max-sm:*:nth-[n+2]:hidden"
        }`}
      >
        {exercises.slice(0, 4).map((entry, index) => {
          const info = exerciseByName(entry.exercise_name);

          return (
            <span
              key={index}
              className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#171b18]"
            >
              {info ? (
                <ExerciseFigure
                  exercise={info}
                  className="w-full"
                />
              ) : (
                <Dumbbell size={18} className="text-zinc-400" />
              )}
            </span>
          );
        })}
      </div>

      <div className={`min-w-0 sm:mt-3 ${children ? "mt-3" : "flex-1"}`}>
        <h3 className="text-sm font-bold text-white">{name}</h3>
        <p className="mt-1 text-xs leading-4 text-zinc-400">{detail}</p>
      </div>

      <div className={`flex shrink-0 gap-2 sm:mt-4 ${children ? "mt-4" : ""}`}>
        <button
          type="button"
          onClick={onStart}
          disabled={exercises.length === 0}
          aria-label={`Start ${name}`}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-lime-300 px-3 text-xs font-bold text-zinc-950 transition hover:bg-lime-200 disabled:opacity-40"
        >
          <Play size={14} /> Start
        </button>
        {children}
      </div>
    </div>
  );
}

export function WorkoutHub() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const userId = useUserId();
  const draft = useDraft(userId);

  const [plans, setPlans] = useState<WorkoutPlan[]>([]);
  const [plansError, setPlansError] = useState("");
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [madeCount, setMadeCount] = useState(0);
  const plansRef = useRef<HTMLElement>(null);

  // Opened from the dashboard with ?plan=new.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("plan") !== "new") return;
    const timer = window.setTimeout(() => {
      window.history.replaceState(null, "", window.location.pathname);
      setMaking(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const loadPlans = useCallback(async () => {
    if (!userId) return;

    try {
      setPlans(await listPlans(supabase, userId));
      setPlansError("");
    } catch (error) {
      setPlansError(
        error instanceof Error ? error.message : "Unable to load your plans.",
      );
    }
  }, [supabase, userId]);

  useEffect(() => {
    const timer = window.setTimeout(loadPlans, 0);
    const unsubscribe = onDataUpdated(loadPlans);

    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [loadPlans]);

  function start(name: string, exercises: PlanExercise[], fromPlan: boolean) {
    if (userId && startWorkout(userId, name, exercises, fromPlan)) {
      router.push("/workout");
    }
  }

  async function removePlan(id: string) {
    if (!userId) return;

    try {
      await deletePlan(supabase, userId, id);
      setPlans((current) => current.filter((plan) => plan.id !== id));
    } catch (error) {
      setPlansError(
        error instanceof Error ? error.message : "Unable to delete this plan.",
      );
    } finally {
      setConfirmId(null);
    }
  }

  const totals = draft && workoutTotals(draft.exercises);
  const smallButton =
    "flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-white/10 px-2 text-xs text-zinc-400 transition hover:text-white";

  return (
    <div className="space-y-8">
      {draft && totals ? (
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-lime-300/40 bg-lime-300/[0.07] p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-lime-300">
              Workout in progress
            </p>
            <h2 className="mt-1 text-lg font-bold text-white">{draft.name}</h2>
            <p className="mt-1 text-xs text-zinc-400">
              {totals.completed} of {totals.sets} sets done
            </p>
          </div>
          <Link
            href="/workout"
            className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-lime-300 px-6 text-sm font-bold text-zinc-950 hover:bg-lime-200"
          >
            <Play size={16} /> Resume workout
          </Link>
        </section>
      ) : (
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-lime-300/20 bg-[#111512] p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-white">Ready to train?</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Pick a muscle group, use a plan, or start empty and add exercises
              as you go.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link
              href="/exercise/build"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-sm sm:px-5 font-semibold text-zinc-200 hover:bg-white/5"
            >
              <Plus size={16} /> Create plan
            </Link>
            <button
              type="button"
              onClick={() => start("Strength Workout", [], false)}
              disabled={!userId}
              className="min-h-12 rounded-xl bg-lime-300 px-3 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-50 sm:px-6"
            >
              Start Workout
            </button>
          </div>
        </section>
      )}

      <section className="flex flex-col gap-4 rounded-2xl border border-lime-300/25 bg-gradient-to-br from-lime-300/[0.1] to-[#111512] p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lime-300 text-zinc-950">
            <Sparkles size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-bold text-white">A plan made for you</h2>
            <p className="mt-1 text-xs leading-5 text-zinc-400">
              FitAI chooses exercises for your goal, days, place and level. You
              can change any of them before saving.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMaking(true)}
          disabled={!userId}
          className="flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-lime-300 px-5 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-50"
        >
          <Sparkles size={16} aria-hidden="true" /> Make my plan
        </button>
      </section>

      {madeCount > 0 && (
        <p role="status" className="rounded-xl border border-lime-300/25 bg-lime-300/[0.06] p-3 text-sm text-lime-200">
          Saved {madeCount} {madeCount === 1 ? "workout" : "workouts"} to My
          plans. Press Start on one to begin.
        </p>
      )}

      {making && (
        <PlanMaker
          onClose={() => setMaking(false)}
          onSaved={(count) => {
            setMadeCount(count);
            window.setTimeout(() => plansRef.current?.scrollIntoView({ block: "start" }), 300);
          }}
        />
      )}

      <section>
        <h2 className="mb-4 text-base font-bold text-white">
          Choose a muscle group
        </h2>
        <div className="mb-3">
          <Link
            href="/exercise/build?category=home"
            className="group flex items-center gap-4 overflow-hidden rounded-2xl border border-lime-300/25 bg-gradient-to-r from-lime-300/[0.09] to-[#111512] p-4 transition hover:border-lime-300/50 sm:p-5"
          >
            <span className="flex shrink-0 -space-x-3">
              {HOME_PREVIEW.map((exercise) => (
                <span
                  key={exercise.id}
                  className="flex h-16 w-16 items-center overflow-hidden rounded-2xl border border-white/10 bg-[#151a16] sm:h-20 sm:w-20"
                >
                  <ExerciseFigure exercise={exercise} className="w-full" />
                </span>
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold text-white group-hover:text-lime-300">
                Home workouts
              </span>
              <span className="mt-1 block text-xs leading-5 text-zinc-400">
                {HOME_COUNT} exercises with no gym: your body, or dumbbells, a band
                or a kettlebell.
              </span>
            </span>
            <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-lime-300" />
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {CATEGORIES.map((category) => {
            const items = EXERCISES.filter(
              (exercise) => exercise.category === category.id,
            );

            return (
              <Link
                key={category.id}
                href={`/exercise/build?category=${category.id}`}
                className="group overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111512] transition last:col-span-2 max-md:last:flex max-md:last:items-center hover:border-lime-300/40 md:last:col-span-1"
              >
                <div className="bg-[#151a16] px-6 pt-2 max-md:group-last:w-1/2">
                  <ExerciseFigure
                    exercise={items[0]}
                    className="mx-auto w-full max-w-[170px]"
                  />
                </div>
                <div className="p-4">
                  <h3 className="text-sm font-bold text-white group-hover:text-lime-300">
                    {category.name}
                  </h3>
                  <p className="mt-1 text-xs leading-4 text-zinc-400">
                    {category.description}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-lime-300">
                    {items.length} exercises
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section ref={plansRef} className="scroll-mt-20">
        <h2 className="mb-4 text-base font-bold text-white">My plans</h2>

        {plansError && (
          <p
            role="alert"
            className="mb-3 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-xs text-amber-200"
          >
            {plansError}
          </p>
        )}

        {plans.length === 0 ? (
          !plansError && (
            <p className="rounded-2xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
              No saved plans yet. Create one and reuse it any day.
            </p>
          )
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <PlanCard
                key={plan.id}
                name={plan.name}
                detail={`${plan.exercises.length} exercises · ${plan.exercises.reduce((sum, entry) => sum + entry.sets, 0)} sets`}
                exercises={plan.exercises}
                onStart={() => start(plan.name, plan.exercises, true)}
              >
                <Link
                  href={`/exercise/build?plan=${plan.id}`}
                  aria-label={`Edit ${plan.name}`}
                  className={smallButton}
                >
                  <Pencil size={14} />
                </Link>
                <button
                  type="button"
                  aria-label={
                    confirmId === plan.id
                      ? `Confirm delete ${plan.name}`
                      : `Delete ${plan.name}`
                  }
                  onClick={() =>
                    confirmId === plan.id
                      ? removePlan(plan.id)
                      : setConfirmId(plan.id)
                  }
                  onBlur={() => setConfirmId(null)}
                  className={`${smallButton} hover:text-red-300`}
                >
                  {confirmId === plan.id ? "Delete?" : <Trash2 size={14} />}
                </button>
              </PlanCard>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-4 text-base font-bold text-white">
          Ready-made workouts
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {TEMPLATES.map((template) => {
            const exercises = template.exercises.flatMap((id) => {
              const info = exerciseById(id);
              return info ? [planEntry(info.name)] : [];
            });

            return (
              <PlanCard
                key={template.name}
                name={template.name}
                detail={`${template.focus} · ${exercises.length} exercises`}
                exercises={exercises}
                onStart={() => start(template.name, exercises, true)}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
