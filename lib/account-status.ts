import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Whether an email has an account: "ok", "unconfirmed" (signed up but never
 * opened the confirmation email) or "none". "unknown" when the check is
 * unavailable or limited; the screens then use their usual wording.
 */
export type AccountStatus = "ok" | "unconfirmed" | "none" | "unknown";

export function readAccountStatus(value: unknown): AccountStatus {
  return value === "ok" || value === "unconfirmed" || value === "none" ? value : "unknown";
}

export async function accountStatus(supabase: SupabaseClient, email: string): Promise<AccountStatus> {
  try {
    const { data, error } = await supabase.rpc("account_status", { p_email: email.trim() });
    return error ? "unknown" : readAccountStatus(data);
  } catch {
    return "unknown";
  }
}

export const NO_ACCOUNT = "No account uses this email. Check the spelling, or create an account.";
export const NOT_CONFIRMED = "This email is not confirmed yet. Open the confirmation email we sent you, or send it again.";
