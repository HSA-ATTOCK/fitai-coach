import type { SupabaseClient, User } from "@supabase/supabase-js";

export const hasSecondFactor = (user: User) =>
  user.factors?.some((factor) => factor.status === "verified") ?? false;

/**
 * Whether the user has two-factor authentication but has not entered a code in
 * this session. Pass a user from `getUser`, which comes from the auth server.
 */
export async function needsSecondFactor(supabase: SupabaseClient, user: User) {
  if (!hasSecondFactor(user)) return false;

  const { data, error } = await supabase.auth.getClaims();
  return Boolean(error) || data?.claims.aal !== "aal2";
}

/** Readable text for errors from the two-factor calls. */
export function mfaMessage(error: { code?: string; message: string }) {
  switch (error.code) {
    case "mfa_verification_failed":
    case "mfa_verification_rejected":
      return "That code is not correct. Check your app and try the newest code.";
    case "mfa_challenge_expired":
      return "That took too long. Please enter a new code.";
    case "over_request_rate_limit":
      return "Too many attempts. Please wait a moment and try again.";
    case "mfa_totp_enroll_not_enabled":
      return "Two-factor authentication is not enabled for this app yet.";
    case "insufficient_aal":
      return "Please log in again with your code before changing this.";
    default:
      return error.message;
  }
}
