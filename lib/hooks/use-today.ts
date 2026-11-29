"use client";

import { useMemo, useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  // Re-check on focus so a tab left open past midnight moves to the new day.
  window.addEventListener("focus", onChange);
  return () => window.removeEventListener("focus", onChange);
}

function startOfToday() {
  return new Date().setHours(0, 0, 0, 0);
}

/**
 * Local midnight of the current day, or null while prerendering and hydrating.
 * The clock cannot be read during prerender when Cache Components is enabled.
 */
export function useToday(): Date | null {
  const timestamp = useSyncExternalStore<number | null>(
    subscribe,
    startOfToday,
    () => null,
  );

  return useMemo(
    () => (timestamp === null ? null : new Date(timestamp)),
    [timestamp],
  );
}
