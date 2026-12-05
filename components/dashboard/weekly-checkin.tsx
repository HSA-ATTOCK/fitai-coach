"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CalendarCheck, Check, LoaderCircle, Sparkles } from "lucide-react";

import { Card } from "@/components/ui/primitives";
import { weekStart, type CheckinReport } from "@/lib/checkin";
import { notifyDataUpdated } from "@/lib/data-events";
import { useUnits } from "@/lib/hooks/use-units";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";

interface Saved {
  id: string | null;
  report: CheckinReport;
  applied: boolean;
}

/** Once a week the AI looks back and suggests what to change. */
export function WeeklyCheckin() {
  const userId = useUserId();
  const { format } = useUnits();
  const [week] = useState(() => weekStart());
  const [saved, setSaved] = useState<Saved | null | undefined>(undefined);
  const [busy, setBusy] = useState<"make" | "apply" | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    createClient()
      .from("weekly_checkins")
      .select("id, report, applied")
      .eq("user_id", userId)
      .eq("week_start", week)
      .maybeSingle()
      .then(({ data }) => {
        if (active) setSaved(data ? { id: data.id, report: data.report as CheckinReport, applied: data.applied } : null);
      });
    return () => {
      active = false;
    };
  }, [userId, week]);

  async function make() {
    setBusy("make");
    setError("");
    try {
      const response = await fetch("/api/weekly-checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ weekStart: week, offsetMinutes: new Date().getTimezoneOffset() }),
      });
      const result = (await response.json().catch(() => null)) as { id: string | null; report?: CheckinReport; error?: string } | null;
      if (!response.ok || !result?.report) throw new Error(result?.error ?? "The check-in could not be made.");
      setSaved({ id: result.id, report: result.report, applied: false });
    } catch (err) {
      setError(err instanceof TypeError ? "The check-in needs the internet. Please try again when you're connected." : (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function apply() {
    if (!saved?.report.targets || !userId) return;
    setBusy("apply");
    setError("");
    const supabase = createClient();
    const { calories, protein, waterMl } = saved.report.targets;
    const { error: profileError } = await supabase
      .from("profiles")
      .update({ daily_calories: calories, daily_protein: protein, daily_water_ml: waterMl })
      .eq("id", userId);
    if (profileError) {
      setError("Your targets could not be changed. Please try again.");
      setBusy(null);
      return;
    }
    if (saved.id) await supabase.from("weekly_checkins").update({ applied: true }).eq("id", saved.id).eq("user_id", userId);
    setSaved({ ...saved, applied: true });
    setBusy(null);
    notifyDataUpdated();
  }

  if (saved === undefined) return null;

  const report = saved?.report;
  const stats = report?.stats;
  const change = stats && stats.weightStart !== null && stats.weightEnd !== null ? Math.round((stats.weightEnd - stats.weightStart) * 10) / 10 : null;

  return (
    <Card className="p-5" aria-label="Weekly check-in">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
          <CalendarCheck size={19} aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-semibold text-white">Weekly check-in</h2>
          <p className="text-xs text-zinc-400">{report ? "Your last 7 days" : "Look back at your week with the AI"}</p>
        </div>
      </div>

      {!report ? (
        <>
          <p className="mt-3 text-sm leading-6 text-zinc-300">
            FitAI looks at your meals, water, weight and workouts of the last 7
            days, and suggests what to keep and what to change. Sunday is a good
            day for it.
          </p>
          <button type="button" onClick={make} disabled={busy !== null || !userId} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-50">
            {busy === "make" ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} aria-hidden="true" />}
            {busy === "make" ? "Looking at your week…" : "Start my check-in"}
          </button>
        </>
      ) : (
        <div className="mt-4 space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-2 text-xs">
            {[
              ["Days logged", `${stats!.loggedDays} of ${stats!.days}`],
              ["Calories a day", stats!.avgCalories === null ? "—" : `${stats!.avgCalories} / ${stats!.targets.calories}`],
              ["Workouts", String(stats!.workouts)],
              ["Weight", change === null ? "—" : `${change > 0 ? "+" : change < 0 ? "−" : "±"}${format(Math.abs(change))}`],
            ].map(([term, value]) => (
              <div key={term} className="rounded-xl bg-[#0c0f0d] p-2.5">
                <dt className="text-zinc-400">{term}</dt>
                <dd className="mt-0.5 text-sm font-bold text-white">{value}</dd>
              </div>
            ))}
          </dl>

          <p className="leading-6 text-zinc-300">{report.summary}</p>

          {report.wins.length > 0 && (
            <ul className="space-y-1.5">
              {report.wins.map((win) => (
                <li key={win} className="flex gap-2 text-zinc-300">
                  <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-lime-300" />
                  {win}
                </li>
              ))}
            </ul>
          )}

          {report.focus.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-400">Next week</p>
              <ul className="mt-1.5 space-y-1.5">
                {report.focus.map((item) => (
                  <li key={item} className="flex gap-2 text-zinc-300">
                    <ArrowRight size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-lime-300" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.targets && (
            <div className="rounded-xl border border-lime-300/25 bg-lime-300/[0.06] p-3">
              <p className="font-semibold text-white">Suggested new daily targets</p>
              <p className="mt-1 text-xs leading-5 text-zinc-300">{report.reason}</p>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                {[
                  ["Calories", stats!.targets.calories, report.targets.calories, "kcal"],
                  ["Protein", stats!.targets.protein, report.targets.protein, "g"],
                  ["Water", stats!.targets.waterMl, report.targets.waterMl, "ml"],
                ].map(([term, from, to, unit]) => (
                  <div key={term as string}>
                    <dt className="text-zinc-400">{term}</dt>
                    <dd className="font-bold text-white">
                      {to} {unit}
                      {from !== to && <span className="block font-normal text-zinc-400">was {from}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
              {saved.applied ? (
                <p role="status" className="mt-3 flex items-center gap-2 text-sm font-semibold text-lime-300">
                  <Check size={16} aria-hidden="true" /> Your new targets are set.
                </p>
              ) : (
                <button type="button" onClick={apply} disabled={busy !== null} className="mt-3 min-h-11 w-full rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-50">
                  {busy === "apply" ? "Saving…" : "Use these targets"}
                </button>
              )}
            </div>
          )}

          {report.byRules && <p className="text-xs text-zinc-400">The AI was not reachable, so this is a short check-in by FitAI&apos;s own rules.</p>}
        </div>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
    </Card>
  );
}
