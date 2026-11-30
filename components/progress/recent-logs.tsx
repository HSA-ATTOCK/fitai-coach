"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

import { notifyDataUpdated, onDataUpdated } from "@/lib/data-events";
import { useUnits } from "@/lib/hooks/use-units";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";
import { deleteWorkout } from "@/lib/workout/api";

const TABS = [
  { table: "weight_logs", label: "Weight" },
  { table: "water_logs", label: "Water" },
  { table: "activities", label: "Activity" },
] as const;

type Table = (typeof TABS)[number]["table"];

interface Row {
  id: string;
  logged_at: string;
  weight_kg?: number;
  amount_ml?: number;
  activity_type?: string;
  duration_minutes?: number;
}

const COLUMNS: Record<Table, string> = {
  weight_logs: "id, logged_at, weight_kg",
  water_logs: "id, logged_at, amount_ml",
  activities: "id, logged_at, activity_type, duration_minutes",
};

/** Recent entries, so mistakes can be removed. */
export function RecentLogs() {
  const [supabase] = useState(() => createClient());
  const userId = useUserId();
  const { format } = useUnits();
  const [table, setTable] = useState<Table>("weight_logs");
  const [rows, setRows] = useState<{ table: Table; items: Row[] } | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;

    async function load() {
      const { data, error: loadError } = await supabase
        .from(table)
        .select(COLUMNS[table])
        .eq("user_id", userId)
        .order("logged_at", { ascending: false })
        .limit(20)
        .overrideTypes<Row[], { merge: false }>();

      if (!active) return;

      if (loadError) {
        setError("Your entries could not be loaded.");
      } else {
        setError("");
        setRows({ table, items: data ?? [] });
      }
    }

    void load();
    const unsubscribe = onDataUpdated(() => void load());

    return () => {
      active = false;
      unsubscribe();
    };
  }, [supabase, userId, table]);

  async function remove(id: string) {
    if (!userId) return;

    try {
      if (table === "activities") {
        await deleteWorkout(supabase, userId, id);
      } else {
        const { error: deleteError } = await supabase
          .from(table)
          .delete()
          .eq("id", id)
          .eq("user_id", userId);
        if (deleteError) throw deleteError;
      }
      notifyDataUpdated();
    } catch (err) {
      console.error("Entry could not be deleted:", err);
      setError("That entry could not be deleted. Please try again.");
    } finally {
      setConfirmId(null);
    }
  }

  function describe(row: Row) {
    if (table === "weight_logs") return format(Number(row.weight_kg));
    if (table === "water_logs") return `${row.amount_ml} ml`;

    const name = (row.activity_type ?? "activity").replace(/_/g, " ");
    return `${name.charAt(0).toUpperCase()}${name.slice(1)}, ${row.duration_minutes ?? 0} min`;
  }

  const items = rows?.table === table ? rows.items : null;

  return (
    <section className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Recent entries</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Remove anything logged by mistake
          </p>
        </div>
        <div className="flex gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.table}
              type="button"
              aria-pressed={tab.table === table}
              onClick={() => setTable(tab.table)}
              className={`min-h-11 rounded-xl px-4 text-xs font-bold ${
                tab.table === table
                  ? "bg-lime-300 text-zinc-950"
                  : "border border-white/10 text-zinc-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-300">
          {error}
        </p>
      )}

      {items?.length === 0 && (
        <p className="mt-4 text-sm text-zinc-400">Nothing logged yet.</p>
      )}

      <ul className="mt-3 max-h-80 divide-y divide-white/5 overflow-y-auto">
        {items?.map((row) => (
          <li
            key={row.id}
            className="flex items-center justify-between gap-3 py-2"
          >
            <span className="min-w-0 truncate text-sm font-semibold text-white">
              {describe(row)}
            </span>
            <span className="ml-auto shrink-0 text-xs text-zinc-400">
              {new Date(row.logged_at).toLocaleString([], {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
            <button
              type="button"
              aria-label={
                confirmId === row.id
                  ? `Confirm delete ${describe(row)}`
                  : `Delete ${describe(row)}`
              }
              onClick={() =>
                confirmId === row.id ? remove(row.id) : setConfirmId(row.id)
              }
              onBlur={() => setConfirmId(null)}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-xs text-zinc-400 hover:text-red-300"
            >
              {confirmId === row.id ? "Delete?" : <Trash2 size={15} />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
