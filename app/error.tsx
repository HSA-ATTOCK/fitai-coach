"use client";

import { useEffect } from "react";

import { PrimaryButton } from "@/components/ui/primitives";
import { reportClientError } from "@/lib/report-client";

export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    reportClientError(error, "page");
  }, [error]);

  return (
    <div
      role="alert"
      className="flex min-h-[60vh] flex-col items-center justify-center text-center"
    >
      <h1 className="text-2xl font-bold text-white">Something went wrong</h1>
      <p className="mt-2 max-w-sm text-sm text-zinc-400">
        This page could not be shown. Your saved data is not affected, and the problem has been reported.
      </p>
      <PrimaryButton className="mt-6" onClick={() => retry()}>
        Try again
      </PrimaryButton>
    </div>
  );
}
