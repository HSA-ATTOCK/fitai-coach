import { currentStreak, dayKey, estimateOneRepMax } from "@/lib/stats";
import { exerciseByName } from "@/lib/workout/exercises";

// ---- personal records ---------------------------------------------------------

export interface DoneSet {
  exercise: string;
  reps: number;
  weightKg: number;
  date: string;
}

export interface PersonalRecord {
  exercise: string;
  /** What the record is measured in. */
  kind: "weight" | "reps" | "seconds";
  /** Heaviest weight, most repetitions, or longest hold. */
  value: number;
  /** Repetitions with that weight. */
  reps: number;
  oneRepMax: number | null;
  date: string;
}

const kindOf = (exercise: string, weightKg: number): PersonalRecord["kind"] =>
  exerciseByName(exercise)?.timed ? "seconds" : weightKg > 0 ? "weight" : "reps";

/** Whether set a beats the record b. */
function beats(a: DoneSet, b: PersonalRecord) {
  const kind = kindOf(a.exercise, a.weightKg);
  if (kind !== b.kind) return kind === "weight" && b.kind === "reps";
  if (kind === "weight") return a.weightKg > b.value || (a.weightKg === b.value && a.reps > b.reps);
  return a.reps > b.value;
}

function recordOf(set: DoneSet): PersonalRecord {
  const kind = kindOf(set.exercise, set.weightKg);
  return {
    exercise: set.exercise,
    kind,
    value: kind === "weight" ? set.weightKg : set.reps,
    reps: set.reps,
    oneRepMax: kind === "weight" ? estimateOneRepMax(set.weightKg, set.reps) : null,
    date: set.date,
  };
}

/** The best set of every exercise, the newest record first. */
export function personalRecords(sets: DoneSet[]): PersonalRecord[] {
  const best = new Map<string, PersonalRecord>();

  for (const set of [...sets].sort((a, b) => a.date.localeCompare(b.date))) {
    if (set.reps < 1) continue;
    const current = best.get(set.exercise);
    if (!current || beats(set, current)) best.set(set.exercise, recordOf(set));
  }

  return [...best.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** Records that these new sets set, compared with everything before them. */
export function newRecords(before: DoneSet[], now: DoneSet[]) {
  const old = new Map(personalRecords(before).map((record) => [record.exercise, record]));

  return personalRecords(now).filter((record) => {
    const previous = old.get(record.exercise);
    // A first try is not a record yet.
    return previous !== undefined && beats({ ...record, weightKg: record.kind === "weight" ? record.value : 0 }, previous);
  });
}

export function describeRecord(record: PersonalRecord, format: (kg: number) => string) {
  if (record.kind === "seconds") return `${record.value} s hold`;
  if (record.kind === "reps") return `${record.value} reps`;
  return `${format(record.value)} × ${record.reps}`;
}

// ---- badges ------------------------------------------------------------------------

export interface History {
  /** Days of anything logged, as times. */
  logged: string[];
  workouts: string[];
  meals: string[];
  weights: string[];
  /** Water per entry, with its time. */
  water: { ml: number; at: string }[];
  waterGoalMl: number;
  records: number;
}

export interface Badge {
  id: string;
  title: string;
  description: string;
  icon: "flame" | "dumbbell" | "utensils" | "droplets" | "scale" | "trophy";
  goal: number;
  progress: number;
  earned: boolean;
}

/** The longest run of days in a row with something logged. */
export function longestStreak(times: string[]) {
  const days = [...new Set(times.map(dayKey))].sort();
  let longest = 0;
  let run = 0;
  let previous: Date | null = null;

  for (const key of days) {
    const date = new Date(`${key}T12:00:00`);
    run = previous && Math.round((date.getTime() - previous.getTime()) / 86_400_000) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return longest;
}

/** Days on which the water goal was reached. */
export function waterGoalDays(water: History["water"], goalMl: number) {
  const totals = new Map<string, number>();
  for (const { ml, at } of water) totals.set(dayKey(at), (totals.get(dayKey(at)) ?? 0) + ml);
  return [...totals.values()].filter((total) => goalMl > 0 && total >= goalMl).length;
}

const LADDERS: {
  id: string;
  icon: Badge["icon"];
  steps: number[];
  title: (goal: number) => string;
  description: (goal: number) => string;
  count: (history: History, today: Date) => number;
}[] = [
  {
    id: "streak",
    icon: "flame",
    steps: [3, 7, 30, 100],
    title: (goal) => `${goal}-day streak`,
    description: (goal) => `Log something ${goal} days in a row.`,
    count: (history) => longestStreak(history.logged),
  },
  {
    id: "workouts",
    icon: "dumbbell",
    steps: [1, 10, 50, 100],
    title: (goal) => (goal === 1 ? "First workout" : `${goal} workouts`),
    description: (goal) => (goal === 1 ? "Finish your first workout." : `Finish ${goal} workouts.`),
    count: (history) => history.workouts.length,
  },
  {
    id: "meals",
    icon: "utensils",
    steps: [1, 50, 250, 1000],
    title: (goal) => (goal === 1 ? "First meal" : `${goal} meals logged`),
    description: (goal) => (goal === 1 ? "Log your first meal." : `Log ${goal} meals.`),
    count: (history) => history.meals.length,
  },
  {
    id: "water",
    icon: "droplets",
    steps: [1, 7, 30],
    title: (goal) => (goal === 1 ? "Well watered" : `Water goal ${goal} days`),
    description: (goal) => `Reach your daily water goal on ${goal === 1 ? "a day" : `${goal} days`}.`,
    count: (history) => waterGoalDays(history.water, history.waterGoalMl),
  },
  {
    id: "weight",
    icon: "scale",
    steps: [1, 10, 52],
    title: (goal) => (goal === 1 ? "On the scale" : `${goal} weigh-ins`),
    description: (goal) => `Log your weight ${goal === 1 ? "once" : `${goal} times`}.`,
    count: (history) => history.weights.length,
  },
  {
    id: "records",
    icon: "trophy",
    steps: [1, 10, 25],
    title: (goal) => (goal === 1 ? "First record" : `${goal} personal records`),
    description: (goal) => `Hold a personal best in ${goal === 1 ? "an exercise" : `${goal} exercises`}.`,
    count: (history) => history.records,
  },
];

/** Every badge: earned ones, and the next step of each kind. */
export function badges(history: History, today: Date): Badge[] {
  return LADDERS.flatMap((ladder) => {
    const progress = ladder.count(history, today);
    const earned = ladder.steps.filter((step) => progress >= step);
    const next = ladder.steps.find((step) => progress < step);
    const make = (goal: number, done: boolean): Badge => ({
      id: `${ladder.id}-${goal}`,
      title: ladder.title(goal),
      description: ladder.description(goal),
      icon: ladder.icon,
      goal,
      progress: Math.min(progress, goal),
      earned: done,
    });
    return [...earned.map((goal) => make(goal, true)), ...(next ? [make(next, false)] : [])];
  });
}

export { currentStreak };
