"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Lock, Mail, UserRound } from "lucide-react";

import { AuthField, focusField } from "@/components/auth/auth-field";
import { emailProblem, nameProblem, newPasswordProblem } from "@/lib/auth-fields";
import { LEAKED_PASSWORD, passwordLeaked } from "@/lib/leaked-password";
import { createClient } from "@/lib/supabase/client";

export const VERIFY_EMAIL_KEY = "fitai:verify-email";
export const VERIFY_NAME_KEY = "fitai:verify-name";

/**
 * Signs up again with the right address when the first one was mistyped. An
 * unconfirmed account cannot log in, so its address cannot be changed in
 * place. The mistyped one stays unconfirmed and cannot be used.
 */
export function ChangeSignupEmail({
  current,
  onChanged,
  onCancel,
}: {
  current: string;
  onChanged: (email: string) => void;
  onCancel: () => void;
}) {
  const router = useRouter();
  // The name typed at signup, if this tab still has it.
  const [name, setName] = useState(() => {
    try {
      return sessionStorage.getItem(VERIFY_NAME_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const same =
    email.trim().toLowerCase() === current.trim().toLowerCase() && current !== "";
  const problems = {
    "signup-name": nameProblem(name),
    "new-email": emailProblem(email) || (same ? "This is the address you used already." : ""),
    "signup-password": newPasswordProblem(password),
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const first = Object.entries(problems).find(([, text]) => text);
    if (first) {
      setSubmitted(true);
      focusField(first[0]);
      return;
    }

    setLoading(true);

    try {
      if (await passwordLeaked(password)) {
        setError(LEAKED_PASSWORD);
        focusField("signup-password");
        return;
      }

      const { data, error: signupError } = await createClient().auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: name.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });

      if (signupError) {
        setError(
          /rate limit/i.test(signupError.message)
            ? "Too many emails were sent. Please wait a few minutes and try again."
            : signupError.message,
        );
        return;
      }

      // An address with a confirmed account gets no email.
      if (!data.session && data.user?.identities?.length === 0) {
        setError("This email already has an account. Please log in instead.");
        return;
      }

      if (data.session) {
        router.push("/dashboard");
        router.refresh();
        return;
      }

      try {
        sessionStorage.setItem(VERIFY_EMAIL_KEY, email.trim());
        sessionStorage.setItem(VERIFY_NAME_KEY, name.trim());
      } catch {
        // Only this page shows the address.
      }
      onChanged(email.trim());
    } catch (err) {
      console.error("Changing the signup email failed:", err);
      setError("Something went wrong. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-labelledby="change-email-title"
      className="mt-4 space-y-4 rounded-xl border border-[#424935] bg-[#121413] p-4"
    >
      <div>
        <h2 id="change-email-title" className="text-base font-bold text-white">
          Use a different email
        </h2>
        <p className="mt-1 text-xs leading-5 text-[#a4ada5]">
          We&apos;ll send a new confirmation link there. Check your name, and
          enter the password you chose or a new one.
        </p>
      </div>

      <AuthField
        id="signup-name"
        label="Full name"
        icon={UserRound}
        autoComplete="name"
        placeholder="Enter your full name"
        value={name}
        onChange={(value) => {
          setName(value);
          setError("");
        }}
        problem={problems["signup-name"]}
        submitted={submitted}
      />

      <AuthField
        id="new-email"
        label="Correct email address"
        icon={Mail}
        type="email"
        autoComplete="email"
        placeholder="you@example.com"
        value={email}
        onChange={(value) => {
          setEmail(value);
          setError("");
        }}
        problem={problems["new-email"]}
        okText="Looks good."
        submitted={submitted}
      />

      <AuthField
        id="signup-password"
        label="Password"
        icon={Lock}
        type="password"
        autoComplete="new-password"
        placeholder="At least 8 characters"
        value={password}
        onChange={(value) => {
          setPassword(value);
          setError("");
        }}
        problem={problems["signup-password"]}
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

      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="min-h-12 rounded-xl border border-[#424935] px-4 text-sm font-semibold text-white hover:border-[#b0f734] disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className="min-h-12 rounded-xl bg-[#b0f734] px-4 text-sm font-bold text-[#121413] hover:bg-[#96da06] disabled:opacity-50"
        >
          {loading ? "Sending..." : "Send link to this email"}
        </button>
      </div>
    </form>
  );
}
