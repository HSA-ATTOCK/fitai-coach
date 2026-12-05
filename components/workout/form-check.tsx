"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Film, LoaderCircle, RotateCcw, Video, Wrench } from "lucide-react";

import { nearestFrame, type FormAnswer, type FormRating } from "@/lib/form-check";
import type { ExerciseInfo } from "@/lib/workout/exercise-builder";
import { guideFor } from "@/lib/workout/guide";
import { videoFrames, type Frame } from "@/lib/video-frames";

type Stage =
  | { name: "idle" }
  | { name: "reading"; done: number; total: number }
  | { name: "checking" }
  | { name: "done"; answer: FormAnswer }
  | { name: "error"; message: string };

const RATING: Record<FormRating, { label: string; className: string }> = {
  good: { label: "Good form", className: "bg-lime-300 text-zinc-950" },
  okay: { label: "Mostly good", className: "bg-sky-300 text-zinc-950" },
  "needs-work": { label: "Needs work", className: "bg-amber-300 text-zinc-950" },
  unclear: { label: "Hard to tell", className: "bg-zinc-700 text-zinc-100" },
};

const time = (seconds: number) => `0:${String(Math.round(seconds)).padStart(2, "0")}`;

/**
 * Checks form from a short clip. The video stays on the phone: a few small
 * pictures are sent to the AI, and nothing is kept.
 */
export function FormCheck({ exercise }: { exercise: ExerciseInfo }) {
  const [stage, setStage] = useState<Stage>({ name: "idle" });
  const [frames, setFrames] = useState<Frame[]>([]);
  const record = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function check(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setStage({ name: "error", message: "Please choose a video." });
      return;
    }
    setFrames([]);
    setStage({ name: "reading", done: 0, total: 1 });

    let taken: Frame[];
    try {
      ({ frames: taken } = await videoFrames(file, (done, total) => setStage({ name: "reading", done, total })));
    } catch {
      setStage({ name: "error", message: "This video could not be opened here. Try recording it again, or choose an MP4 video." });
      return;
    }
    if (taken.length < 3) {
      setStage({ name: "error", message: "That clip is too short. Film at least 2 repetitions, about 5 to 20 seconds." });
      return;
    }
    setFrames(taken);
    setStage({ name: "checking" });

    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch("/api/form-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          exercise: { name: exercise.name, cue: exercise.cue, steps: guideFor(exercise).steps },
          frames: taken.map(({ t, jpeg }) => ({ t, jpeg })),
        }),
      });
      const result = (await response.json().catch(() => null)) as (FormAnswer & { error?: string }) | null;
      if (!response.ok || !result || result.error) throw new Error(result?.error ?? "Your clip could not be checked. Please try again.");
      setStage({ name: "done", answer: result });
    } catch (error) {
      if (controller.signal.aborted) return;
      setStage({
        name: "error",
        message: error instanceof TypeError ? "Checking form needs the internet. Please try again when you are online." : (error as Error).message,
      });
    }
  }

  function reset() {
    request.current?.abort();
    setFrames([]);
    setStage({ name: "idle" });
  }

  const pick = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    void check(file);
  };

  const busy = stage.name === "reading" || stage.name === "checking";

  return (
    <section aria-labelledby="form-check-title" className="rounded-2xl border border-white/[0.07] p-4">
      <h3 id="form-check-title" className="flex items-center gap-2 text-sm font-bold text-white">
        <Video size={16} className="text-lime-300" aria-hidden="true" /> Check my form
      </h3>

      <input ref={record} type="file" accept="video/*" capture="environment" hidden onChange={pick} aria-label="Record a clip" />
      <input ref={choose} type="file" accept="video/*" hidden onChange={pick} aria-label="Choose a video" />

      {stage.name === "idle" && (
        <>
          <p className="mt-2 text-xs leading-5 text-zinc-400">
            Film 2 to 5 repetitions from the side, with your whole body in view, for up to 20 seconds. The AI
            looks at still pictures from it and gives you tips. The video stays on your phone and nothing is kept.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => record.current?.click()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-lime-300 px-3 text-sm font-bold text-zinc-950 hover:bg-lime-200">
              <Video size={16} aria-hidden="true" /> Record a clip
            </button>
            <button type="button" onClick={() => choose.current?.click()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-sm text-zinc-200 hover:bg-white/5">
              <Film size={16} aria-hidden="true" /> Choose a video
            </button>
          </div>
        </>
      )}

      {busy && (
        <div role="status" className="mt-3 flex items-center gap-3 text-sm text-zinc-300">
          <LoaderCircle size={18} className="shrink-0 animate-spin text-lime-300" aria-hidden="true" />
          {stage.name === "reading" ? `Taking pictures from your clip… ${stage.done} of ${stage.total}` : "The coach is watching your clip…"}
        </div>
      )}

      {stage.name === "checking" && frames.length > 0 && (
        <div className="mt-3 flex gap-1 overflow-hidden rounded-lg" aria-hidden="true">
          {frames.slice(0, 8).map((frame) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={frame.t} src={frame.url} alt="" className="h-14 min-w-0 flex-1 object-cover opacity-70" />
          ))}
        </div>
      )}

      {stage.name === "error" && (
        <div className="mt-3 space-y-3">
          <p role="alert" className="text-sm text-red-300">
            {stage.message}
          </p>
          <button type="button" onClick={reset} className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-zinc-200 hover:bg-white/5">
            <RotateCcw size={15} aria-hidden="true" /> Try again
          </button>
        </div>
      )}

      {stage.name === "done" && <FormResult answer={stage.answer} frames={frames} exercise={exercise.name} onAgain={reset} />}
    </section>
  );
}

function FormResult({ answer, frames, exercise, onAgain }: { answer: FormAnswer; frames: Frame[]; exercise: string; onAgain: () => void }) {
  const rating = RATING[answer.rating];
  const times = frames.map((frame) => frame.t);

  return (
    <div className="mt-3 space-y-4" aria-live="polite">
      {!answer.matches ? (
        <p className="text-sm leading-6 text-zinc-300">
          This doesn&apos;t look like {exercise}
          {answer.seen ? ` (it looks like ${answer.seen})` : ""}. Please film yourself doing {exercise} and try again.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${rating.className}`}>{rating.label}</span>
          </div>
          {answer.summary && <p className="text-sm leading-6 text-zinc-200">{answer.summary}</p>}

          {answer.safety && (
            <p role="alert" className="flex gap-2 rounded-xl border border-amber-400/30 bg-amber-400/[0.07] p-3 text-sm leading-6 text-amber-100">
              <AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span>
                <strong className="font-semibold">Be careful: </strong>
                {answer.safety}
              </span>
            </p>
          )}

          {answer.good.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-lime-300">What you do well</h4>
              <ul className="mt-2 space-y-2">
                {answer.good.map((item) => (
                  <li key={item} className="flex gap-2 text-sm leading-6 text-zinc-300">
                    <Check size={16} className="mt-1 shrink-0 text-lime-300" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {answer.fixes.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-amber-300">What to fix</h4>
              <ol className="mt-2 space-y-3">
                {answer.fixes.map((fix) => {
                  const frame = frames[nearestFrame(times, fix.at)];
                  return (
                    <li key={fix.issue} className="flex gap-3 rounded-xl bg-[#0c0f0d] p-3">
                      {frame ? (
                        <figure className="w-20 shrink-0">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={frame.url} alt={`Your clip at ${time(frame.t)}`} className="w-full rounded-lg object-cover" />
                          <figcaption className="mt-1 text-center text-[11px] text-zinc-400">{time(frame.t)}</figcaption>
                        </figure>
                      ) : (
                        <Wrench size={16} className="mt-1 shrink-0 text-amber-300" aria-hidden="true" />
                      )}
                      <div className="min-w-0 text-sm leading-6">
                        <p className="font-semibold text-zinc-100">{fix.issue}</p>
                        <p className="text-zinc-300">{fix.tip}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </>
      )}

      {answer.filming && (
        <p className="text-xs leading-5 text-zinc-400">
          <strong className="font-semibold text-zinc-300">Filming tip: </strong>
          {answer.filming}
        </p>
      )}

      <p className="text-xs leading-5 text-zinc-500">The AI only sees a few pictures and can be wrong. Stop if something hurts.</p>

      <button type="button" onClick={onAgain} className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-zinc-200 hover:bg-white/5">
        <RotateCcw size={15} aria-hidden="true" /> Check another clip
      </button>
    </div>
  );
}
