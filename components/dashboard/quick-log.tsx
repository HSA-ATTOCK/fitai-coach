"use client";

import { useState } from "react";
import { Droplets, Footprints, Scale } from "lucide-react";

import { QuickMeals } from "@/components/food/saved-meals";
import { NumberField } from "@/components/workout/number-field";
import { WeightField } from "@/components/workout/weight-field";
import { Card } from "@/components/ui/primitives";
import { notifyDataUpdated } from "@/lib/data-events";
import { useUnits } from "@/lib/hooks/use-units";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";

type Table = "water_logs" | "weight_logs" | "activities";

const ACTIVITIES = ["Walking", "Running", "Cycling", "Swimming", "Yoga", "Sports"];

/** One-tap logging that does not need the AI assistant. */
export function QuickLog() {
  const [supabase] = useState(() => createClient());
  const userId = useUserId();
  const { label: unitLabel, format } = useUnits();
  const [weight, setWeight] = useState(70);
  const [activity, setActivity] = useState(ACTIVITIES[0]);
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState<{
    table: Table;
    id: string;
    label: string;
  } | null>(null);

  async function run(action: () => Promise<void>) {
    if (!userId || busy) return;
    setBusy(true);
    setError("");

    try {
      await action();
      notifyDataUpdated();
    } catch (err) {
      console.error("Quick log failed:", err);
      setError("That could not be saved. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const add = (table: Table, values: Record<string, unknown>, label: string) =>
    run(async () => {
      const { data, error: insertError } = await supabase
        .from(table)
        .insert({
          ...values,
          user_id: userId,
          logged_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (insertError) throw insertError;
      setLast({ table, id: data.id, label });
    });

  const undo = () =>
    run(async () => {
      if (!last) return;

      const { error: deleteError } = await supabase
        .from(last.table)
        .delete()
        .eq("id", last.id)
        .eq("user_id", userId);

      if (deleteError) throw deleteError;
      setLast(null);
    });

  const button =
    "min-h-11 flex-1 rounded-xl border border-white/10 bg-[#0c0f0d] px-2 text-xs font-bold text-zinc-200 transition hover:border-lime-300/40 hover:text-lime-300 disabled:opacity-40";
  const disabled = !userId || busy;

  return (
    <Card className="p-5" aria-label="Quick log">
      <h2 className="font-semibold text-white">Quick log</h2>

      <p className="mt-4 flex items-center gap-2 text-xs text-zinc-400">
        <Droplets size={15} className="text-lime-300" /> Water
      </p>
      <div className="mt-2 flex gap-2">
        {[200, 250, 500].map((amount) => (
          <button
            key={amount}
            type="button"
            disabled={disabled}
            aria-label={`Log ${amount} ml of water`}
            onClick={() =>
              add("water_logs", { amount_ml: amount }, `${amount} ml water`)
            }
            className={button}
          >
            +{amount} ml
          </button>
        ))}
      </div>

      <p className="mt-4 flex items-center gap-2 text-xs text-zinc-400">
        <Scale size={15} className="text-lime-300" /> Weight ({unitLabel})
      </p>
      <div className="mt-2 flex gap-2">
        <WeightField
          label="Body weight"
          kg={weight}
          minKg={20}
          maxKg={350}
          fine
          onChange={setWeight}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            add(
              "weight_logs",
              { weight_kg: weight, notes: "Logged from dashboard" },
              format(weight),
            )
          }
          className={button}
        >
          Save weight
        </button>
      </div>

      <p className="mt-4 flex items-center gap-2 text-xs text-zinc-400">
        <Footprints size={15} className="text-lime-300" /> Activity (minutes)
      </p>
      <select
        aria-label="Activity"
        value={activity}
        onChange={(event) => setActivity(event.target.value)}
        className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#151916] px-3 text-base text-white"
      >
        {ACTIVITIES.map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
      <div className="mt-2 flex gap-2">
        <NumberField
          label="Activity minutes"
          value={minutes}
          min={1}
          max={1440}
          step={5}
          integer
          onChange={setMinutes}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            add(
              "activities",
              {
                activity_type: activity.toLowerCase(),
                duration_minutes: minutes,
                notes: "Logged from dashboard",
              },
              `${minutes} min ${activity.toLowerCase()}`,
            )
          }
          className={button}
        >
          Save activity
        </button>
      </div>

      <QuickMeals />

      <div role="status" className="mt-3 min-h-5 text-xs">
        {error ? (
          <span className="text-red-300">{error}</span>
        ) : (
          last && (
            <span className="text-zinc-300">
              Saved {last.label}.{" "}
              <button
                type="button"
                onClick={undo}
                disabled={busy}
                className="font-bold text-lime-300 underline"
              >
                Undo
              </button>
            </span>
          )
        )}
      </div>
    </Card>
  );
}
