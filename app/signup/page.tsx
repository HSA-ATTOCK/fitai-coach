
"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AuthField,
  focusField,
  PasswordGuide,
} from "@/components/auth/auth-field";
import { AuthShell } from "@/components/auth/auth-shell";
import {
  VERIFY_EMAIL_KEY,
  VERIFY_NAME_KEY,
} from "@/components/auth/change-signup-email";
import { GoogleButton } from "@/components/auth/google-button";
import {
  confirmProblem,
  emailProblem,
  isPartialMatch,
  nameProblem,
  newPasswordProblem,
} from "@/lib/auth-fields";
import { LEAKED_PASSWORD, passwordLeaked } from "@/lib/leaked-password";
import { createClient } from "@/lib/supabase/client";
import { UserRound, Mail, Lock } from "lucide-react";

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [registered, setRegistered] = useState(false);

  const problems = {
    name: nameProblem(name),
    email: emailProblem(email),
    password: newPasswordProblem(password),
    confirmPassword: confirmProblem(password, confirmPassword),
  };

  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setRegistered(false);

    const firstProblem = Object.entries(problems).find(([, text]) => text);
    if (firstProblem) {
      setSubmitted(true);
      focusField(firstProblem[0]);
      return;
    }

    setLoading(true);

    try {
      if (await passwordLeaked(password)) {
        setError(LEAKED_PASSWORD);
        focusField("password");
        return;
      }

      const { data, error: signupError } =
        await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: name.trim(),
            },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
          },
        });

      if (signupError) {
        setError(signupError.message);
        return;
      }

      if (!data.user) {
        setError("Registration could not be completed. Please try again.");
        return;
      }

      // For an address that already has a confirmed account, Supabase sends no
      // email and returns a user without identities.
      if (!data.session && data.user.identities?.length === 0) {
        setRegistered(true);
        return;
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      // Keep the address out of the URL and browser history.
      sessionStorage.setItem(VERIFY_EMAIL_KEY, email.trim());
      // Used again if the email has to be changed.
      sessionStorage.setItem(VERIFY_NAME_KEY, name.trim());
      router.push("/verify-email");
    } catch (err) {
      console.error("Signup error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell>
      <div className="mx-auto flex w-full max-w-[480px] flex-col justify-center py-4">
        <section className="rounded-2xl border border-[#424935] bg-[#1a1c1b] p-6 shadow-2xl sm:p-8">
          <div className="mb-7">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-[#96da06]">
              Join FitAI Coach
            </p>

            <h1 className="text-3xl font-extrabold tracking-tight text-white">
              Create Account
            </h1>

            <p className="mt-2 text-sm leading-6 text-[#a4ada5]">
              Start your fitness journey with FitAI Coach.
            </p>
          </div>

          <GoogleButton divider="Or register with email" onError={setError} />

          <form onSubmit={handleSignup} noValidate className="space-y-4">
            <AuthField
              id="name"
              label="Full name"
              icon={UserRound}
              autoComplete="name"
              placeholder="Enter your full name"
              value={name}
              onChange={(value) => {
                setName(value);
                setError("");
              }}
              problem={problems.name}
              okText="Looks good."
              submitted={submitted}
            />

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
                setRegistered(false);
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
              autoComplete="new-password"
              placeholder="Create a password"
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
              label="Confirm password"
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

            {registered && (
              <p
                role="alert"
                className="rounded-lg border border-amber-300/30 bg-amber-300/10 p-3 text-xs leading-5 text-amber-100"
              >
                This email already has an account, so no new email was sent.{" "}
                <Link href="/login" className="font-bold underline">
                  Log in
                </Link>{" "}
                or{" "}
                <Link href="/forgot-password" className="font-bold underline">
                  reset your password
                </Link>
                .
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#b0f734] px-5 py-3.5 text-sm font-bold text-[#121413] transition hover:bg-[#96da06] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Creating Account..." : "Create Account"}
            </button>

            <p className="text-center text-xs leading-5 text-[#a4ada5]">
              By creating an account, you agree to the{" "}
              <Link href="/terms" className="font-semibold text-[#b0f734] underline-offset-2 hover:underline">
                Terms of Use
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="font-semibold text-[#b0f734] underline-offset-2 hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </form>

          <p className="mt-7 text-center text-sm text-[#a4ada5]">
            Already have an account?{" "}
            <Link href="/login" className="font-bold text-[#b0f734] hover:underline">
              Sign in
            </Link>
          </p>
        </section>

      </div>
    </AuthShell>
  );
}
