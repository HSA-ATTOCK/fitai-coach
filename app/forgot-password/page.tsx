
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { AuthField, focusField } from "@/components/auth/auth-field";
import { AuthShell } from "@/components/auth/auth-shell";
import { emailProblem } from "@/lib/auth-fields";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [tried, setTried] = useState(false);

  const problem = emailProblem(email);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const normalizedEmail = email.trim();

    if (problem) {
      setTried(true);
      focusField("email");
      return;
    }

    setLoading(true);

    const supabase = createClient();

    const { error: recoveryError } =
      await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });

    setLoading(false);

    if (recoveryError) {
      setError(recoveryError.message);
      return;
    }

    setSubmitted(true);
  }

  return (
    <AuthShell>
      <div className="mx-auto flex min-h-[calc(100vh-130px)] max-w-5xl items-center justify-center px-4 py-10">
        <div className="w-full max-w-[480px]">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#B7FF3C]/20 bg-[#B7FF3C]/10">
              <LockKeyhole className="h-8 w-8 text-[#B7FF3C]" />
            </div>

            <p className="mb-3 font-mono text-xs tracking-[0.25em] text-[#B7FF3C]">
              ACCOUNT RECOVERY
            </p>

            <h1 className="text-3xl font-bold tracking-tight text-white">
              Forgot Password?
            </h1>

            <p className="mt-3 text-sm leading-6 text-gray-400">
              Enter the email address associated with your account.
              We&apos;ll send you a password recovery link.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#171B18] p-6 shadow-2xl sm:p-8">
            {!submitted ? (
              <>
                <form
                  onSubmit={handleSubmit}
                  noValidate
                  className="space-y-4"
                >
                  <AuthField
                    id="email"
                    label="Email address"
                    icon={Mail}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(value) => {
                      setEmail(value);
                      setError("");
                    }}
                    problem={problem}
                    okText="Looks good."
                    submitted={tried}
                  />

                  {error && (
                    <p role="alert" className="text-sm text-red-300">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-[#B7FF3C] py-3.5 text-sm font-bold text-black transition hover:bg-[#a6ed2e] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loading ? "Sending..." : "Send Recovery Link"}
                  </button>
                </form>

                <div className="mt-7 border-t border-white/10 pt-6 text-center">
                  <Link
                    href="/login"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-gray-400 transition hover:text-[#B7FF3C]"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back to Login
                  </Link>
                </div>
              </>
            ) : (
              <div className="py-4 text-center">
                <CheckCircle2 className="mx-auto mb-5 h-14 w-14 text-[#B7FF3C]" />

                <h2 className="text-xl font-bold text-white">
                  Check Your Email
                </h2>

                <p className="mt-3 text-sm leading-6 text-gray-400">
                  If an account exists for{" "}
                  <span className="font-medium text-white">{email}</span>,
                  you&apos;ll receive a password recovery link.
                </p>

                <div className="mt-6 rounded-xl border border-[#B7FF3C]/20 bg-[#B7FF3C]/5 p-4 text-left">
                  <p className="text-xs font-bold tracking-wider text-[#B7FF3C]">
                    NEXT STEP
                  </p>
                  <p className="mt-2 text-sm leading-6 text-gray-400">
                    Open the recovery email and click its link. You&apos;ll be
                    redirected to FitAI Coach to create a new password.
                    Check your spam folder if necessary.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setError("");
                  }}
                  className="mt-5 text-sm font-medium text-[#B7FF3C] hover:underline"
                >
                  Try another email
                </button>

                <Link
                  href="/login"
                  className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#B7FF3C] py-3.5 text-sm font-bold text-black transition hover:bg-[#a6ed2e]"
                >
                  Return to Login
                </Link>
              </div>
            )}
          </div>

        </div>
      </div>
    </AuthShell>
  );
}
