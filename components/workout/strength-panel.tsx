"use client";

import { useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { useUnits } from "@/lib/hooks/use-units";
import { estimateOneRepMax } from "@/lib/stats";

interface WorkoutLike {
  logged_at: string;
  exercises: {
    exercise_name: string;
    set_details: { reps: number; weight_kg: number; completed: boolean }[];
  }[];
}

interface Best {
  weight: number;
  reps: number;
  date: string;
}

/** Heaviest sets and estimated one-rep max over time. */
export function StrengthPanel({ workouts }: { workouts: WorkoutLike[] }) {
  const { format, fromKg, label } = useUnits();
  const [picked, setPicked] = useState<string | null>(null);

  const { records, history } = useMemo(() => {
    const bests = new Map<string, Best>();
    const series = new Map<string, { date: string; max: number }[]>();

    // Oldest first, so a record keeps the date it was first reached.
    for (const workout of [...workouts].reverse()) {
      for (const exercise of workout.exercises) {
        let top = 0;

        for (const set of exercise.set_details) {
          if (!set.completed || set.weight_kg <= 0) continue;

          const best = bests.get(exercise.exercise_name);
          if (
            !best ||
            set.weight_kg > best.weight ||
            (set.weight_kg === best.weight && set.reps > best.reps)
          ) {
            bests.set(exercise.exercise_name, {
              weight: set.weight_kg,
              reps: set.reps,
              date: workout.logged_at,
            });
          }

          top = Math.max(top, estimateOneRepMax(set.weight_kg, set.reps) ?? 0);
        }

        if (top > 0) {
          const list = series.get(exercise.exercise_name) ?? [];
          list.push({ date: workout.logged_at, max: top });
          series.set(exercise.exercise_name, list);
        }
      }
    }

    return {
      records: [...bests].sort((a, b) => b[1].weight - a[1].weight),
      history: series,
    };
  }, [workouts]);

  if (records.length === 0) return null;

  const names = [...history.keys()].sort(
    (a, b) => (history.get(b)?.length ?? 0) - (history.get(a)?.length ?? 0),
  );
  const selected = picked && history.has(picked) ? picked : names[0];
  const shortDate = (value: string) =>
    new Date(value).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  const data = (history.get(selected) ?? []).map((point) => ({
    label: shortDate(point.date),
    max: fromKg(point.max),
  }));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
        <h2 className="flex items-center gap-2 text-base font-bold text-white">
          <Trophy size={18} className="text-lime-300" /> Personal bests
        </h2>
        <p className="mt-1 text-xs text-zinc-400">
          Heaviest completed sets in the last 90 days
        </p>
        <ul className="mt-4 divide-y divide-white/5">
          {records.slice(0, 8).map(([name, best]) => (
            <li
              key={name}
              className="flex items-center justify-between gap-3 py-2.5 text-sm"
            >
              <span className="min-w-0 truncate text-zinc-300">{name}</span>
              <span className="shrink-0 text-right">
                <strong className="text-white">
                  {format(best.weight)} × {best.reps}
                </strong>
                <span className="ml-2 text-xs text-zinc-400">
                  {shortDate(best.date)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {selected && (
        <section className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-white">Strength trend</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Estimated one-rep max ({label}), from sets of 12 reps or fewer
              </p>
            </div>
            <select
              aria-label="Exercise for strength trend"
              value={selected}
              onChange={(event) => setPicked(event.target.value)}
              className="min-h-10 max-w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-xs text-white"
            >
              {names.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>

          {data.length >= 2 ? (
            <div className="mt-4 h-[230px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data} margin={{ top: 8, right: 12, left: 0 }}>
                  <CartesianGrid
                    stroke="#293029"
                    strokeDasharray="3 5"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "#a4ada5", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={["dataMin - 5", "dataMax + 5"]}
                    tick={{ fill: "#a4ada5", fontSize: 11 }}
                    tickFormatter={(value) => String(Math.round(Number(value)))}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#171b18",
                      border: "1px solid #303730",
                      borderRadius: 12,
                    }}
                    formatter={(value) => [`${value} ${label}`, "Estimated max"]}
                  />
                  <Line
                    type="monotone"
                    dataKey="max"
                    stroke="#b7ff3c"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "#111512", stroke: "#b7ff3c" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="mt-6 rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
              Estimated max: <strong>{format(data[0] ? (history.get(selected)?.[0].max ?? 0) : 0)}</strong>.
              Train it once more to see a trend.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
