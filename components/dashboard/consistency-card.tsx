"use client";

import { useEffect, useState } from "react";
import { Check, Flame } from "lucide-react";

import { Card } from "@/components/ui/primitives";
import { onDataUpdated } from "@/lib/data-events";
import { useToday } from "@/lib/hooks/use-today";
import { useUserId } from "@/lib/hooks/use-user-id";
import { currentStreak, dayKey } from "@/lib/stats";
import { createClient } from "@/lib/supabase/client";

const WINDOW_DAYS = 60;
const TABLES = ["meals", "activities", "water_logs", "weight_logs"] as const;

interface Loaded {
  dates: string[];
  workouts: string[];
}

/** Logging streak and this week at a glance. */
export function ConsistencyCard() {
  const [supabase] = useState(() => createClient());
  const userId = useUserId();
  const today = useToday();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const time = today?.getTime();

  useEffect(() => {
    if (!userId || time === undefined) return;
    let active = true;

    async function load() {
      const since = new Date(time!);
      since.setDate(since.getDate() - WINDOW_DAYS);

      const results = await Promise.all(
        TABLES.map((table) =>
          supabase
            .from(table)
            .select("logged_at")
            .eq("user_id", userId)
            .gte("logged_at", since.toISOString())
            .order("logged_at", { ascending: false }),
        ),
      );

      const failed = results.find((result) => result.error);
      if (failed) {
        console.error("Streak could not be loaded:", failed.error?.message);
        return;
      }

      if (active) {
        setLoaded({
          dates: results.flatMap((result) =>
            (result.data ?? []).map((row) => row.logged_at as string),
          ),
          workouts: (results[1].data ?? []).map(
            (row) => row.logged_at as string,
          ),
        });
      }
    }

    void load();
    const unsubscribe = onDataUpdated(() => void load());

    return () => {
      active = false;
      unsubscribe();
    };
  }, [supabase, userId, time]);

  if (!today || !loaded) return null;

  const streak = currentStreak(loaded.dates, today);
  const logged = new Set(loaded.dates.map(dayKey));
  const trained = new Set(loaded.workouts.map(dayKey));
  const monday = new Date(today);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + index);
    return date;
  });
  const active = week.filter((date) => trained.has(dayKey(date))).length;

  return (
    <Card className="p-5" aria-label="Consistency">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-white">This week</h2>
          <p className="mt-1 text-xs text-zinc-400">
            Active on {active} {active === 1 ? "day" : "days"}
          </p>
        </div>
        <p className="flex items-center gap-2 text-sm font-bold text-lime-300">
          <Flame size={18} aria-hidden="true" />
          {streak >= WINDOW_DAYS ? `${WINDOW_DAYS}+` : streak} day streak
        </p>
      </div>

      <ol className="mt-4 grid grid-cols-7 gap-1.5 text-center">
        {week.map((date) => {
          const key = dayKey(date);
          const name = date.toLocaleDateString("en-US", { weekday: "long" });

          return (
            <li key={key}>
              <span
                aria-hidden="true"
                className="text-[10px] font-semibold text-zinc-400"
              >
                {name.slice(0, 1)}
              </span>
              <span
                className={`mx-auto mt-1 flex h-8 w-8 items-center justify-center rounded-full border ${
                  trained.has(key)
                    ? "border-lime-300 bg-lime-300 text-zinc-950"
                    : logged.has(key)
                      ? "border-lime-300/60 text-lime-300"
                      : "border-white/10 text-transparent"
                }`}
              >
                <Check size={14} aria-hidden="true" />
              </span>
              <span className="sr-only">
                {name}:{" "}
                {trained.has(key)
                  ? "active"
                  : logged.has(key)
                    ? "logged"
                    : "nothing logged"}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-[11px] text-zinc-400">
        Filled: activity or workout. Outlined: food, water or weight logged.
      </p>
    </Card>
  );
}
