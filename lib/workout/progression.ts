/** One completed set. */
export interface DoneSet {
  reps: number;
  weight_kg: number;
}

export type ProgressWhy =
  /** Every set reached its target last time. */
  | "hit"
  /** Short of the target two times in a row at the same weight. */
  | "missed-twice"
  /** Far short of the target last time. */
  | "far-short"
  /** Close: the same again. */
  | "again";

export interface Progression {
  weight: number;
  reps: number;
  change: "up" | "down" | "same";
  why: ProgressWhy;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * The numbers for today, from the last two times of an exercise.
 *
 * - All target reps done: more weight (twice the step for legs), or more reps
 *   or seconds for bodyweight and timed exercises.
 * - Far short, or short two times in a row at the same weight: about 10 %
 *   lighter, or fewer reps, to build back with good form.
 * - Otherwise the same weight, aiming for every target rep.
 *
 * `history` is newest first. Returns null without a previous session.
 */
export function progress(input: {
  target: { reps: number; sets: number };
  history: DoneSet[][];
  timed: boolean;
  lower: boolean;
  /** The weight step in kg: 2.5 kg, or 5 lb for pounds. */
  incrementKg: number;
}): Progression | null {
  const [last, before] = input.history;
  if (!last?.length || input.target.reps <= 0) return null;

  const target = input.target.reps;
  const done = last.slice(0, Math.max(1, input.target.sets));
  const best = Math.max(...last.map((set) => set.weight_kg));
  const reps = done.map((set) => set.reps);
  const hitAll = last.length >= input.target.sets && done.every((set) => set.reps >= target && set.weight_kg === best);
  const short = (session: DoneSet[]) => session.some((set) => set.reps < target);
  const farShort = average(reps) < target * 0.7;
  const missedTwice =
    Boolean(before?.length) &&
    short(last) &&
    short(before) &&
    Math.max(...before.map((set) => set.weight_kg)) === best;

  // With weights: change the weight, keep the target reps.
  if (best > 0 && !input.timed) {
    const step = input.incrementKg * (input.lower ? 2 : 1);
    if (hitAll) return { weight: round2(best + step), reps: target, change: "up", why: "hit" };
    if (farShort || missedTwice) {
      const lighter = Math.floor((best * 0.9) / input.incrementKg) * input.incrementKg;
      const weight = round2(Math.max(input.incrementKg, Math.min(lighter, best - input.incrementKg)));
      return { weight, reps: target, change: "down", why: farShort ? "far-short" : "missed-twice" };
    }
    return { weight: best, reps: target, change: "same", why: "again" };
  }

  // Bodyweight and timed: change the reps or seconds.
  const least = Math.min(...reps);
  if (input.timed) {
    if (hitAll) {
      const step = least >= 60 ? 10 : 5;
      return { weight: 0, reps: Math.min(300, Math.max(target, least) + step), change: "up", why: "hit" };
    }
    if (farShort) return { weight: 0, reps: Math.max(10, Math.round(average(reps) / 5) * 5), change: "down", why: "far-short" };
    return { weight: 0, reps: target, change: "same", why: "again" };
  }

  if (hitAll) return { weight: 0, reps: Math.min(50, Math.max(target, least) + (target >= 12 ? 2 : 1)), change: "up", why: "hit" };
  if (farShort) return { weight: 0, reps: Math.max(3, Math.round(average(reps))), change: "down", why: "far-short" };
  return { weight: 0, reps: target, change: "same", why: "again" };
}
