"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";

import { CodeForm } from "@/components/auth/code-form";
import { Dialog } from "@/components/ui/dialog";
import { createClient } from "@/lib/supabase/client";
import { mfaMessage } from "@/lib/supabase/mfa";
import { getSignedInUser } from "@/lib/supabase/user";

interface Factor {
  id: string;
  name: string;
}

interface Enrollment {
  id: string;
  qr: string;
  secret: string;
}

const MAX_FACTORS = 5;

/** Turns two-factor authentication on and off. */
export function TwoFactor() {
  const [supabase] = useState(() => createClient());
  const [factors, setFactors] = useState<Factor[] | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [removing, setRemoving] = useState<Factor | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const user = await getSignedInUser(supabase);
      if (!user) return;

      setFactors(
        (user.factors ?? [])
          .filter(
            (factor) =>
              factor.status === "verified" && factor.factor_type === "totp",
          )
          .map((factor, index) => ({
            id: factor.id,
            name: factor.friendly_name || `Authenticator ${index + 1}`,
          })),
      );
    } catch (err) {
      console.error("Two-factor status could not be loaded:", err);
      setError("Your two-factor status could not be loaded.");
    }
  }, [supabase]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function start() {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      // Clear setups that were started but never finished.
      const user = await getSignedInUser(supabase);
      for (const factor of user?.factors ?? []) {
        if (factor.status === "unverified") {
          await supabase.auth.mfa.unenroll({ factorId: factor.id });
        }
      }

      const { data, error: enrollError } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        issuer: "FitAI Coach",
        // Names must be unique per account.
        friendlyName: `Authenticator added ${new Date().toLocaleString()}`,
      });

      if (enrollError) {
        setError(mfaMessage(enrollError));
        return;
      }

      setEnrollment({
        id: data.id,
        qr: data.totp.qr_code,
        secret: data.totp.secret,
      });
    } catch (err) {
      console.error("Two-factor setup failed:", err);
      setError("Setup could not be started. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function cancelEnrollment() {
    if (enrollment) {
      void supabase.auth.mfa.unenroll({ factorId: enrollment.id });
    }
    setEnrollment(null);
  }

  async function remove(factor: Factor, code: string) {
    // Ask for a fresh code, so an unlocked device is not enough to remove it.
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code,
    });
    if (verifyError) return mfaMessage(verifyError);

    const { error: removeError } = await supabase.auth.mfa.unenroll({
      factorId: factor.id,
    });
    if (removeError) return mfaMessage(removeError);

    await supabase.auth.refreshSession();
    setRemoving(null);
    setMessage("Authenticator removed.");
    await load();
    return null;
  }

  const enabled = Boolean(factors?.length);

  return (
    <section className="rounded-2xl border border-white/5 bg-[#111512] p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
          {enabled ? <ShieldCheck size={22} /> : <ShieldOff size={22} />}
        </div>
        <div>
          <h2 className="font-bold text-white">Two-factor authentication</h2>
          <p className="mt-1 text-xs text-zinc-400">
            {factors === null
              ? "Checking..."
              : enabled
                ? "On. Logging in needs your password and a code."
                : "Off. Add a code from an authenticator app to protect your account."}
          </p>
        </div>
      </div>

      <ul className="mt-4 space-y-2">
        {factors?.map((factor) => (
          <li
            key={factor.id}
            className="flex items-center justify-between gap-3 rounded-xl bg-[#0b0e0c] p-3"
          >
            <span className="min-w-0 break-words text-sm text-zinc-200">
              {factor.name}
            </span>
            <button
              type="button"
              onClick={() => {
                setMessage("");
                setRemoving(factor);
              }}
              aria-label={`Remove ${factor.name}`}
              className="min-h-11 shrink-0 rounded-lg px-3 text-xs font-bold text-zinc-400 hover:text-red-300"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>

      {factors && factors.length < MAX_FACTORS && (
        <button
          type="button"
          onClick={start}
          disabled={busy}
          className="mt-4 min-h-11 rounded-xl border border-white/10 px-4 text-sm font-semibold text-zinc-200 hover:bg-white/5 disabled:opacity-40"
        >
          {busy
            ? "Starting..."
            : enabled
              ? "Add a backup authenticator"
              : "Turn on"}
        </button>
      )}

      {enabled && factors?.length === 1 && (
        <p className="mt-3 text-xs leading-5 text-amber-200">
          Add a backup authenticator on another device. There are no recovery
          codes, so losing your only device locks you out.
        </p>
      )}

      <p role="status" className="mt-2 text-xs text-zinc-300">
        {message}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}

      {enrollment && (
        <Dialog
          labelledBy="enroll-title"
          onClose={cancelEnrollment}
          className="max-w-md"
        >
          <h2 id="enroll-title" className="text-lg font-bold text-white">
            Set up your authenticator
          </h2>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm leading-6 text-zinc-300">
            <li>Open an authenticator app, such as Google Authenticator.</li>
            <li>Scan this code, or type the key below it.</li>
            <li>Enter the 6-digit code the app shows.</li>
          </ol>

          <div className="mx-auto mt-4 w-fit rounded-xl bg-white p-3">
            <Image
              src={enrollment.qr}
              alt="QR code for your authenticator app"
              width={190}
              height={190}
              unoptimized
            />
          </div>
          <p className="mb-5 mt-3 break-all text-center font-mono text-xs text-zinc-300">
            {enrollment.secret}
          </p>

          <CodeForm
            label="Code from your app"
            action="Turn on"
            onSubmit={async (code) => {
              const { error: verifyError } =
                await supabase.auth.mfa.challengeAndVerify({
                  factorId: enrollment.id,
                  code,
                });
              if (verifyError) return mfaMessage(verifyError);

              setEnrollment(null);
              setMessage("Two-factor authentication is on.");
              await load();
              return null;
            }}
          />
          <button
            type="button"
            onClick={cancelEnrollment}
            className="mt-2 min-h-11 w-full text-sm text-zinc-400 hover:text-white"
          >
            Cancel
          </button>
        </Dialog>
      )}

      {removing && (
        <Dialog
          labelledBy="remove-title"
          onClose={() => setRemoving(null)}
          className="max-w-md"
        >
          <h2 id="remove-title" className="text-lg font-bold text-white">
            Remove this authenticator?
          </h2>
          <p className="mb-5 mt-2 text-sm leading-6 text-zinc-400">
            {factors?.length === 1
              ? "This turns two-factor authentication off."
              : "Your other authenticators keep working."}{" "}
            Enter its current code to confirm.
          </p>
          <CodeForm
            label="Code from this authenticator"
            action="Remove"
            onSubmit={(code) => remove(removing, code)}
          />
          <button
            type="button"
            onClick={() => setRemoving(null)}
            className="mt-2 min-h-11 w-full text-sm text-zinc-400 hover:text-white"
          >
            Cancel
          </button>
        </Dialog>
      )}
    </section>
  );
}
