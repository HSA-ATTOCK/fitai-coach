"use client";

import { useState } from "react";

/** A six-digit code from an authenticator app. */
export function CodeForm({
  label,
  action,
  onSubmit,
}: {
  label: string;
  action: string;
  /** Returns an error message, or null when the code was accepted. */
  onSubmit: (code: string) => Promise<string | null>;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || code.length !== 6) return;

        setBusy(true);
        setError("");

        try {
          const problem = await onSubmit(code);
          if (problem) {
            setError(problem);
            setCode("");
          }
        } catch (err) {
          console.error("Code check failed:", err);
          setError("Something went wrong. Please try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label
        htmlFor="authenticator-code"
        className="mb-2 block text-sm font-medium text-white"
      >
        {label}
      </label>
      <input
        id="authenticator-code"
        value={code}
        onChange={(event) =>
          setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
        }
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        autoFocus
        className="min-h-14 w-full rounded-xl border border-[#424935] bg-[#121413] px-4 text-center text-2xl font-bold tracking-[0.4em] text-white outline-none placeholder:text-zinc-600 focus:border-[#b0f734]"
      />

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={busy || code.length !== 6}
        className="mt-5 min-h-12 w-full rounded-xl bg-[#b0f734] text-sm font-bold text-[#121413] hover:bg-[#96da06] disabled:opacity-50"
      >
        {busy ? "Checking..." : action}
      </button>
    </form>
  );
}
