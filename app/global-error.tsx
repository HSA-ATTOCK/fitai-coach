"use client";

import { useEffect } from "react";

import { reportClientError } from "@/lib/report-client";

/** Shown when even the app's frame fails. It brings its own page. */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    reportClientError(error, "app");
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", background: "#080a09", color: "#f4f7f3", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: 24 }}>
        <title>Something went wrong | FitAI Coach</title>
        <main style={{ maxWidth: 360 }}>
          <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
          <p style={{ color: "#a8b0a9", lineHeight: 1.6 }}>
            FitAI could not open. Your saved data is safe, and the problem has
            been reported.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ marginTop: 16, minHeight: 48, width: "100%", border: 0, borderRadius: 14, background: "#bef264", color: "#0b0f0c", font: "700 16px system-ui, sans-serif", cursor: "pointer" }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
