
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import Link from "next/link";
import {
  Lock,
  LockKeyhole,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import {
  AuthField,
  focusField,
  PasswordGuide,
} from "@/components/auth/auth-field";
import { AuthShell } from "@/components/auth/auth-shell";
import {
  confirmProblem,
  isPartialMatch,
  newPasswordProblem,
} from "@/lib/auth-fields";
import { LEAKED_PASSWORD, passwordLeaked } from "@/lib/leaked-password";
import { createClient } from "@/lib/supabase/client";
import { needsSecondFactor } from "@/lib/supabase/mfa";
import { getSignedInUser } from "@/lib/supabase/user";

export default function ResetPasswordPage() {
  const router = useRouter();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const problems = {
    password: newPasswordProblem(password),
    confirmPassword: confirmProblem(password, confirmPassword),
  };

  // Changing the password also needs the code, if the account uses one.
  useEffect(() => {
    let active = true;

    async function check() {
      const supabase = createClient();
      const user = await getSignedInUser(supabase);

      if (user && (await needsSecondFactor(supabase, user)) && active) {
        router.replace("/two-factor?next=/reset-password");
      }
    }

    check().catch((err) => console.error("Two-factor check failed:", err));

    return () => {
      active = false;
    };
  }, [router]);

  async function handleResetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const firstProblem = Object.entries(problems).find(([, text]) => text);
    if (firstProblem) {
      setSubmitted(true);
      focusField(firstProblem[0]);
      return;
    }

    setLoading(true);

    if (await passwordLeaked(password)) {
      setLoading(false);
      setError(LEAKED_PASSWORD);
      focusField("password");
      return;
    }

    const supabase = createClient();

    const { error: updateError } = await supabase.auth.updateUser({
      password,
    });

    setLoading(false);

    if (updateError) {
      setError(
        updateError.name === "AuthSessionMissingError"
          ? "This reset link is invalid or has expired. Please request a new one."
          : updateError.message,
      );
      return;
    }

    setSuccess(true);
  }

  return (
    <AuthShell>
      <div className="flex min-h-[calc(100dvh-10rem)] items-center justify-center py-8 text-[#e2e3e0]">
        <div className="w-full max-w-md">
          <section className="rounded-2xl border border-[#424935] bg-[#1a1c1b] p-6 shadow-2xl sm:p-8">
            <div className="mb-7 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#b0f734]/20 bg-[#b0f734]/10 text-[#b0f734]">
              {success ? (
                <CheckCircle2 size={28} />
              ) : (
                <LockKeyhole size={28} />
              )}
            </div>

            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#96da06]">
              Account Security
            </p>

            <h1 className="text-3xl font-extrabold tracking-tight text-white">
              {success ? "Password Updated!" : "Create New Password"}
            </h1>

            <p className="mt-3 text-sm leading-6 text-[#a4ada5]">
              {success
                ? "Your password has been successfully updated. You are signed in and ready to go."
                : "Choose a strong new password for your FitAI Coach account."}
            </p>

            {!success ? (
              <form
                onSubmit={handleResetPassword}
                noValidate
                className="mt-7 space-y-4"
              >
                <AuthField
                  id="password"
                  label="New password"
                  icon={Lock}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Enter new password"
                  value={password}
                  onChange={(value) => {
                    setPassword(value);
                    setError("");
                  }}
                  problem={problems.password}
                  okText="Password accepted."
                  submitted={submitted}
                >
                  <PasswordGuide value={password} />
                </AuthField>

                <AuthField
                  id="confirmPassword"
                  label="Confirm new password"
                  icon={Lock}
                  type="password"
                  autoComplete="new-password"
                  placeholder="Enter the password again"
                  value={confirmPassword}
                  onChange={(value) => {
                    setConfirmPassword(value);
                    setError("");
                  }}
                  problem={problems.confirmPassword}
                  okText="Passwords match."
                  immediate={!isPartialMatch(password, confirmPassword)}
                  submitted={submitted}
                />

                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs leading-5 text-red-300"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-[#b0f734] px-5 py-3.5 text-sm font-bold text-[#121413] transition hover:bg-[#96da06] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Updating Password..." : "Update Password"}
                </button>
              </form>
            ) : (
              <Link
                href="/dashboard"
                className="mt-7 flex w-full items-center justify-center rounded-xl bg-[#b0f734] px-5 py-3.5 text-sm font-bold text-[#121413] transition hover:bg-[#96da06]"
              >
                Continue to Dashboard
              </Link>
            )}

            {!success && (
              <Link
                href="/login"
                className="mt-7 flex min-h-11 items-center justify-center gap-2 text-sm text-[#a4ada5] transition hover:text-white"
              >
                <ArrowLeft size={15} />
                Back to Login
              </Link>
            )}
          </section>

        </div>
      </div>
    </AuthShell>
  );
}
