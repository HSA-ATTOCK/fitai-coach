import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { z } from "zod";

import { safePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

const paramsSchema = z.object({
  token_hash: z.string().min(1).max(500),
  type: z.enum(["email", "recovery", "invite", "email_change"]),
});

/**
 * Handles links from the email templates. Unlike /auth/callback it needs
 * nothing stored in the browser, so a link opens on any device.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const parsed = paramsSchema.safeParse({
    token_hash: searchParams.get("token_hash"),
    type: searchParams.get("type"),
  });

  let destination = "/login?error=auth_callback_failed";

  if (parsed.success) {
    const { token_hash, type } = parsed.data;
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash, type });

    if (!error) {
      destination =
        type === "recovery"
          ? "/reset-password"
          : safePath(searchParams.get("next"), "/dashboard");
    }
  }

  redirect(destination);
}
