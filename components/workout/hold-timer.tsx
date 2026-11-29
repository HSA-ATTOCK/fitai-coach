"use client";

import { useEffect, useRef, useState } from "react";
import { Square, Timer } from "lucide-react";

import { playAlert, prepareSound } from "@/components/workout/rest-timer";

/** Counts down a timed set, such as a plank, and completes it at zero. */
export function HoldTimer({
  seconds,
  onDone,
}: {
  seconds: number;
  onDone: () => void;
}) {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (endsAt === null) return;

    const timer = window.setInterval(() => {
      const remaining = endsAt - Date.now();
      setLeft(Math.max(0, Math.ceil(remaining / 1000)));

      if (remaining <= 0) {
        window.clearInterval(timer);
        setEndsAt(null);
        playAlert();
        done.current();
      }
    }, 200);

    return () => window.clearInterval(timer);
  }, [endsAt]);

  const running = endsAt !== null;

  return (
    <button
      type="button"
      onClick={() => {
        prepareSound();
        setLeft(seconds);
        setEndsAt(running ? null : Date.now() + seconds * 1000);
      }}
      className="mt-5 flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl border border-lime-300/50 text-base font-bold tabular-nums text-lime-300 hover:bg-lime-300/5"
    >
      {running ? <Square size={18} /> : <Timer size={20} />}
      {running ? `${left} s · Stop` : `Start ${seconds} s timer`}
    </button>
  );
}
