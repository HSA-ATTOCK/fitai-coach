import { z } from "zod";

/** A week of logging, added up. */
export interface WeekStats {
  days: number;
  loggedDays: number;
  mealDays: number;
  avgCalories: number | null;
  avgProtein: number | null;
  avgWaterMl: number | null;
  workouts: number;
  activeMinutes: number;
  weightStart: number | null;
  weightEnd: number | null;
  targets: { calories: number; protein: number; waterMl: number };
  goal: string;
}

export interface CheckinReport {
  summary: string;
  wins: string[];
  focus: string[];
  /** New daily targets, or null to keep them. */
  targets: { calories: number; protein: number; waterMl: number } | null;
  reason: string;
  stats: WeekStats;
  byRules?: boolean;
}

type Row = { at: string };
const dayOf = (iso: string, offsetMinutes: number) =>
  new Date(Date.parse(iso) - offsetMinutes * 60_000).toISOString().slice(0, 10);

const average = (values: number[]) =>
  values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

/** Adds up a week. `offsetMinutes` is the person's time zone, as getTimezoneOffset gives it. */
export function weekStats(input: {
  meals: (Row & { calories: number; protein: number })[];
  water: (Row & { ml: number })[];
  weights: (Row & { kg: number })[];
  activities: (Row & { minutes: number; workout: boolean })[];
  targets: WeekStats["targets"];
  goal: string;
  offsetMinutes: number;
  days?: number;
}): WeekStats {
  const per = <T extends Row>(rows: T[], value: (row: T) => number) => {
    const days = new Map<string, number>();
    for (const row of rows) days.set(dayOf(row.at, input.offsetMinutes), (days.get(dayOf(row.at, input.offsetMinutes)) ?? 0) + value(row));
    return days;
  };

  const calories = per(input.meals, (row) => row.calories);
  const protein = per(input.meals, (row) => row.protein);
  const water = per(input.water, (row) => row.ml);
  const weights = [...input.weights].sort((a, b) => a.at.localeCompare(b.at));
  const logged = new Set(
    [...input.meals, ...input.water, ...input.weights, ...input.activities].map((row) => dayOf(row.at, input.offsetMinutes)),
  );

  return {
    days: input.days ?? 7,
    loggedDays: logged.size,
    mealDays: calories.size,
    avgCalories: average([...calories.values()]),
    avgProtein: average([...protein.values()]),
    avgWaterMl: average([...water.values()]),
    workouts: input.activities.filter((row) => row.workout).length,
    activeMinutes: Math.round(input.activities.reduce((sum, row) => sum + row.minutes, 0)),
    weightStart: weights[0]?.kg ?? null,
    weightEnd: weights.at(-1)?.kg ?? null,
    targets: input.targets,
    goal: input.goal,
  };
}

/**
 * Keeps new targets safe: changes of at most about 10 % a week, within sane
 * limits, and none at all without enough logged days to judge.
 */
export function safeTargets(stats: WeekStats, proposed: CheckinReport["targets"]) {
  if (!proposed || stats.mealDays < 4) return null;
  const clamp = (value: number, current: number, low: number, high: number, step: number) => {
    const limited = Math.min(Math.max(value, current * 0.9), current * 1.1);
    return Math.round(Math.min(Math.max(limited, low), high) / step) * step;
  };

  const next = {
    calories: clamp(proposed.calories, stats.targets.calories, 1200, 5000, 10),
    protein: clamp(proposed.protein, stats.targets.protein, 40, 300, 1),
    waterMl: clamp(proposed.waterMl, stats.targets.waterMl, 1500, 6000, 50),
  };
  const same =
    next.calories === stats.targets.calories &&
    next.protein === stats.targets.protein &&
    next.waterMl === stats.targets.waterMl;
  return same ? null : next;
}

const text = (max: number) => z.string().trim().min(1).max(max);

export const aiReportSchema = z.object({
  summary: text(500),
  wins: z.array(text(160)).max(4).catch([]),
  focus: z.array(text(160)).max(3).catch([]),
  changeTargets: z.boolean().catch(false),
  calories: z.number().optional().catch(undefined),
  protein: z.number().optional().catch(undefined),
  waterMl: z.number().optional().catch(undefined),
  reason: z.string().trim().max(400).catch(""),
});

export function reportFromAi(raw: unknown, stats: WeekStats): CheckinReport | null {
  const parsed = aiReportSchema.safeParse(raw);
  if (!parsed.success) return null;
  const ai = parsed.data;
  const proposed =
    ai.changeTargets && ai.calories && ai.protein && ai.waterMl
      ? { calories: ai.calories, protein: ai.protein, waterMl: ai.waterMl }
      : null;
  const targets = safeTargets(stats, proposed);

  return {
    summary: ai.summary,
    wins: ai.wins,
    focus: ai.focus,
    targets,
    reason: targets ? ai.reason : "",
    stats,
  };
}

/** A plain report, for when the AI cannot answer. */
export function reportByRules(stats: WeekStats): CheckinReport {
  const wins: string[] = [];
  const focus: string[] = [];

  if (stats.loggedDays >= 5) wins.push(`You logged on ${stats.loggedDays} of ${stats.days} days.`);
  else focus.push("Log a little every day: even one meal helps you see the pattern.");
  if (stats.workouts > 0) wins.push(`You finished ${stats.workouts} ${stats.workouts === 1 ? "workout" : "workouts"}.`);
  else focus.push("Fit in at least two short workouts next week.");
  if (stats.avgProtein !== null && stats.avgProtein >= stats.targets.protein * 0.9) wins.push("You reached your protein target on average.");
  else if (stats.avgProtein !== null) focus.push("Add some protein to each meal, such as eggs, daal, chicken or yoghurt.");
  if (stats.avgWaterMl !== null && stats.avgWaterMl < stats.targets.waterMl * 0.8) focus.push("Drink a glass of water with every meal.");

  return {
    summary:
      stats.mealDays === 0
        ? "There is not much logged this week yet, so this check-in is short."
        : `On average you ate ${stats.avgCalories} kcal a day, against a target of ${stats.targets.calories}.`,
    wins: wins.slice(0, 4),
    focus: focus.slice(0, 3),
    targets: null,
    reason: "",
    stats,
    byRules: true,
  };
}

/** Monday of the week that contains this day, as YYYY-MM-DD in local time. */
export function weekStart(now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
