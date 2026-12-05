import { z } from "zod";

import { MEMORY_KINDS } from "@/lib/memory";
import { HOME_GEAR, type HomeGear } from "@/lib/workout/home";
import { GOALS, LEVELS, type PlanRequest } from "@/lib/workout/plan-rules";

import type { ProposedAction } from "./chat-types";

export const responseSchema = {
  type: "OBJECT",
  properties: {
    text: { type: "STRING" },
    actionType: {
      type: "STRING",
      enum: ["none", "food", "water", "weight", "activity", "workout", "plan"],
    },
    foodName: { type: "STRING" },
    mealCategory: {
      type: "STRING",
      enum: ["Breakfast", "Lunch", "Dinner", "Snack"],
    },
    notes: { type: "STRING" },
    ingredients: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          portion: { type: "STRING" },
          calories: { type: "NUMBER" },
          protein: { type: "NUMBER" },
          carbs: { type: "NUMBER" },
          fat: { type: "NUMBER" },
        },
        required: [
          "name",
          "portion",
          "calories",
          "protein",
          "carbs",
          "fat",
        ],
      },
    },
    milliliters: { type: "NUMBER" },
    weightKg: { type: "NUMBER" },
    activityName: { type: "STRING" },
    minutes: { type: "NUMBER" },
    workoutName: { type: "STRING" },
    exercises: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          exerciseName: { type: "STRING" },
          sets: { type: "INTEGER" },
          reps: { type: "INTEGER" },
          weightKg: { type: "NUMBER" },
          notes: { type: "STRING" },
        },
        required: [
          "exerciseName",
          "sets",
          "reps",
          "weightKg",
          "notes",
        ],
      },
    },
    plan: {
      type: "OBJECT",
      properties: {
        days: { type: "INTEGER" },
        minutes: { type: "INTEGER" },
        place: { type: "STRING", enum: ["home", "gym"] },
        gear: { type: "ARRAY", items: { type: "STRING", enum: HOME_GEAR.map(({ id }) => id) } },
        level: { type: "STRING", enum: [...LEVELS] },
        goal: { type: "STRING", enum: [...GOALS] },
        focus: { type: "STRING" },
        avoid: { type: "STRING" },
      },
    },
    remember: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { kind: { type: "STRING", enum: [...MEMORY_KINDS] }, text: { type: "STRING" } },
        required: ["kind", "text"],
      },
    },
    forget: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { kind: { type: "STRING", enum: [...MEMORY_KINDS] }, text: { type: "STRING" } },
        required: ["kind", "text"],
      },
    },
  },
  // Only these two are always needed. Fewer fields make replies faster.
  required: ["text", "actionType"],
  // The text comes first, so it can be shown while the rest is written.
  propertyOrdering: [
    "text",
    "actionType",
    "foodName",
    "mealCategory",
    "notes",
    "ingredients",
    "milliliters",
    "weightKg",
    "activityName",
    "minutes",
    "workoutName",
    "exercises",
    "plan",
    "remember",
    "forget",
  ],
};

const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(100),
  portion: z.string().trim().min(1).max(100),
  calories: z.number().finite().min(0).max(5000),
  protein: z.number().finite().min(0).max(500),
  carbs: z.number().finite().min(0).max(1000),
  fat: z.number().finite().min(0).max(500),
});

const workoutExerciseSchema = z.object({
  exerciseName: z.string().trim().min(1).max(100),
  sets: z.number().int().min(1).max(100),
  reps: z.number().int().min(1).max(1000),
  weightKg: z.number().finite().min(0).max(1000),
  notes: z.string().max(500),
});

const planSchema = z.object({
  days: z.number().finite().optional().catch(undefined),
  minutes: z.number().finite().min(10).max(180).optional().catch(undefined),
  place: z.enum(["home", "gym"]).optional().catch(undefined),
  gear: z.array(z.enum(HOME_GEAR.map(({ id }) => id) as [HomeGear, ...HomeGear[]])).max(10).catch([]).default([]),
  level: z.enum(LEVELS).optional().catch(undefined),
  goal: z.enum(GOALS).optional().catch(undefined),
  focus: z.string().max(400).catch("").default(""),
  avoid: z.string().max(400).catch("").default(""),
});

const geminiResponseSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  actionType: z.enum([
    "none",
    "food",
    "water",
    "weight",
    "activity",
    "workout",
    "plan",
  ]),
  foodName: z.string().default(""),
  mealCategory: z
    .enum(["Breakfast", "Lunch", "Dinner", "Snack"])
    .default("Lunch"),
  notes: z.string().default(""),
  ingredients: z.array(ingredientSchema).max(20).default([]),
  milliliters: z.number().finite().default(0),
  weightKg: z.number().finite().default(0),
  activityName: z.string().default(""),
  minutes: z.number().finite().default(0),
  workoutName: z.string().max(100).default(""),
  exercises: z.array(workoutExerciseSchema).max(20).default([]),
  plan: planSchema.catch({ gear: [], focus: "", avoid: "" }).default({ gear: [], focus: "", avoid: "" }),
  // Checked one by one where they are saved.
  remember: z.array(z.unknown()).max(5).catch([]).default([]),
  forget: z.array(z.unknown()).max(5).catch([]).default([]),
});

/** A problem with the AI's reply, worded for the user. */
export class ReplyError extends Error {}

/** Checks the AI's JSON reply and turns it into text and an optional entry. */
export function buildReply(json: string) {
  let rawResponse: unknown;

  try {
    rawResponse = JSON.parse(json);
  } catch {
    throw new ReplyError("The AI returned an invalid response. Please try again.");
  }

  const parsedResponse = geminiResponseSchema.safeParse(rawResponse);

  if (!parsedResponse.success) {
    console.error("Invalid AI response:", parsedResponse.error);
    throw new ReplyError("The AI returned an invalid response. Please try again.");
  }

  const data = parsedResponse.data;
  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  let action: ProposedAction | null = null;

  if (data.actionType === "food") {
    if (
      !data.foodName.trim() ||
      data.foodName.length > 100 ||
      data.ingredients.length === 0
    ) {
      throw new ReplyError("The AI did not provide a complete ingredient breakdown. Please try again.");
    }

    const calories = data.ingredients.reduce(
      (total, ingredient) => total + ingredient.calories,
      0,
    );

    const protein = data.ingredients.reduce(
      (total, ingredient) => total + ingredient.protein,
      0,
    );

    const carbs = data.ingredients.reduce(
      (total, ingredient) => total + ingredient.carbs,
      0,
    );

    const fat = data.ingredients.reduce(
      (total, ingredient) => total + ingredient.fat,
      0,
    );

    if (
      calories > 5000 ||
      protein > 500 ||
      carbs > 1000 ||
      fat > 500
    ) {
      throw new ReplyError("The estimated meal nutrition is outside the allowed range.");
    }

    action = {
      kind: "food",
      entry: {
        id,
        name: data.foodName.trim(),
        category: data.mealCategory,
        date: now,
        calories: Math.round(calories),
        protein: Math.round(protein * 10) / 10,
        carbs: Math.round(carbs * 10) / 10,
        fat: Math.round(fat * 10) / 10,
        notes: data.notes || "AI-generated nutrition estimate",
        ingredients: data.ingredients,
      },
    };
  } else if (data.actionType === "water") {
    if (data.milliliters < 1 || data.milliliters > 10000) {
      throw new ReplyError("The AI generated an invalid water amount.");
    }

    action = {
      kind: "water",
      entry: {
        id,
        date: now,
        milliliters: Math.round(data.milliliters),
      },
    };
  } else if (data.actionType === "weight") {
    if (data.weightKg < 20 || data.weightKg > 350) {
      throw new ReplyError("The AI generated an invalid weight.");
    }

    action = {
      kind: "weight",
      entry: {
        id,
        date: now,
        weightKg: Math.round(data.weightKg * 10) / 10,
      },
    };
  } else if (data.actionType === "activity") {
    if (
      !data.activityName.trim() ||
      data.activityName.length > 50 ||
      !Number.isInteger(data.minutes) ||
      data.minutes < 1 ||
      data.minutes > 1440
    ) {
      throw new ReplyError("The AI generated invalid activity information.");
    }

    action = {
      kind: "activity",
      entry: {
        id,
        date: now,
        name: data.activityName.trim(),
        minutes: data.minutes,
      },
    };
  } else if (data.actionType === "workout") {
    if (
      !data.workoutName.trim() ||
      data.workoutName.length > 100 ||
      !Number.isInteger(data.minutes) ||
      data.minutes < 1 ||
      data.minutes > 1440 ||
      data.exercises.length === 0
    ) {
      throw new ReplyError("The AI generated incomplete workout information.");
    }

    action = {
      kind: "workout",
      entry: {
        id,
        date: now,
        name: data.workoutName.trim(),
        minutes: data.minutes,
        exercises: data.exercises.map((exercise) => ({
          exerciseName: exercise.exerciseName.trim(),
          sets: exercise.sets,
          reps: exercise.reps,
          weightKg: exercise.weightKg,
          notes: exercise.notes,
        })),
      },
    };
  }

  else if (data.actionType === "plan") {
    // Only what the person said; the app asks for the rest.
    const { days, minutes, place, gear, level, goal, focus, avoid } = data.plan;
    const request: Partial<PlanRequest> = {
      ...(days ? { days: Math.min(7, Math.max(1, Math.round(days))) } : {}),
      ...(minutes ? { minutes: [20, 30, 45, 60, 75, 90].reduce((best, value) => (Math.abs(value - minutes) < Math.abs(best - minutes) ? value : best)) } : {}),
      ...(place ? { place } : {}),
      ...(gear.length ? { gear: [...new Set(gear)] } : {}),
      ...(level ? { level } : {}),
      ...(goal ? { goal } : {}),
      ...(focus.trim() ? { focus: focus.trim().slice(0, 200) } : {}),
      ...(avoid.trim() ? { avoid: avoid.trim().slice(0, 300) } : {}),
    };
    action = { kind: "plan", entry: { id, request } };
  }

  return { text: data.text, action, remember: data.remember, forget: data.forget };
}
