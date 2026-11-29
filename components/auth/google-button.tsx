"use client";

import { createClient } from "@/lib/supabase/client";

/**
 * Shown only when NEXT_PUBLIC_GOOGLE_AUTH is "true", after the Google provider
 * has been enabled in Supabase.
 */
export function GoogleButton({
  divider,
  onError,
}: {
  divider: string;
  onError: (message: string) => void;
}) {
  if (process.env.NEXT_PUBLIC_GOOGLE_AUTH !== "true") return null;

  async function signIn() {
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
      },
    });

    if (error) onError(error.message);
  }

  return (
    <>
      <button
        type="button"
        onClick={signIn}
        className="mt-6 flex w-full items-center justify-center gap-3 rounded-xl border border-[#424935] bg-[#121413] px-4 py-3 text-sm font-semibold text-white transition hover:border-[#b0f734]"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-sm font-bold text-[#4285F4]">
          G
        </span>
        Continue with Google
      </button>

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#424935]" />
        <span className="text-[10px] uppercase tracking-widest text-zinc-400">
          {divider}
        </span>
        <div className="h-px flex-1 bg-[#424935]" />
      </div>
    </>
  );
}
