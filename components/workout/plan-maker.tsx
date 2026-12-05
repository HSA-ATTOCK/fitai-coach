"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Check,
  Info,
  LoaderCircle,
  Repeat2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { Dialog } from "@/components/ui/dialog";
import { ExerciseFigure } from "@/components/workout/exercise-figure";
import { ExerciseGuideDialog } from "@/components/workout/exercise-guide";
import { notifyDataUpdated } from "@/lib/data-events";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";
import { savePlan } from "@/lib/workout/api";
import { exerciseByName, type ExerciseInfo } from "@/lib/workout/exercises";
import { HOME_GEAR } from "@/lib/workout/home";
import {
  alternativesFor,
  dose,
  planByRules,
  replaceExercise,
  savedPlans,
  type PlanRequest,
  type WorkoutProgram,
} from "@/lib/workout/plan-rules";
import type { PlanExercise } from "@/lib/workout/store";

const DEFAULTS: PlanRequest = {
  days: 3,
  minutes: 45,
  place: "home",
  gear: [],
  level: "beginner",
  goal: "maintain",
  focus: "",
  avoid: "",
};

const GOALS = [
  ["lose", "Lose fat"],
  ["gain", "Build muscle"],
  ["maintain", "Stay fit"],
] as const;
const LEVEL_LABELS = [
  ["beginner", "Beginner", "New, or back after a long break"],
  ["intermediate", "Intermediate", "Training regularly for months"],
  ["advanced", "Advanced", "Years of steady training"],
] as const;
const MINUTES = [20, 30, 45, 60, 75, 90];

const amount = (entry: PlanExercise) => {
  const timed = exerciseByName(entry.exercise_name)?.timed;
  return `${entry.sets} × ${entry.reps}${timed ? " s" : ""}`;
};

function Choice({
  selected,
  onClick,
  children,
  wide = false,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`min-h-11 rounded-xl border px-3 text-sm font-semibold transition ${
        wide ? "w-full text-left" : ""
      } ${
        selected
          ? "border-lime-300 bg-lime-300 text-zinc-950"
          : "border-white/10 bg-[#0c0f0d] text-zinc-300 hover:border-lime-300/40"
      }`}
    >
      {children}
    </button>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-white">{title}</legend>
      {children}
    </fieldset>
  );
}

/** What the setup already knows. */
async function knownChoices(): Promise<Partial<PlanRequest>> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return {};

  const [profile, setup] = await Promise.all([
    supabase.from("profiles").select("goal_type, activity_level").eq("id", user.id).maybeSingle(),
    supabase.from("fitness_onboarding").select("answers").eq("user_id", user.id).maybeSingle(),
  ]);

  const goal = profile.data?.goal_type;
  const days = Number((setup.data?.answers as { workoutDays?: unknown } | null)?.workoutDays);
  const activity = String(profile.data?.activity_level ?? "");

  return {
    ...(goal === "lose" || goal === "gain" || goal === "maintain" ? { goal } : {}),
    ...(days >= 1 && days <= 7 ? { days: Math.round(days) } : {}),
    ...(/very/i.test(activity) ? { level: "intermediate" as const } : {}),
  };
}

type Stage = "choices" | "making" | "review" | "saving";

/**
 * Makes a weekly plan from the user's choices. They can change or remove any
 * exercise, and nothing is saved until they approve it.
 */
export function PlanMaker({
  initial,
  start = false,
  onClose,
  onSaved,
}: {
  /** Choices from the chat, over what the setup knows. */
  initial?: Partial<PlanRequest>;
  /** Makes the plan at once. */
  start?: boolean;
  onClose: () => void;
  onSaved?: (count: number) => void;
}) {
  const userId = useUserId();
  const [request, setRequest] = useState<PlanRequest>({ ...DEFAULTS, ...initial });
  const [stage, setStage] = useState<Stage>("choices");
  const [program, setProgram] = useState<WorkoutProgram | null>(null);
  const [error, setError] = useState("");
  const [changing, setChanging] = useState<{ day: number; name: string } | null>(null);
  const [guide, setGuide] = useState<ExerciseInfo | null>(null);
  const controller = useRef<AbortController | null>(null);
  const started = useRef(false);
  const latest = useRef(request);

  useEffect(() => {
    latest.current = request;
  }, [request]);

  const set = (change: Partial<PlanRequest>) => setRequest((current) => ({ ...current, ...change }));

  useEffect(() => {
    let active = true;
    knownChoices()
      .then((known) => {
        if (active) setRequest((current) => ({ ...current, ...known, ...initial }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
      controller.current?.abort();
    };
  }, [initial]);

  async function make(choices = request) {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setStage("making");
    setError("");

    try {
      const response = await fetch("/api/workout-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", request: choices }),
        signal: abort.signal,
      });
      const result = (await response.json().catch(() => null)) as
        | (WorkoutProgram & { error?: undefined })
        | { error: string }
        | null;

      if (!response.ok || !result || result.error !== undefined) {
        // A problem with the choices themselves.
        if (response.status === 422 && result?.error) {
          setError(result.error);
          setStage("choices");
          return;
        }
        throw new Error(result?.error ?? "The plan could not be made.");
      }
      setProgram(result);
      setStage("review");
    } catch (err) {
      if (abort.signal.aborted) return;
      // Offline, or the server failed: the rules work on the phone too.
      console.error("Plan from the server failed:", err);
      setProgram(planByRules(choices));
      setStage("review");
    }
  }

  useEffect(() => {
    if (!start || started.current) return;
    started.current = true;
    // Waits a moment for what the setup knows.
    const timer = window.setTimeout(() => void make(latest.current), 600);
    return () => window.clearTimeout(timer);
    // `make` reads the latest choices itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start]);

  function replace(day: number, name: string, replacement: ExerciseInfo) {
    if (!program) return;
    setProgram(replaceExercise(program, day, name, replacement, request));
    setChanging(null);
  }

  function remove(day: number, name: string) {
    if (!program) return;
    setProgram({
      ...program,
      days: program.days.map((item, index) =>
        index === day
          ? { ...item, exercises: item.exercises.filter((entry) => entry.exercise_name !== name) }
          : item,
      ),
    });
  }

  async function save() {
    if (!program || !userId) return;
    setStage("saving");
    setError("");

    try {
      for (const plan of savedPlans(program)) await savePlan(createClient(), userId, plan);
      notifyDataUpdated();
      onSaved?.(program.days.length);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The plan could not be saved.");
      setStage("review");
    }
  }

  const busy = stage === "making" || stage === "saving";

  // A finished plan is not thrown away by accident.
  const close = () => {
    if (stage === "review" && !window.confirm("Close without saving this plan?")) return;
    onClose();
  };

  return (
    <Dialog
      labelledBy="plan-maker-title"
      onClose={close}
      locked={stage === "saving"}
      startAtTop
      className="max-w-2xl"
    >
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 id="plan-maker-title" className="flex items-center gap-2 text-lg font-bold text-white">
            <Sparkles size={18} aria-hidden="true" className="text-lime-300" />
            {stage === "review" || stage === "saving" ? "Your workout plan" : "Make my workout plan"}
          </h2>
          <p className="mt-1 text-xs leading-5 text-zinc-400">
            {stage === "review"
              ? "Change anything you don't like. Nothing is saved until you approve it."
              : "FitAI picks exercises from the library to suit you."}
          </p>
        </div>
        <button
          type="button"
          onClick={close}
          disabled={stage === "saving"}
          aria-label="Close"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:text-white disabled:opacity-40"
        >
          <X size={18} />
        </button>
      </div>

      {stage === "choices" && (
        <div className="space-y-6">
          <Group title="Your goal">
            <div className="grid grid-cols-3 gap-2">
              {GOALS.map(([value, label]) => (
                <Choice key={value} selected={request.goal === value} onClick={() => set({ goal: value })}>
                  {label}
                </Choice>
              ))}
            </div>
          </Group>

          <Group title="Days a week">
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map((days) => (
                <Choice key={days} selected={request.days === days} onClick={() => set({ days })}>
                  {days}
                </Choice>
              ))}
            </div>
          </Group>

          <Group title="Minutes per workout">
            <div className="grid grid-cols-6 gap-1.5">
              {MINUTES.map((minutes) => (
                <Choice key={minutes} selected={request.minutes === minutes} onClick={() => set({ minutes })}>
                  {minutes}
                </Choice>
              ))}
            </div>
          </Group>

          <Group title="Where you train">
            <div className="grid grid-cols-2 gap-2">
              <Choice selected={request.place === "home"} onClick={() => set({ place: "home" })}>
                At home
              </Choice>
              <Choice selected={request.place === "gym"} onClick={() => set({ place: "gym" })}>
                In a gym
              </Choice>
            </div>
          </Group>

          {request.place === "home" && (
            <Group title="What you have at home (choose all)">
              <div className="flex flex-wrap gap-2">
                {HOME_GEAR.map(({ id, label }) => {
                  const has = request.gear.includes(id);
                  return (
                    <Choice
                      key={id}
                      selected={has}
                      onClick={() =>
                        set({ gear: has ? request.gear.filter((item) => item !== id) : [...request.gear, id] })
                      }
                    >
                      {has && <Check size={14} aria-hidden="true" className="mr-1 inline" />}
                      {label}
                    </Choice>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-zinc-400">Nothing chosen means bodyweight only.</p>
            </Group>
          )}

          <Group title="Your experience">
            <div className="space-y-2">
              {LEVEL_LABELS.map(([value, label, hint]) => (
                <Choice key={value} wide selected={request.level === value} onClick={() => set({ level: value })}>
                  {label}
                  <span className={`block text-xs font-normal ${request.level === value ? "text-zinc-800" : "text-zinc-400"}`}>
                    {hint}
                  </span>
                </Choice>
              ))}
            </div>
          </Group>

          {(
            [
              ["focus", "Anything you want more of? (optional)", "e.g. arms, glutes, a flat stomach"],
              ["avoid", "Injuries or exercises to avoid? (optional)", "e.g. bad knees, no jumping"],
            ] as const
          ).map(([field, label, hint]) => (
            <label key={field} className="block text-sm font-semibold text-white">
              {label}
              <input
                value={request[field]}
                maxLength={field === "avoid" ? 300 : 200}
                onChange={(event) => set({ [field]: event.target.value })}
                placeholder={hint}
                className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm font-normal text-white outline-none placeholder:text-zinc-500 focus:border-lime-300"
              />
            </label>
          ))}

          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => make()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200"
          >
            <Sparkles size={17} aria-hidden="true" /> Make my plan
          </button>
        </div>
      )}

      {stage === "making" && (
        <div role="status" className="flex min-h-72 flex-col items-center justify-center gap-4 text-center">
          <LoaderCircle size={34} className="animate-spin text-lime-300" aria-hidden="true" />
          <p className="text-sm font-semibold text-white">Choosing your exercises…</p>
          <p className="max-w-xs text-xs leading-5 text-zinc-400">
            This can take up to half a minute.
          </p>
        </div>
      )}

      {(stage === "review" || stage === "saving") && program && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-lime-300/20 bg-lime-300/[0.05] p-4">
            <p className="font-bold text-white">{program.name}</p>
            {program.notes && <p className="mt-1 text-sm leading-6 text-zinc-300">{program.notes}</p>}
            {program.byRules && (
              <p className="mt-2 text-xs leading-5 text-zinc-400">
                The AI was not reachable, so FitAI made this plan with its own
                training rules.
              </p>
            )}
          </div>

          {program.days.map((day, dayIndex) => (
            <section key={dayIndex} aria-labelledby={`plan-day-${dayIndex}`} className="rounded-2xl border border-white/[0.07] bg-[#111512] p-3 sm:p-4">
              <h3 id={`plan-day-${dayIndex}`} className="text-sm font-bold text-white">
                Day {dayIndex + 1}: {day.name}
              </h3>
              {day.focus && <p className="mt-0.5 text-xs text-zinc-400">{day.focus}</p>}

              <ul className="mt-3 space-y-2">
                {day.exercises.map((entry) => {
                  const info = exerciseByName(entry.exercise_name);
                  return (
                    <li key={entry.exercise_name} className="flex items-center gap-2 rounded-xl bg-[#0c0f0d] p-2">
                      <span className="flex h-12 w-12 shrink-0 items-center overflow-hidden rounded-lg bg-[#151a16]">
                        {info && <ExerciseFigure exercise={info} className="w-full" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-5 text-white">{entry.exercise_name}</span>
                        <span className="block text-xs text-zinc-400">
                          {amount(entry)} · {entry.rest_seconds} s rest
                        </span>
                      </span>
                      {info && (
                        <button
                          type="button"
                          aria-label={`How to do ${entry.exercise_name}`}
                          onClick={() => setGuide(info)}
                          className="flex h-11 w-9 shrink-0 items-center justify-center text-zinc-400 hover:text-lime-300"
                        >
                          <Info size={17} />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setChanging({ day: dayIndex, name: entry.exercise_name })}
                        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-bold text-zinc-200 hover:border-lime-300/40 hover:text-lime-300"
                      >
                        <Repeat2 size={14} aria-hidden="true" /> Change
                        <span className="sr-only"> {entry.exercise_name}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${entry.exercise_name}`}
                        disabled={busy || day.exercises.length <= 2}
                        onClick={() => remove(dayIndex, entry.exercise_name)}
                        className="flex h-11 w-9 shrink-0 items-center justify-center text-zinc-400 hover:text-red-300 disabled:opacity-30"
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {error && (
            <p role="alert" className="text-sm text-red-300">
              {error}
            </p>
          )}

          <div className="sticky bottom-0 -mx-5 -mb-5 flex gap-2 border-t border-white/10 bg-[#171b18] p-4 sm:-mx-6 sm:-mb-6">
            <button
              type="button"
              disabled={busy}
              onClick={() => setStage("choices")}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-40"
            >
              <ArrowLeft size={16} aria-hidden="true" /> Choices
            </button>
            <button
              type="button"
              disabled={busy || !userId}
              onClick={save}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-50"
            >
              <Check size={17} aria-hidden="true" />
              {stage === "saving"
                ? "Saving…"
                : `Approve and save ${program.days.length} ${program.days.length === 1 ? "workout" : "workouts"}`}
            </button>
          </div>
        </div>
      )}

      {changing && program && (
        <ChangeExercise
          name={changing.name}
          request={request}
          taken={program.days[changing.day].exercises.map((entry) => entry.exercise_name)}
          onPick={(replacement) => replace(changing.day, changing.name, replacement)}
          onClose={() => setChanging(null)}
        />
      )}

      {guide && <ExerciseGuideDialog exercise={guide} onClose={() => setGuide(null)} />}
    </Dialog>
  );
}

/** Finds another exercise for the same muscles: chosen by the AI, or by hand. */
function ChangeExercise({
  name,
  request,
  taken,
  onPick,
  onClose,
}: {
  name: string;
  request: PlanRequest;
  taken: string[];
  onPick: (exercise: ExerciseInfo) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const options = alternativesFor(name, request, taken);

  async function askAi() {
    setAsking(true);
    setError("");

    try {
      const response = await fetch("/api/workout-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "swap", request, name, day: taken, reason }),
      });
      const result = (await response.json().catch(() => null)) as {
        entry?: PlanExercise;
        error?: string;
      } | null;
      const picked = result?.entry && exerciseByName(result.entry.exercise_name);
      if (!response.ok || !picked) throw new Error(result?.error ?? "No answer");
      onPick(picked);
    } catch (err) {
      // Without the AI, the closest choice is the first one.
      if (err instanceof TypeError && options[0]) onPick(options[0]);
      else setError(err instanceof Error && err.message !== "No answer" ? err.message : "That did not work. Please pick one below.");
    } finally {
      setAsking(false);
    }
  }

  return (
    <Dialog labelledBy="change-title" onClose={onClose} locked={asking} startAtTop className="max-w-md">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="change-title" className="text-lg font-bold text-white">
            Change {name}
          </h2>
          <p className="mt-1 text-xs leading-5 text-zinc-400">
            Every choice works the same muscles.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={asking}
          aria-label="Close"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:text-white"
        >
          <X size={18} />
        </button>
      </div>

      {options.length === 0 ? (
        <p className="text-sm text-zinc-300">
          No other exercise fits these muscles with your equipment. You can
          remove this one instead.
        </p>
      ) : (
        <>
          <label className="block text-sm font-semibold text-white">
            Why change it? (optional)
            <input
              value={reason}
              maxLength={200}
              onChange={(event) => setReason(event.target.value)}
              placeholder="e.g. it hurts my wrist, too hard"
              className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm font-normal text-white outline-none placeholder:text-zinc-500 focus:border-lime-300"
            />
          </label>
          <button
            type="button"
            onClick={askAi}
            disabled={asking}
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-60"
          >
            {asking ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} aria-hidden="true" />}
            {asking ? "Choosing…" : "Let the AI choose"}
          </button>
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-300">
              {error}
            </p>
          )}

          <p className="mb-2 mt-5 text-sm font-semibold text-white">Or pick one yourself</p>
          <ul className="space-y-2">
            {options.slice(0, 8).map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  disabled={asking}
                  onClick={() => onPick(option)}
                  className="flex w-full items-center gap-3 rounded-xl border border-white/[0.07] bg-[#0c0f0d] p-2 text-left hover:border-lime-300/40"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center overflow-hidden rounded-lg bg-[#151a16]">
                    <ExerciseFigure exercise={option} className="w-full" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-white">{option.name}</span>
                    <span className="block text-xs text-zinc-400">
                      {option.muscle} · {option.gear} · {amount(dose(option, request))}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  );
}
