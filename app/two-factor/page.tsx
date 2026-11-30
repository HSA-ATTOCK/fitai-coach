"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

import { CodeForm } from "@/components/auth/code-form";
import { safePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/client";
import { hasSecondFactor, mfaMessage, needsSecondFactor } from "@/lib/supabase/mfa";
import { getSignedInUser } from "@/lib/supabase/user";

function TwoFactor() {
  const router = useRouter();
  const next = safePath(useSearchParams().get("next"), "/dashboard");
  const [supabase] = useState(() => createClient());
  const [factors, setFactors] = useState<{ id: string; name: string }[] | null>(
    null,
  );
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const user = await getSignedInUser(supabase);
        if (!active) return;

        if (!user) {
          router.replace("/login");
          return;
        }
        if (!hasSecondFactor(user) || !(await needsSecondFactor(supabase, user))) {
          if (active) router.replace(next);
          return;
        }
        if (!active) return;

        const list = (user.factors ?? [])
          .filter(
            (factor) =>
              factor.status === "verified" && factor.factor_type === "totp",
          )
          .map((factor, index) => ({
            id: factor.id,
            name: factor.friendly_name || `Authenticator ${index + 1}`,
          }));

        setFactors(list);
        setSelected(list[0]?.id ?? "");
      } catch (err) {
        console.error("Two-factor check failed:", err);
        if (active) setError("Your account could not be checked. Please reload.");
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [supabase, router, next]);

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-md items-center py-8">
      <section className="w-full rounded-2xl border border-[#424935] bg-[#1a1c1b] p-6 shadow-xl sm:p-8">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#b0f734]/10 text-[#b0f734]">
          <ShieldCheck size={28} aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-2xl font-extrabold text-white">
          Enter your code
        </h1>
        <p className="mb-6 mt-2 text-sm leading-6 text-zinc-400">
          Open your authenticator app and enter the current code for FitAI Coach.
        </p>

        {error && (
          <p role="alert" className="text-sm text-red-300">
            {error}
          </p>
        )}

        {factors && factors.length > 1 && (
          <select
            aria-label="Authenticator"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className="mb-4 min-h-11 w-full rounded-xl border border-[#424935] bg-[#121413] px-3 text-sm text-white"
          >
            {factors.map((factor) => (
              <option key={factor.id} value={factor.id}>
                {factor.name}
              </option>
            ))}
          </select>
        )}

        {factors ? (
          <CodeForm
            label="6-digit code"
            action="Verify"
            onSubmit={async (code) => {
              const { error: verifyError } =
                await supabase.auth.mfa.challengeAndVerify({
                  factorId: selected,
                  code,
                });
              if (verifyError) return mfaMessage(verifyError);

              // A full load: the router may remember redirects from the old login state.
              window.location.replace(next);
              return null;
            }}
          />
        ) : (
          !error && <p className="text-sm text-zinc-400">Loading...</p>
        )}

        <p className="mt-6 text-xs leading-5 text-zinc-400">
          Lost your authenticator? Contact support to recover your account. You
          can log out at the top of the page.
        </p>
      </section>
    </div>
  );
}

export default function TwoFactorPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-zinc-400">Loading...</p>}>
      <TwoFactor />
    </Suspense>
  );
}
