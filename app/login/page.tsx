
"use client";

import { Suspense, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Lock, Mail } from "lucide-react";
import { AuthField, focusField } from "@/components/auth/auth-field";
import { AuthShell } from "@/components/auth/auth-shell";
import { GoogleButton } from "@/components/auth/google-button";
import { accountStatus, NO_ACCOUNT, NOT_CONFIRMED } from "@/lib/account-status";
import { emailProblem, loginMessage } from "@/lib/auth-fields";
import { safePath } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/client";

function LoginForm() {
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const problems = {
    email: emailProblem(email),
    password: password ? "" : "Enter your password.",
  };

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");

    const firstProblem = Object.entries(problems).find(([, text]) => text);
    if (firstProblem) {
      setSubmitted(true);
      focusField(firstProblem[0]);
      return;
    }

    setLoading(true);

    const supabase = createClient();

    const { error: loginError } =
      await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

    if (loginError) {
      // Supabase does not say whether the email or the password was wrong.
      const found =
        loginError.code === "invalid_credentials"
          ? await accountStatus(supabase, email)
          : "unknown";
      setLoading(false);
      setError(
        found === "none"
          ? NO_ACCOUNT
          : found === "unconfirmed"
            ? NOT_CONFIRMED
            : found === "ok"
              ? "The password is not correct. Try again, or use Forgot password."
              : loginMessage(loginError),
      );
      return;
    }

    setLoading(false);

    // A full load: the router may remember redirects from the old login state.
    window.location.assign(
      safePath(searchParams.get("next"), "/dashboard"),
    );
  }

  return (
    <AuthShell>
      <div className="flex min-h-[calc(100dvh-10rem)] items-center justify-center py-8 text-[#e2e3e0]">
        <div className="w-full max-w-md">
          <section className="rounded-2xl border border-[#424935] bg-[#1a1c1b] p-6 shadow-xl sm:p-8">
            <h1 className="text-3xl font-extrabold tracking-tight">
              Welcome Back
            </h1>

            <p className="mt-2 text-sm text-[#a4ada5]">
              Sign in to continue your fitness journey.
            </p>

            <GoogleButton divider="Or continue with email" onError={setError} />

            <form
              onSubmit={handleLogin}
              noValidate
              className="mt-8 space-y-4"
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
                problem={problems.email}
                okText="Looks good."
                submitted={submitted}
              />

              <AuthField
                id="password"
                label="Password"
                icon={Lock}
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(value) => {
                  setPassword(value);
                  setError("");
                }}
                problem={problems.password}
                action={
                  <Link
                    href="/forgot-password"
                    className="-my-3 inline-flex min-h-11 items-center text-xs font-semibold text-[#b0f734] hover:underline"
                  >
                    Forgot password?
                  </Link>
                }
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

              {searchParams.get("deleted") === "1" && (
                <p
                  role="status"
                  className="rounded-lg border border-[#b0f734]/30 bg-[#b0f734]/10 p-3 text-xs leading-5 text-[#b0f734]"
                >
                  Your account and all its data were deleted.
                </p>
              )}

              {searchParams.get("error") === "auth_callback_failed" && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs leading-5 text-red-300"
                >
                  Email confirmation failed or the link has expired. Please
                  try again or request a new confirmation email.
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-[#b0f734] px-5 py-3.5 text-sm font-bold text-[#121413] transition hover:bg-[#96da06] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Signing In..." : "Sign In"}
              </button>
            </form>

            <p className="mt-7 text-center text-sm text-[#a4ada5]">
              Don&apos;t have an account?{" "}
              <Link
                href="/signup"
                className="font-bold text-[#b0f734] hover:underline"
              >
                Create account
              </Link>
            </p>
          </section>

        </div>
      </div>
    </AuthShell>
    );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Loading...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
