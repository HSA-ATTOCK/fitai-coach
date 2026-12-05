"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, BellRing, Check, LoaderCircle } from "lucide-react";

import { useUserId } from "@/lib/hooks/use-user-id";
import { currentSubscription, pushSupport, subscribeHere, unsubscribeHere, type PushSupport } from "@/lib/push";
import { createClient } from "@/lib/supabase/client";

interface Settings {
  workout: boolean;
  workout_time: string;
  workout_days: number[];
  water: boolean;
  meals: boolean;
  weigh_in: boolean;
  weigh_in_day: number;
  checkin: boolean;
}

const DEFAULTS: Settings = {
  workout: true,
  workout_time: "18:00",
  workout_days: [1, 3, 5],
  water: true,
  meals: true,
  weigh_in: true,
  weigh_in_day: 1,
  checkin: true,
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function timeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** Phone notifications for workouts, water, meals, weigh-ins and the weekly check-in. */
export function Reminders() {
  const userId = useUserId();
  const [supabase] = useState(() => createClient());
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [on, setOn] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [busy, setBusy] = useState<"on" | "off" | "test" | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const saveTimer = useRef(0);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      const kind = pushSupport();
      const [subscription, row] = await Promise.all([
        kind === "ready" ? currentSubscription().catch(() => null) : null,
        supabase.from("reminder_settings").select("*").eq("user_id", userId).maybeSingle(),
      ]);
      if (!active) return;
      setSupport(kind);
      if (row.data) {
        setSettings({
          workout: row.data.workout,
          workout_time: String(row.data.workout_time).slice(0, 5),
          workout_days: row.data.workout_days,
          water: row.data.water,
          meals: row.data.meals,
          weigh_in: row.data.weigh_in,
          weigh_in_day: row.data.weigh_in_day,
          checkin: row.data.checkin,
        });
      }
      setOn(Boolean(subscription) && row.data?.enabled !== false && Notification.permission === "granted");
    })();
    return () => {
      active = false;
    };
  }, [supabase, userId]);

  async function save(next: Settings, enabled = true) {
    if (!userId) return false;
    const { error: saveError } = await supabase
      .from("reminder_settings")
      .upsert({ user_id: userId, enabled, time_zone: timeZone(), ...next, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (saveError) {
      setError(navigator.onLine ? "Your reminders could not be saved. Please try again." : "You're offline. Reminders are saved when you're connected.");
      return false;
    }
    return true;
  }

  function change(patch: Partial<Settings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    setNote("");
    setError("");
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      if (await save(next)) setNote("Saved.");
    }, 500);
  }

  async function turnOn() {
    setBusy("on");
    setError("");
    setNote("");
    try {
      await subscribeHere(supabase);
      if (await save(settings)) {
        setOn(true);
        setNote("Reminders are on for this phone.");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function turnOff() {
    setBusy("off");
    setError("");
    await unsubscribeHere(supabase);
    setOn(false);
    setNote("Reminders are off on this phone.");
    setBusy(null);
  }

  async function test() {
    setBusy("test");
    setError("");
    setNote("");
    try {
      const response = await fetch("/api/reminders/test", { method: "POST" });
      const result = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(result?.error ?? "The test could not be sent.");
      setNote("Sent. It should appear in a few seconds.");
    } catch (err) {
      setError(err instanceof TypeError ? "The test needs the internet." : (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const toggle = (key: "workout" | "water" | "meals" | "weigh_in" | "checkin", label: string, hint: string) => (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" checked={settings[key]} onChange={(event) => change({ [key]: event.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-lime-300" />
      <span>
        <span className="block text-sm font-semibold text-white">{label}</span>
        <span className="block text-xs leading-5 text-zinc-400">{hint}</span>
      </span>
    </label>
  );

  return (
    <section aria-labelledby="reminders-title" className="rounded-2xl border border-white/5 bg-[#111512] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
          <Bell size={19} aria-hidden="true" />
        </span>
        <div>
          <h2 id="reminders-title" className="font-semibold text-white">Reminders</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-400">
            Gentle notifications on your phone, only when something is still to do.
          </p>
        </div>
      </div>

      {support === null || on === null ? (
        <div className="mt-4 h-12 animate-pulse rounded-xl bg-white/[0.04]" />
      ) : support === "not-set-up" ? (
        <p className="mt-4 text-sm text-zinc-400">Reminders are not available on this site yet.</p>
      ) : support === "install-first" ? (
        <p className="mt-4 rounded-xl border border-lime-300/20 bg-lime-300/[0.05] p-3 text-sm leading-6 text-zinc-300">
          On iPhone and iPad, reminders work in the installed app. Tap{" "}
          <strong className="text-white">Share</strong>, then{" "}
          <strong className="text-white">Add to Home Screen</strong>, open FitAI
          from your Home Screen and turn them on here.
        </p>
      ) : support === "unsupported" ? (
        <p className="mt-4 text-sm text-zinc-400">This browser cannot show notifications. Try Chrome, Edge, Firefox or Safari.</p>
      ) : !on ? (
        <button type="button" onClick={turnOn} disabled={busy !== null || !userId} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-50">
          {busy === "on" ? <LoaderCircle size={17} className="animate-spin" /> : <BellRing size={17} aria-hidden="true" />}
          {busy === "on" ? "Turning on…" : "Turn on reminders"}
        </button>
      ) : (
        <div className="mt-4">
          <div className="divide-y divide-white/[0.06]">
            <div>
              {toggle("workout", "Workouts", "On your training days, if you have not trained yet.")}
              {settings.workout && (
                <div className="mb-3 ml-8 space-y-3">
                  <fieldset>
                    <legend className="text-xs font-semibold text-zinc-300">Training days</legend>
                    <div className="mt-1.5 grid grid-cols-7 gap-1">
                      {DAYS.map((day, index) => {
                        const value = index + 1;
                        const picked = settings.workout_days.includes(value);
                        return (
                          <button
                            key={day}
                            type="button"
                            aria-pressed={picked}
                            onClick={() => change({ workout_days: picked ? settings.workout_days.filter((d) => d !== value) : [...settings.workout_days, value].sort() })}
                            className={`h-11 rounded-lg text-xs font-bold ${picked ? "bg-lime-300 text-zinc-950" : "border border-white/10 text-zinc-300"}`}
                          >
                            {day}
                            <span className="sr-only">{DAY_NAMES[index].slice(3)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                  <label className="block text-xs font-semibold text-zinc-300">
                    Time
                    <input type="time" value={settings.workout_time} onChange={(event) => event.target.value && change({ workout_time: event.target.value })} className="mt-1 block min-h-11 w-36 rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base text-white [color-scheme:dark]" />
                  </label>
                </div>
              )}
            </div>
            {toggle("water", "Water", "At 11:00, 15:00 and 19:00, when you are behind on water.")}
            {toggle("meals", "Meals", "At 14:00 and 21:00, when meals are missing from your log.")}
            <div>
              {toggle("weigh_in", "Weekly weigh-in", "At 08:00, when you have not weighed in for a week.")}
              {settings.weigh_in && (
                <label className="mb-3 ml-8 block text-xs font-semibold text-zinc-300">
                  Day
                  <select value={settings.weigh_in_day} onChange={(event) => change({ weigh_in_day: Number(event.target.value) })} className="mt-1 block min-h-11 w-40 rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base text-white">
                    {DAY_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                  </select>
                </label>
              )}
            </div>
            {toggle("checkin", "Weekly check-in", "Sunday at 18:00, when this week's check-in is not done.")}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={test} disabled={busy !== null} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 text-sm font-semibold text-zinc-200 hover:border-lime-300/40 disabled:opacity-50">
              {busy === "test" ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} aria-hidden="true" />} Send a test
            </button>
            <button type="button" onClick={turnOff} disabled={busy !== null} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 text-sm font-semibold text-zinc-300 hover:border-red-300/40 disabled:opacity-50">
              <BellOff size={16} aria-hidden="true" /> Turn off here
            </button>
          </div>
          <p className="mt-3 text-xs text-zinc-400">Times follow this phone&apos;s time zone ({timeZone()}).</p>
        </div>
      )}

      <p role="status" className="mt-2 min-h-5 text-xs text-lime-300">{note}</p>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </section>
  );
}
