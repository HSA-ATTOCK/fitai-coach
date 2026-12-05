"use client";

import { useEffect, useState } from "react";
import { Droplets, Dumbbell, Flame, Lock, Scale, Trophy, Utensils } from "lucide-react";

import { badges, describeRecord, type History, type PersonalRecord } from "@/lib/achievements";
import { loadHistory } from "@/lib/achievements-data";
import { onDataUpdated } from "@/lib/data-events";
import { useToday } from "@/lib/hooks/use-today";
import { useUnits } from "@/lib/hooks/use-units";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";

const ICONS = {
  flame: Flame,
  dumbbell: Dumbbell,
  utensils: Utensils,
  droplets: Droplets,
  scale: Scale,
  trophy: Trophy,
};

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString([], { day: "numeric", month: "short" });

/** Badges and the best set of every exercise. */
export function Achievements() {
  const userId = useUserId();
  const today = useToday();
  const { format } = useUnits();
  const [data, setData] = useState<{ history: History; records: PersonalRecord[] } | null>(null);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    const load = () =>
      loadHistory(createClient(), userId)
        .then((result) => {
          if (active) {
            setData(result);
            setError("");
          }
        })
        .catch((err) => {
          console.error("Achievements could not be loaded:", err);
          if (active) setError("Your achievements could not be loaded.");
        });

    void load();
    const unsubscribe = onDataUpdated(() => void load());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  if (error) return <p className="text-sm text-red-300">{error}</p>;
  if (!data || !today) {
    return <div className="h-40 animate-pulse rounded-2xl bg-white/[0.04]" aria-label="Loading achievements" />;
  }

  const list = badges(data.history, today);
  const earned = list.filter((badge) => badge.earned).length;
  const records = showAll ? data.records : data.records.slice(0, 6);

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section aria-labelledby="badges-title" className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="badges-title" className="text-lg font-bold text-white">Achievements</h2>
          <p className="text-xs text-zinc-400">{earned} earned</p>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {list.map((badge) => {
            const Icon = badge.earned ? ICONS[badge.icon] : Lock;
            return (
              <li
                key={badge.id}
                className={`rounded-xl border p-3 ${
                  badge.earned ? "border-lime-300/30 bg-lime-300/[0.07]" : "border-white/[0.07] bg-[#0c0f0d]"
                }`}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    badge.earned ? "bg-lime-300 text-zinc-950" : "bg-white/5 text-zinc-500"
                  }`}
                >
                  <Icon size={17} aria-hidden="true" />
                </span>
                <p className={`mt-2 text-sm font-bold leading-5 ${badge.earned ? "text-white" : "text-zinc-300"}`}>
                  {badge.title}
                  <span className="sr-only">{badge.earned ? ", earned" : ", not earned yet"}</span>
                </p>
                <p className="mt-0.5 text-xs leading-4 text-zinc-400">{badge.description}</p>
                {!badge.earned && (
                  <div className="mt-2">
                    <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800" aria-hidden="true">
                      <div className="h-full rounded-full bg-lime-300/70" style={{ width: `${(badge.progress / badge.goal) * 100}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-zinc-400">
                      {badge.progress} of {badge.goal}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="records-title" className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="records-title" className="flex items-center gap-2 text-lg font-bold text-white">
            <Trophy size={18} aria-hidden="true" className="text-lime-300" /> Personal records
          </h2>
          <p className="text-xs text-zinc-400">{data.records.length} exercises</p>
        </div>
        {data.records.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-zinc-400">
            Finish a workout and your best sets will appear here.
          </p>
        ) : (
          <>
            <ul className="mt-4 divide-y divide-white/[0.06]">
              {records.map((record) => (
                <li key={record.exercise} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{record.exercise}</p>
                    <p className="text-xs text-zinc-400">
                      {shortDate(record.date)}
                      {record.oneRepMax && ` · about ${format(Math.round(record.oneRepMax))} for one rep`}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-bold text-lime-300">{describeRecord(record, format)}</p>
                </li>
              ))}
            </ul>
            {data.records.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAll(!showAll)}
                className="mt-2 min-h-11 text-sm font-semibold text-lime-300"
              >
                {showAll ? "Show fewer" : `Show all ${data.records.length}`}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
