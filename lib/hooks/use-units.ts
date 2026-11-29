"use client";

import { useEffect, useSyncExternalStore } from "react";

import { useUserId } from "@/lib/hooks/use-user-id";
import { kgToLb, lbToKg, round } from "@/lib/stats";
import { createClient } from "@/lib/supabase/client";
import type { UnitSystem } from "@/types/fitness";

// One shared value, loaded once per account.
let current: { userId: string; units: UnitSystem } | null = null;
let loading: string | null = null;
const listeners = new Set<() => void>();

export function setUnits(userId: string, units: UnitSystem) {
  current = { userId, units };
  listeners.forEach((listener) => listener());
}

async function load(userId: string) {
  if (loading === userId) return;
  loading = userId;

  const { data, error } = await createClient()
    .from("profiles")
    .select("units")
    .eq("id", userId)
    .maybeSingle();

  if (loading !== userId) return;
  if (error) {
    loading = null;
    console.error("Units could not be loaded:", error.message);
  } else if (current?.userId !== userId) {
    setUnits(userId, data?.units === "imperial" ? "imperial" : "metric");
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Weights are always stored in kg. This converts them for display. */
export function useUnits() {
  const userId = useUserId();

  useEffect(() => {
    if (userId) void load(userId);
  }, [userId]);

  const units = useSyncExternalStore<UnitSystem>(
    subscribe,
    () => (current && current.userId === userId ? current.units : "metric"),
    () => "metric",
  );

  const imperial = units === "imperial";
  const label = imperial ? "lb" : "kg";
  const fromKg = (kg: number) => round(imperial ? kgToLb(kg) : kg, 1);

  return {
    imperial,
    label,
    fromKg,
    toKg: (value: number) => round(imperial ? lbToKg(value) : value, 2),
    format: (kg: number) => `${fromKg(kg)} ${label}`,
    /** A typical next jump in load, in kg. */
    incrementKg: imperial ? lbToKg(5) : 2.5,
  };
}
