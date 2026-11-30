"use client";

import { useState } from "react";
import { Calculator } from "lucide-react";

import { suggestTargets } from "@/lib/stats";
import type { GoalType, UserProfile } from "@/types/fitness";

type Sex = UserProfile["sexForCalorieEstimate"];

export type Targets = NonNullable<ReturnType<typeof suggestTargets>>;

/** Suggests daily targets from the details in the form. Saves nothing itself. */
export function TargetCalculator({
  sex,
  onSexChange,
  onApply,
  ...details
}: {
  age: number;
  heightCm: number;
  weightKg: number;
  activity: string;
  goal: GoalType;
  sex: Sex;
  onSexChange: (sex: Sex) => void;
  onApply: (targets: Targets) => void;
}) {
  const [applied, setApplied] = useState(false);
  const known = sex !== "prefer_not_to_say";
  const targets = known ? suggestTargets({ ...details, sex }) : null;

  return (
    <section className="rounded-2xl border border-lime-300/20 bg-[#111512] p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-bold text-white">
        <Calculator size={18} className="text-lime-300" /> Suggest my targets
      </h2>
      <p className="mt-1 text-xs leading-5 text-zinc-400">
        Uses your age, height, weight, activity and goal from this page. The
        formula also needs the sex below, which is saved with your profile.
      </p>

      <select
        aria-label="Sex used by the formula"
        value={sex}
        onChange={(event) => {
          onSexChange(event.target.value as Sex);
          setApplied(false);
        }}
        className="mt-4 min-h-11 w-full rounded-xl border border-white/10 bg-[#0b0e0c] px-3 text-sm text-white"
      >
        <option value="prefer_not_to_say">Prefer not to say</option>
        <option value="female">Female</option>
        <option value="male">Male</option>
      </select>

      {known && !targets && (
        <p className="mt-3 text-xs text-amber-200">
          Suggestions are for adults from 18 with a height and weight in the
          usual range. Please ask a health professional instead.
        </p>
      )}

      {targets && (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["Calories", `${targets.calories} kcal`],
              ["Protein", `${targets.protein} g`],
              ["Carbs", `${targets.carbs} g`],
              ["Fat", `${targets.fat} g`],
              ["Water", `${targets.water} ml`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-[#0b0e0c] p-3">
                <dt className="text-[10px] text-zinc-400">{label}</dt>
                <dd className="mt-1 text-sm font-bold text-white">{value}</dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            onClick={() => {
              onApply(targets);
              setApplied(true);
            }}
            className="mt-4 min-h-11 rounded-xl bg-lime-300 px-5 text-sm font-bold text-zinc-950 hover:bg-lime-200"
          >
            Use these targets
          </button>
          <p role="status" className="mt-2 text-xs text-zinc-300">
            {applied && "Filled in. Save your profile to keep them."}
          </p>
        </>
      )}

      <p className="mt-3 text-[11px] leading-4 text-zinc-400">
        An estimate, not medical advice. Don&apos;t use it if you are pregnant,
        have a medical condition or a history of disordered eating.
      </p>
    </section>
  );
}
