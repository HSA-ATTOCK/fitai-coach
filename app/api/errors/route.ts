import { z } from "zod";

import { createRateLimiter } from "@/lib/rate-limit";
import { reportError } from "@/lib/server/report-error";
import { createClient } from "@/lib/supabase/server";

// Per browser address. The database also limits all reports together.
const checkMinute = createRateLimiter(20, 60 * 1000);

const reportSchema = z.object({
  source: z.enum(["browser", "page", "app"]).default("browser"),
  message: z.string().trim().min(1).max(1000),
  stack: z.string().max(4000).nullish(),
  url: z.string().max(500).nullish(),
});

/** Errors from people's browsers. Saved, and emailed to the owner. */
export async function POST(request: Request) {
  const address =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!checkMinute(address).ok) return new Response(null, { status: 429 });

  const parsed = reportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { source, message, stack, url } = parsed.data;

  await reportError(
    supabase,
    {
      source: `${source}`,
      message,
      stack,
      // Only the path: addresses can carry tokens in their query.
      url: url?.split(/[?#]/)[0] ?? null,
      userAgent: request.headers.get("user-agent"),
    },
    user,
  );

  return new Response(null, { status: 204 });
}
