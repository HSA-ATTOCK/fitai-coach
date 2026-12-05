import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { createRateLimiter } from "@/lib/rate-limit";

/** How often each AI feature may be used per person. */
export const AI_LIMITS = {
  chat: { perMinute: 15, perDay: 200 },
  onboarding: { perMinute: 20, perDay: 100 },
  "meal-photo": { perMinute: 6, perDay: 50 },
  "workout-plan": { perMinute: 8, perDay: 60 },
  recipe: { perMinute: 8, perDay: 60 },
  "weekly-checkin": { perMinute: 3, perDay: 10 },
  "push-test": { perMinute: 3, perDay: 20 },
  voice: { perMinute: 10, perDay: 100 },
  "form-check": { perMinute: 3, perDay: 15 },
} as const;

export type AiKind = keyof typeof AI_LIMITS;

// Used only when the database cannot count, such as before its update.
const local = Object.fromEntries(
  Object.entries(AI_LIMITS).map(([kind, { perMinute, perDay }]) => [
    kind,
    [createRateLimiter(perMinute, 60_000), createRateLimiter(perDay, 86_400_000)],
  ]),
) as Record<AiKind, ReturnType<typeof createRateLimiter>[]>;

/**
 * Counts one use of an AI feature in the database, which every server
 * shares. Returns 0, or the seconds to wait when the limit is reached.
 */
export async function countAiUse(
  supabase: SupabaseClient,
  kind: AiKind,
  userId: string,
): Promise<number> {
  const { perMinute, perDay } = AI_LIMITS[kind];
  const { data, error } = await supabase.rpc("use_ai", {
    kind,
    per_minute: perMinute,
    per_day: perDay,
  });

  if (!error && typeof data === "number") return data;

  console.error("Shared AI limit unavailable, counting here:", error?.message);
  const blocked = local[kind].map((check) => check(userId)).find((result) => !result.ok);
  return blocked ? Math.ceil(blocked.retryAfterMs / 1000) : 0;
}
