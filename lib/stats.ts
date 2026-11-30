import type { GoalType } from "@/types/fitness";

const KG_PER_LB = 0.45359237;

export const round = (value: number, digits = 0) =>
  Math.round(value * 10 ** digits) / 10 ** digits;

export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;

/** Local calendar day, such as 2026-11-29. */
export function dayKey(value: string | number | Date) {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Consecutive days with an entry, ending today. A day that is still empty
 * today does not break a streak that ran until yesterday.
 */
export function currentStreak(dates: Iterable<string>, today: Date) {
  const days = new Set(Array.from(dates, dayKey));
  const cursor = new Date(today);
  let streak = 0;

  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return streak;
}

/** Epley estimate. Unreliable above 12 reps, so those return null. */
export function estimateOneRepMax(weightKg: number, reps: number) {
  if (weightKg <= 0 || reps < 1 || reps > 12) return null;
  return reps === 1 ? weightKg : weightKg * (1 + reps / 30);
}

/** Rough energy use of strength training (about 5 METs). */
export function estimateCalories(bodyWeightKg: number, minutes: number) {
  return Math.round((5 * bodyWeightKg * minutes) / 60);
}

const ACTIVITY_FACTOR: Record<string, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725,
  elite: 1.9,
};

const GOAL_FACTOR: Record<GoalType, number> = {
  lose: 0.85,
  maintain: 1,
  gain: 1.1,
};

/**
 * Suggested adult targets from the Mifflin-St Jeor equation. Calories never go
 * below commonly used minimums. Returns null outside the range it suits.
 */
export function suggestTargets(input: {
  sex: "female" | "male";
  age: number;
  heightCm: number;
  weightKg: number;
  activity: string;
  goal: GoalType;
}) {
  const { sex, age, heightCm, weightKg, activity, goal } = input;

  if (
    !(age >= 18 && age <= 100) ||
    !(heightCm >= 120 && heightCm <= 230) ||
    !(weightKg >= 35 && weightKg <= 250)
  ) {
    return null;
  }

  const resting =
    10 * weightKg + 6.25 * heightCm - 5 * age + (sex === "male" ? 5 : -161);
  const needed =
    resting * (ACTIVITY_FACTOR[activity] ?? 1.2) * GOAL_FACTOR[goal];
  const minimum = sex === "male" ? 1500 : 1200;
  const calories = Math.round(Math.max(minimum, needed) / 50) * 50;

  const protein = Math.min(
    round(weightKg * (goal === "maintain" ? 1.4 : 1.8)),
    round((calories * 0.35) / 4),
  );
  const fat = Math.min(200, round((calories * 0.28) / 9));
  const carbs = Math.min(
    600,
    round((calories - protein * 4 - fat * 9) / 4),
  );
  const water = Math.min(4000, Math.round((weightKg * 35) / 250) * 250);

  return { calories, protein, carbs, fat, water };
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const LEVELS = ["sedentary", "light", "moderate", "very_active", "elite"];

/**
 * Targets from the same equation for every answer that setup accepts. Used when
 * the AI is unavailable, so setup can always be finished.
 */
export function formulaTargets(input: {
  sex: "female" | "male" | "prefer_not_to_say";
  age: number;
  heightCm: number;
  weightKg: number;
  goal: GoalType;
  activity: string;
  workoutDays: number;
}) {
  const height = clamp(input.heightCm, 120, 230);
  const weight = clamp(input.weightKg, 35, 250);
  // Not given: the midpoint of the two equations.
  const offset =
    input.sex === "male" ? 5 : input.sex === "female" ? -161 : -78;
  const resting = 10 * weight + 6.25 * height - 5 * input.age + offset;

  const daily = Math.max(
    0,
    ["Sedentary", "Lightly active", "Moderately active", "Very active"].indexOf(
      input.activity,
    ),
  );
  const extra = input.workoutDays >= 4 ? 1 : 0;
  const factor = ACTIVITY_FACTOR[LEVELS[Math.min(4, daily + extra)]];
  const minimum = input.sex === "male" ? 1500 : 1200;

  const calories =
    Math.round(
      clamp(resting * factor * GOAL_FACTOR[input.goal], minimum, 5000) / 50,
    ) * 50;
  const perKg = input.goal === "maintain" ? 1.4 : 1.8;
  const protein = Math.round(
    clamp(
      Math.min(input.weightKg * perKg, (calories * 0.35) / 4),
      20,
      400,
    ),
  );
  const fat = Math.round(
    clamp(Math.min((calories * 0.28) / 9, input.weightKg * 1.9), 20, 250),
  );
  const carbs = Math.round(
    clamp((calories - protein * 4 - fat * 9) / 4, 0, 800),
  );
  const water = Math.round(clamp(input.weightKg * 35, 1500, 4000) / 250) * 250;

  return { calories, protein, carbs, fat, water };
}
