/** Building blocks shared by the exercise lists. */
import type { Equipment, Figure, Point, Pose } from "@/lib/workout/figure";

export const CATEGORIES = [
  { id: "chest", name: "Chest", description: "Presses, flyes and push-ups" },
  { id: "back", name: "Back", description: "Pulls, rows and deadlifts" },
  { id: "shoulders", name: "Shoulders", description: "Presses and raises" },
  { id: "arms", name: "Arms", description: "Biceps and triceps" },
  { id: "lower", name: "Lower Body", description: "Quads, hamstrings, glutes, calves" },
  { id: "core", name: "Core", description: "Abs and obliques" },
  { id: "full", name: "Full Body", description: "Compound, whole-body moves" },
  { id: "cardio", name: "Cardio", description: "Conditioning and warm-up" },
  { id: "mobility", name: "Mobility", description: "Stretching and balance" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

export interface ExerciseInfo {
  id: string;
  name: string;
  category: CategoryId;
  muscle: string;
  gear: string;
  cue: string;
  figure: Figure;
  sets: number;
  /** Repetitions, or seconds when `timed`. */
  reps: number;
  rest: number;
  timed: boolean;
}

type Options = Partial<Pick<ExerciseInfo, "sets" | "reps" | "rest" | "timed">>;

export function ex(
  category: CategoryId,
  name: string,
  muscle: string,
  gear: string,
  figure: Figure,
  cue: string,
  options: Options = {},
): ExerciseInfo {
  return {
    id: name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
    name,
    category,
    muscle,
    gear,
    cue,
    figure,
    sets: 3,
    reps: 10,
    rest: 90,
    timed: false,
    ...options,
  };
}

export const side = (
  start: Pose,
  finish: Partial<Pose>,
  equipment: Equipment = "none",
  props?: string,
  cable?: Point,
): Figure => ({
  view: "side",
  start,
  finish: { ...start, ...finish },
  equipment,
  props,
  cable,
});

export const front = (
  start: Pose,
  finish: Partial<Pose>,
  equipment: Equipment = "none",
  props?: string,
  cable?: Point,
): Figure => ({ ...side(start, finish, equipment, props, cable), view: "front" });

// Reusable positions
export const STAND: Pose = { hip: [58, 55], hand: [2, 26], foot: [58, 92] };
export const FRONT: Pose = { hip: [60, 56], hand: [2, 26], foot: [8, 92] };
export const FRONT_SEAT: Pose = { hip: [60, 68], hand: [5, -6], foot: [17, 92] };
export const FLAT: Pose = { hip: [68, 61], torso: -90, hand: [0, -26], foot: [82, 92] };
export const FLAT_BENCH = "M30 69H76M40 69V94M68 69V94";
export const SEAT = "M48 73H72M60 73V94";
export const PLANK: Pose = { hip: [52, 75], torso: 72, hand: [0, 25], foot: [15, 90] };
export const FLOOR: Pose = { hip: [58, 86], torso: -90, hand: [-5, -7], foot: [80, 92] };

export const incline = (equipment: Equipment, hand: Point, finishHand: Point) =>
  side(
    { hip: [64, 72], torso: -48, hand, foot: [84, 92] },
    { hand: finishHand },
    equipment,
    "M74 81H58L34 57M62 82V94M44 70V94",
  );

export const squat = (equipment: Equipment, hand: Point) =>
  side(
    { hip: [58, 55], torso: 4, hand, foot: [58, 92] },
    { hip: [42, 74], torso: 38 },
    equipment,
  );

export const curl = (equipment: Equipment) => side(STAND, { hand: [14, 6] }, equipment);

export const SHORT = { reps: 12, rest: 60 };
export const HEAVY = { reps: 8, rest: 120 };
export const HOLD = { reps: 30, rest: 45, timed: true };
export const STRETCH = { sets: 2, reps: 30, rest: 15, timed: true };
export const CALM = { sets: 2, reps: 10, rest: 20 };
