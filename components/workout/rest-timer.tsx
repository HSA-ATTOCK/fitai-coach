"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";

import { updateDraft, type WorkoutDraft } from "@/lib/workout/store";

let audio: AudioContext | null = null;

/** Browsers only allow sound after a tap, so call this from one. */
export function prepareSound() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
}

export function playAlert() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;

  for (const delay of [0, 0.25, 0.5]) {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 880;
    gain.gain.value = 0.15;
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(audio.currentTime + delay);
    oscillator.stop(audio.currentTime + delay + 0.12);
  }
}

type Rest = NonNullable<WorkoutDraft["rest"]>;

export function RestTimer({
  userId,
  rest,
  next,
}: {
  userId: string;
  rest: Rest;
  /** What to do after the rest. */
  next: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  const finished = useRef(0);

  useEffect(() => {
    if (rest.paused !== null) return;

    const tick = () => {
      const time = Date.now();
      setNow(time);

      // The timestamp keeps the timer right if the tab slept meanwhile.
      if (time >= rest.endsAt && finished.current !== rest.endsAt) {
        finished.current = rest.endsAt;
        if (time - rest.endsAt < 5000) playAlert();
        updateDraft(userId, (draft) => ({ ...draft, rest: null }));
      }
    };

    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 250);

    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [userId, rest.endsAt, rest.paused]);

  const left =
    rest.paused ?? (now === null ? rest.total * 1000 : rest.endsAt - now);
  const seconds = Math.max(0, Math.ceil(left / 1000));
  const percent = Math.min(100, Math.max(0, (left / (rest.total * 1000)) * 100));

  function setRest(change: (rest: Rest) => Rest | null) {
    updateDraft(userId, (draft) => ({
      ...draft,
      rest: draft.rest && change(draft.rest),
    }));
  }

  const addTime = (amount: number) =>
    setRest((current) =>
      current.paused === null
        ? { ...current, endsAt: current.endsAt + amount }
        : { ...current, paused: Math.max(1000, current.paused + amount) },
    );

  const button =
    "flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-xs font-bold text-zinc-200 hover:bg-white/5";

  return (
    <section
      aria-label="Rest timer"
      className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 overflow-hidden rounded-2xl border border-lime-300/40 bg-[#131a12] shadow-2xl shadow-black/60"
    >
      <div className="h-1.5 bg-zinc-800">
        <div
          className="h-full bg-lime-300 transition-[width] duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <p
            role="timer"
            className="text-4xl font-bold tabular-nums text-lime-300"
          >
            {String(Math.floor(seconds / 60)).padStart(2, "0")}:
            {String(seconds % 60).padStart(2, "0")}
          </p>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
              {rest.paused === null ? "Rest" : "Rest paused"}
            </p>
            <p className="mt-1 text-sm text-white">Next: {next}</p>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-2">
          <button type="button" onClick={() => addTime(-15000)} className={button}>
            -15s
          </button>
          <button type="button" onClick={() => addTime(15000)} className={button}>
            +15s
          </button>
          <button
            type="button"
            aria-label={rest.paused === null ? "Pause rest" : "Resume rest"}
            onClick={() =>
              setRest((current) =>
                current.paused === null
                  ? {
                      ...current,
                      paused: Math.max(1000, current.endsAt - Date.now()),
                    }
                  : {
                      ...current,
                      endsAt: Date.now() + current.paused,
                      paused: null,
                    },
              )
            }
            className={button}
          >
            {rest.paused === null ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button
            type="button"
            aria-label="Reset rest"
            onClick={() =>
              setRest((current) => ({
                ...current,
                endsAt: Date.now() + current.total * 1000,
                paused: null,
              }))
            }
            className={button}
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            aria-label="Skip rest"
            onClick={() => setRest(() => null)}
            className="flex min-h-11 items-center justify-center rounded-xl bg-lime-300 px-3 text-zinc-950 hover:bg-lime-200"
          >
            <SkipForward size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
