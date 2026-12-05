import { NextResponse } from "next/server";

import { countAiUse } from "@/lib/server/ai-limit";
import { pushReady, sendPush } from "@/lib/server/push";
import { needsSecondFactor } from "@/lib/supabase/mfa";
import { createClient } from "@/lib/supabase/server";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Sends a test notification to the person's own phones. */
export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail(401, "Please log in first.");
  if (await needsSecondFactor(supabase, user)) return fail(403, "Please enter your two-factor code first.");
  if (!pushReady()) return fail(503, "Notifications are not set up on this site yet.");
  if ((await countAiUse(supabase, "push-test", user.id)) > 0) return fail(429, "Please wait a minute before trying again.");

  const { data, error } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", user.id);
  if (error) return fail(500, "Your phones could not be loaded.");
  if (!data?.length) return fail(404, "Turn on reminders on this phone first.");

  let sent = 0;
  for (const target of data) {
    const result = await sendPush(target, {
      title: "Reminders are on",
      body: "This is how FitAI reminders look. You can change them in Profile.",
      url: "/profile",
      kind: "test",
    });
    if (result === "sent") sent++;
    if (result === "gone") await supabase.from("push_subscriptions").delete().eq("id", target.id).eq("user_id", user.id);
  }

  if (!sent) return fail(502, "The notification could not be sent. Turn reminders off and on again.");
  return NextResponse.json({ sent });
}
