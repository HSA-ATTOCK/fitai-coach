"use client";

import { useState } from "react";
import { Download } from "lucide-react";

import { useUserId } from "@/lib/hooks/use-user-id";
import { dayKey } from "@/lib/stats";
import { createClient } from "@/lib/supabase/client";

const TABLES = [
  ["profiles", "id"],
  ["meals", "user_id"],
  ["water_logs", "user_id"],
  ["weight_logs", "user_id"],
  ["activities", "user_id"],
  ["workout_exercises", "user_id"],
  ["workout_sets", "user_id"],
  ["workout_plans", "user_id"],
  ["fitness_goals", "user_id"],
  ["fitness_onboarding", "user_id"],
  ["saved_meals", "user_id"],
  ["body_measurements", "user_id"],
  ["weekly_checkins", "user_id"],
  ["reminder_settings", "user_id"],
  ["coach_memory", "user_id"],
] as const;

const PAGE = 1000;

/** Downloads everything the user has saved as one JSON file. */
export function ExportData() {
  const [supabase] = useState(() => createClient());
  const userId = useUserId();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function readAll(table: string, owner: string) {
    const rows: unknown[] = [];

    for (;;) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq(owner, userId)
        .order(table === "fitness_onboarding" ? "user_id" : "id")
        .range(rows.length, rows.length + PAGE - 1);

      // The plans table may not have been created yet.
      if (error?.code === "PGRST205" || error?.code === "42P01") return rows;
      if (error) throw new Error(error.message);

      rows.push(...(data ?? []));
      if ((data ?? []).length < PAGE) return rows;
    }
  }

  async function download() {
    if (!userId) return;
    setBusy(true);
    setMessage("");

    try {
      const result: Record<string, unknown> = {};
      for (const [table, owner] of TABLES) {
        result[table] = await readAll(table, owner);
      }

      const url = URL.createObjectURL(
        new Blob([JSON.stringify(result, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = `fitai-export-${dayKey(new Date())}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      setMessage("Your download has started.");
    } catch (error) {
      console.error("Export failed:", error);
      setMessage("Your data could not be exported. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-white/5 bg-[#111512] p-5 sm:p-6">
      <h2 className="font-bold text-white">Your data</h2>
      <p className="mt-1 text-xs leading-5 text-zinc-400">
        Download your profile, meals, logs, workouts and plans as a JSON file.
      </p>
      <button
        type="button"
        onClick={download}
        disabled={!userId || busy}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-zinc-200 hover:bg-white/5 disabled:opacity-40"
      >
        <Download size={16} /> {busy ? "Preparing..." : "Export my data"}
      </button>
      <p role="status" className="mt-2 text-xs text-zinc-300">
        {message}
      </p>
    </section>
  );
}
