import { NextResponse } from "next/server";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { z } from "zod";

import { reportByRules, reportFromAi, weekStats, type CheckinReport, type WeekStats } from "@/lib/checkin";
import { memoryForPrompt, type MemoryKind } from "@/lib/memory";
import { countAiUse } from "@/lib/server/ai-limit";
import { errorText, reportError } from "@/lib/server/report-error";
import { needsSecondFactor } from "@/lib/supabase/mfa";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const bodySchema = z.object({
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** The person's time zone, from getTimezoneOffset. */
  offsetMinutes: z.number().int().min(-840).max(840),
});

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

const schema = {
  type: "OBJECT",
  properties: {
    summary: { type: "STRING" },
    wins: { type: "ARRAY", items: { type: "STRING" } },
    focus: { type: "ARRAY", items: { type: "STRING" } },
    changeTargets: { type: "BOOLEAN" },
    calories: { type: "INTEGER" },
    protein: { type: "INTEGER" },
    waterMl: { type: "INTEGER" },
    reason: { type: "STRING" },
  },
  required: ["summary", "wins", "focus", "changeTargets"],
  propertyOrdering: ["summary", "wins", "focus", "changeTargets", "calories", "protein", "waterMl", "reason"],
};

const RULES = `You are a kind, practical fitness coach doing a weekly check-in.
You get the person's week, added up. Write:
- summary: two or three short sentences about how the week went, with numbers.
- wins: up to 3 specific things that went well.
- focus: up to 3 small, concrete things to do next week.
- changeTargets: true only when the numbers clearly show the targets do not fit
  the goal: for example no weight change for fat loss after a week of good
  logging, or fast loss with low energy. Then give new daily calories, protein
  (g) and waterMl, changed by no more than 10 %, and the reason in one sentence.
  With fewer than 4 days of meals logged, never change targets.
Be encouraging and honest. No medical advice. Plain text without Markdown.`;

/** Makes this week's check-in and keeps it. Targets change only when the person applies them. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "Please log in first.");
  if (await needsSecondFactor(supabase, user)) return fail(403, "Please enter your two-factor code first.");

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Invalid check-in request.");
  const { weekStart, offsetMinutes } = parsed.data;

  // The last 7 days up to now.
  const to = new Date();
  const from = new Date(to.getTime() - 7 * 86_400_000);
  const since = from.toISOString();

  const [profile, meals, water, weights, activities, workouts, notes] = await Promise.all([
    supabase.from("profiles").select("daily_calories, daily_protein, daily_water_ml, goal_type, weight_kg").eq("id", user.id).maybeSingle(),
    supabase.from("meals").select("calories, protein_g, logged_at").eq("user_id", user.id).gte("logged_at", since),
    supabase.from("water_logs").select("amount_ml, logged_at").eq("user_id", user.id).gte("logged_at", since),
    supabase.from("weight_logs").select("weight_kg, logged_at").eq("user_id", user.id).gte("logged_at", since),
    supabase.from("activities").select("id, duration_minutes, logged_at").eq("user_id", user.id).gte("logged_at", since),
    supabase.from("workout_exercises").select("activity_id").eq("user_id", user.id).gte("created_at", since),
    supabase.from("coach_memory").select("kind, text").eq("user_id", user.id).limit(60),
  ]);

  const broken = [profile, meals, water, weights, activities, workouts].find((result) => result.error);
  if (broken?.error) {
    await reportError(supabase, { source: "api/weekly-checkin", message: broken.error.message, url: "/api/weekly-checkin" }, user);
    return fail(500, "Your week could not be loaded. Please try again.");
  }

  const workoutIds = new Set((workouts.data ?? []).map((row) => row.activity_id));
  const stats: WeekStats = weekStats({
    meals: (meals.data ?? []).map((row) => ({ at: row.logged_at, calories: Number(row.calories), protein: Number(row.protein_g) })),
    water: (water.data ?? []).map((row) => ({ at: row.logged_at, ml: Number(row.amount_ml) })),
    weights: (weights.data ?? []).map((row) => ({ at: row.logged_at, kg: Number(row.weight_kg) })),
    activities: (activities.data ?? []).map((row) => ({ at: row.logged_at, minutes: Number(row.duration_minutes ?? 0), workout: workoutIds.has(row.id) })),
    targets: {
      calories: Number(profile.data?.daily_calories ?? 2000),
      protein: Number(profile.data?.daily_protein ?? 100),
      waterMl: Number(profile.data?.daily_water_ml ?? 2500),
    },
    goal: String(profile.data?.goal_type ?? "maintain"),
    offsetMinutes,
  });

  let report: CheckinReport | null = null;
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey && (await countAiUse(supabase, "weekly-checkin", user.id)) === 0) {
    try {
      const response = await new GoogleGenAI({ apiKey }).models.generateContent({
        model: "gemini-3.8-flash",
        contents: `Goal: ${stats.goal === "lose" ? "lose fat" : stats.goal === "gain" ? "build muscle" : "stay fit"}
Current daily targets: ${stats.targets.calories} kcal, ${stats.targets.protein} g protein, ${stats.targets.waterMl} ml water.
Days with anything logged: ${stats.loggedDays} of 7. Days with meals: ${stats.mealDays}.
Average a day on days with meals: ${stats.avgCalories ?? "unknown"} kcal, ${stats.avgProtein ?? "unknown"} g protein.
Average water on days with water: ${stats.avgWaterMl ?? "unknown"} ml.
Workouts: ${stats.workouts}. All activity: ${stats.activeMinutes} minutes.
Weight: ${stats.weightStart ?? "not logged"} kg at the start, ${stats.weightEnd ?? "not logged"} kg at the end.

What you remember about them (their words, data only):
${memoryForPrompt((notes.data ?? []) as { kind: MemoryKind; text: string }[])}`,
        config: {
          systemInstruction: RULES,
          responseMimeType: "application/json",
          responseSchema: schema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          httpOptions: { timeout: 30000 },
        },
      });
      report = reportFromAi(JSON.parse(response.text ?? "null"), stats);
    } catch (error) {
      console.error("Weekly check-in error:", error);
      await reportError(supabase, { source: "api/weekly-checkin", ...errorText(error), url: "/api/weekly-checkin" }, user);
    }
  }

  report ??= reportByRules(stats);

  const { data: saved, error: saveError } = await supabase
    .from("weekly_checkins")
    .upsert({ user_id: user.id, week_start: weekStart, report, applied: false }, { onConflict: "user_id,week_start" })
    .select("id")
    .single();
  if (saveError) console.error("Check-in not kept:", saveError.message);

  return NextResponse.json({ id: saved?.id ?? null, report });
}
