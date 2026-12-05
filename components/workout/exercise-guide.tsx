"use client";

import { X } from "lucide-react";

import { AREAS, focusOf } from "@/lib/workout/muscles";
import {
  ExerciseDemo,
  ExerciseFigure,
  FOCUS_COLORS,
  FocusMap,
} from "@/components/workout/exercise-figure";
import { Dialog } from "@/components/ui/dialog";
import { FormCheck } from "@/components/workout/form-check";
import { hasMotion } from "@/lib/workout/body";
import type { ExerciseInfo } from "@/lib/workout/exercise-builder";
import { guideFor } from "@/lib/workout/guide";

/** The areas an exercise works, as a list and, if wanted, on a body. */
export function FocusAreas({
  exercise,
  map = false,
}: {
  exercise: ExerciseInfo;
  map?: boolean;
}) {
  const focus = focusOf(exercise);
  const stretch = exercise.category === "mobility";

  const list = (
    <dl className="min-w-0 flex-1 space-y-3 text-xs">
      {(["main", "helping"] as const).map((level) =>
        focus[level].length === 0 ? null : (
          <div key={level}>
            <dt className="flex items-center gap-2 font-semibold text-zinc-300">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: FOCUS_COLORS[level] }}
              />
              {level === "helping" ? "Also works" : stretch ? "Area" : "Main focus"}
            </dt>
            <dd className="mt-1 leading-5 text-zinc-400">
              {focus[level].map((area) => AREAS[area]).join(", ")}
            </dd>
          </div>
        ),
      )}
    </dl>
  );

  if (!map) return list;

  return (
    <div className="flex items-center gap-4">
      <FocusMap focus={focus} className="w-1/2 max-w-[190px] shrink-0" />
      {list}
    </div>
  );
}

/** Everything a beginner needs to do an exercise. */
export function ExerciseGuide({ exercise }: { exercise: ExerciseInfo }) {
  const guide = guideFor(exercise);
  const still = !hasMotion(exercise.figure);
  const heading = "text-sm font-bold text-white";

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[#0c0f0d] p-2">
        <ExerciseDemo
          key={exercise.id}
          exercise={exercise}
          label={`Demonstration of ${exercise.name}`}
          className="mx-auto w-full max-w-[340px]"
        />
      </div>

      {!still && (
        <div className="grid grid-cols-2 gap-3">
          {(["start", "finish"] as const).map((at, index) => (
            <figure key={at} className="rounded-2xl bg-[#0c0f0d] p-2">
              <ExerciseFigure
                exercise={exercise}
                at={at}
                label={`${exercise.name}, ${at} position`}
                className="w-full"
              />
              <figcaption className="pb-1 text-center text-xs font-semibold text-zinc-300">
                {index + 1}. {at === "start" ? "Start" : "Finish"}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <section>
        <h3 className={heading}>Focus areas</h3>
        <div className="mt-3 rounded-2xl bg-[#0c0f0d] p-4">
          <FocusAreas exercise={exercise} map />
        </div>
      </section>

      <section>
        <h3 className={heading}>How to do it</h3>
        <ol className="mt-3 space-y-3">
          {guide.steps.map((step, index) => (
            <li key={step} className="flex gap-3 text-sm leading-6 text-zinc-300">
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lime-300 text-xs font-bold text-zinc-950"
              >
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </section>

      <dl className="space-y-3 rounded-2xl border border-white/[0.07] p-4 text-sm leading-6">
        {[
          ["Remember", exercise.cue],
          ["Breathing", guide.breathing],
          ["Common mistake", guide.mistake],
          ["Make it easier", guide.easier],
          ["You need", exercise.gear === "Bodyweight" ? "Nothing but some space" : exercise.gear],
          [
            "Suggested",
            `${exercise.sets} ${exercise.sets === 1 ? "set" : "sets"} of ${exercise.reps} ${exercise.timed ? "seconds" : "repetitions"}, then ${exercise.rest} seconds rest`,
          ],
        ].map(([term, text]) => (
          <div key={term}>
            <dt className="text-xs font-bold text-lime-300">{term}</dt>
            <dd className="text-zinc-300">{text}</dd>
          </div>
        ))}
      </dl>

      {exercise.category !== "mobility" && <FormCheck key={exercise.id} exercise={exercise} />}

      <p className="text-xs leading-5 text-zinc-400">
        Stop if something hurts. Ask a doctor first if you are injured, pregnant
        or ill.
      </p>
    </div>
  );
}

export function ExerciseGuideDialog({
  exercise,
  onClose,
  action,
}: {
  exercise: ExerciseInfo;
  onClose: () => void;
  /** A button next to "Close". */
  action?: React.ReactNode;
}) {
  return (
    <Dialog
      labelledBy="exercise-guide"
      onClose={onClose}
      startAtTop
      className="max-w-lg"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="exercise-guide" className="text-lg font-bold text-white">
            {exercise.name}
          </h2>
          <p className="mt-1 text-xs font-semibold text-lime-300">
            {exercise.muscle} · {exercise.gear}
          </p>
        </div>
        <button
          type="button"
          aria-label="Close instructions"
          onClick={onClose}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:text-white"
        >
          <X size={18} />
        </button>
      </div>

      <ExerciseGuide exercise={exercise} />

      <div className="sticky bottom-0 -mx-5 -mb-5 mt-5 flex gap-2 border-t border-white/10 bg-[#171b18] p-4 sm:-mx-6 sm:-mb-6">
        <button
          type="button"
          onClick={onClose}
          className="min-h-12 flex-1 rounded-xl border border-white/10 text-sm text-zinc-300 hover:bg-white/5"
        >
          Close
        </button>
        {action}
      </div>
    </Dialog>
  );
}
