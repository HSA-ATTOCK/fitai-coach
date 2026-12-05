import { timingSafeEqual } from "node:crypto";

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import { errorText, reportError } from "@/lib/server/report-error";
import { pushReady, sendPush, type PushMessage, type PushTarget } from "@/lib/server/push";

export const maxDuration = 60;

function allowed(request: Request) {
  const secret = process.env.REMINDER_SECRET ?? "";
  const given = (request.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (secret.length < 32 || given.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(secret));
}

/**
 * Called every 15 minutes by the database (pg_cron). Sends the reminders that
 * are due now. Nobody else can call it: it needs the shared secret.
 */
export async function POST(request: Request) {
  if (!allowed(request)) return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  if (!pushReady()) return NextResponse.json({ error: "Notifications are not set up." }, { status: 503 });

  const secret = process.env.REMINDER_SECRET!;
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("take_due_reminders", { p_secret: secret });
  if (error) {
    await reportError(supabase, { source: "api/reminders/send", message: error.message, url: "/api/reminders/send" }, null);
    return NextResponse.json({ error: "Reminders could not be loaded." }, { status: 500 });
  }

  const due = (data ?? []) as (PushTarget & PushMessage)[];
  const counts = { sent: 0, gone: 0, failed: 0 };

  // A few at a time, so a slow push service does not hold up the rest.
  for (let i = 0; i < due.length; i += 20) {
    await Promise.all(
      due.slice(i, i + 20).map(async (item) => {
        const result = await sendPush(item, { title: item.title, body: item.body, url: item.url, kind: item.kind });
        counts[result]++;
        if (result === "gone") await supabase.rpc("forget_push_subscription", { p_secret: secret, p_endpoint: item.endpoint });
      }),
    );
  }

  if (counts.failed > 0 && counts.failed === due.length) {
    await reportError(
      supabase,
      { source: "api/reminders/send", ...errorText(new Error(`All ${due.length} reminders failed to send.`)), url: "/api/reminders/send" },
      null,
    );
  }

  return NextResponse.json({ due: due.length, ...counts });
}
