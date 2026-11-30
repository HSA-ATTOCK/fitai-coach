"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Dumbbell,
  Play,
  Save,
  Trash2,
} from "lucide-react";

import { ExerciseFigure } from "@/components/workout/exercise-figure";
import { ExerciseLibrary } from "@/components/workout/exercise-library";
import { NumberField } from "@/components/workout/number-field";
import { WeightField } from "@/components/workout/weight-field";
import { notifyDataUpdated } from "@/lib/data-events";
import { useUnits } from "@/lib/hooks/use-units";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";
import { listPlans, savePlan } from "@/lib/workout/api";
import {
  exerciseByName,
  isCategory,
  type CategoryId,
} from "@/lib/workout/exercises";
import { planEntry, startWorkout, type PlanExercise } from "@/lib/workout/store";

const DEFAULT_NAME = "My Workout";

type Item = PlanExercise & { key: string };

const toItem = (entry: PlanExercise): Item => ({
  ...entry,
  key: crypto.randomUUID(),
});

const toPlan = (items: Item[]): PlanExercise[] =>
  items.map(({ exercise_name, sets, reps, weight_kg, rest_seconds }) => ({
    exercise_name,
    sets,
    reps,
    weight_kg,
    rest_seconds,
  }));

function Builder({
  planId,
  category,
}: {
  planId: string | null;
  category: CategoryId;
}) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const userId = useUserId();
  const { label: unitLabel } = useUnits();

  const [name, setName] = useState(DEFAULT_NAME);
  const [items, setItems] = useState<Item[]>([]);
  const [ready, setReady] = useState(planId === null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!planId || !userId || ready) return;
    let active = true;

    async function load(user: string) {
      try {
        const plans = await listPlans(supabase, user);
        if (!active) return;

        const plan = plans.find((entry) => entry.id === planId);
        if (!plan) throw new Error("This plan could not be found.");

        setName(plan.name);
        setItems(plan.exercises.map(toItem));
        setReady(true);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load this plan.",
          );
        }
      }
    }

    load(userId);

    return () => {
      active = false;
    };
  }, [planId, userId, ready, supabase]);

  function change(key: string, values: Partial<PlanExercise>) {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...values } : item)),
    );
  }

  function move(index: number, offset: number) {
    setItems((current) => {
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(index + offset, 0, item);
      return next;
    });
  }

  function leave(path: string) {
    // The router can keep this page alive, so clear it for the next plan.
    if (planId) setReady(false);
    setItems([]);
    setName(DEFAULT_NAME);
    setError("");
    router.push(path);
  }

  function start() {
    if (
      userId &&
      startWorkout(
        userId,
        name.trim() || DEFAULT_NAME,
        toPlan(items),
        planId !== null,
      )
    ) {
      leave("/workout");
    }
  }

  async function save() {
    if (!userId || saving) return;

    if (!name.trim()) {
      setError("Give your plan a name.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await savePlan(supabase, userId, {
        id: planId ?? undefined,
        name,
        exercises: toPlan(items),
      });
      notifyDataUpdated();
      leave("/exercise");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save this plan.",
      );
    } finally {
      setSaving(false);
    }
  }

  const panelRef = useRef<HTMLElement>(null);
  const [panelSeen, setPanelSeen] = useState(false);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;

    const observer = new IntersectionObserver(([entry]) =>
      setPanelSeen(entry.isIntersecting),
    );
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  const disabled = !ready || !userId || items.length === 0 || saving;
  const iconButton =
    "flex h-11 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:text-white disabled:opacity-25 sm:w-11";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <ExerciseLibrary
        category={category}
        onCategoryChange={(next) =>
          router.replace(
            `/exercise/build?category=${next}${planId ? `&plan=${planId}` : ""}`,
            { scroll: false },
          )
        }
        selected={items.map((item) => item.exercise_name)}
        onPick={(picked) => {
          const entry = planEntry(picked);
          setItems((current) =>
            current.some(
              (item) =>
                item.exercise_name.toLowerCase() ===
                entry.exercise_name.toLowerCase(),
            )
              ? current
              : [...current, toItem(entry)],
          );
        }}
      />

      <section
        ref={panelRef}
        aria-label="Your workout"
        className="scroll-mt-20 rounded-2xl border border-lime-300/20 bg-[#111512] p-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto"
      >
        <label
          htmlFor="plan-name"
          className="mb-2 block text-xs font-semibold text-zinc-400"
        >
          Workout name
        </label>
        <input
          id="plan-name"
          value={name}
          maxLength={100}
          onChange={(event) => setName(event.target.value)}
          className="min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm text-white outline-none focus:border-lime-300"
        />

        {error && (
          <p role="alert" className="mt-3 text-xs text-red-300">
            {error}
          </p>
        )}

        <div className="mt-4 space-y-3">
          {items.length === 0 && (
            <p className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
              {ready ? "Tap exercises to add them here." : "Loading plan..."}
            </p>
          )}

          {items.map((item, index) => {
            const info = exerciseByName(item.exercise_name);

            return (
              <div
                key={item.key}
                className="rounded-xl border border-white/[0.07] bg-[#0c0f0d] p-3"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#171b18]">
                    {info ? (
                      <ExerciseFigure
                        exercise={info}
                        className="w-full"
                      />
                    ) : (
                      <Dumbbell size={16} className="text-zinc-400" />
                    )}
                  </span>
                  <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold leading-5 text-white">
                    {item.exercise_name}
                  </p>
                  <button
                    type="button"
                    aria-label={`Move ${item.exercise_name} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className={iconButton}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${item.exercise_name} down`}
                    disabled={index === items.length - 1}
                    onClick={() => move(index, 1)}
                    className={iconButton}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${item.exercise_name}`}
                    onClick={() =>
                      setItems((current) =>
                        current.filter((entry) => entry.key !== item.key),
                      )
                    }
                    className={`${iconButton} hover:text-red-300`}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {(
                    [
                      ["sets", "Sets", 1, 20, 1],
                      ["reps", info?.timed ? "Seconds" : "Reps", 1, info?.timed ? 7200 : 1000, info?.timed ? 5 : 1],
                      ["rest_seconds", "Rest (sec)", 0, 600, 15],
                    ] as const
                  ).map(([field, label, min, max, step]) => (
                    <div key={field}>
                      <p className="mb-1 text-[11px] uppercase tracking-wider text-zinc-400">
                        {label}
                      </p>
                      <NumberField
                        label={`${item.exercise_name} ${label}`}
                        value={item[field]}
                        min={min}
                        max={max}
                        step={step}
                        integer
                        onChange={(value) => change(item.key, { [field]: value })}
                      />
                    </div>
                  ))}
                  <div>
                    <p className="mb-1 text-[11px] uppercase tracking-wider text-zinc-400">
                      Weight ({unitLabel})
                    </p>
                    <WeightField
                      label={`${item.exercise_name} Weight`}
                      kg={item.weight_kg}
                      onChange={(weight_kg) => change(item.key, { weight_kg })}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={save}
            disabled={disabled}
            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 text-sm font-semibold text-zinc-200 hover:bg-white/5 disabled:opacity-40"
          >
            <Save size={16} /> {saving ? "Saving..." : "Save plan"}
          </button>
          <button
            type="button"
            onClick={start}
            disabled={disabled}
            className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-40"
          >
            <Play size={16} /> Start
          </button>
        </div>
      </section>

      {/* The panel is far below the list on phones. */}
      {items.length > 0 && !panelSeen && (
        <button
          type="button"
          onClick={() => panelRef.current?.scrollIntoView({ block: "start" })}
          className="fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 flex min-h-13 items-center justify-between rounded-2xl bg-lime-300 px-5 text-sm font-bold text-zinc-950 shadow-2xl shadow-black/70 md:bottom-5 md:left-[266px] lg:hidden"
        >
          {items.length} {items.length === 1 ? "exercise" : "exercises"}
          <span className="flex items-center gap-2">
            Review &amp; start <ArrowDown size={16} aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  );
}

function BuildContent() {
  const params = useSearchParams();
  const planId = params.get("plan");
  const requested = params.get("category");

  return (
    <Builder
      key={planId ?? "new"}
      planId={planId}
      category={isCategory(requested) ? requested : "chest"}
    />
  );
}

export default function BuildWorkoutPage() {
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-6">
      <div>
        <Link
          href="/exercise"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-zinc-400 hover:text-white"
        >
          <ArrowLeft size={14} /> Exercise
        </Link>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">
          Build your workout
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Choose exercises, set your targets, then start now or save it for
          later.
        </p>
      </div>

      <Suspense
        fallback={<p className="text-sm text-zinc-400">Loading exercises...</p>}
      >
        <BuildContent />
      </Suspense>
    </div>
  );
}
