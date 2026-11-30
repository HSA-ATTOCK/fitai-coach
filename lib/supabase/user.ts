import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The signed-in user, or null. Being signed out is a normal state, for example
 * for a moment during logout, so it is not an error. Other failures throw.
 */
export async function getSignedInUser(supabase: SupabaseClient) {
  const { data, error } = await supabase.auth.getUser();

  if (error) {
    if (error.name === "AuthSessionMissingError") return null;
    throw error;
  }

  return data.user;
}
