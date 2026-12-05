import type { ExerciseInfo } from "@/lib/workout/exercise-builder";

/** Equipment that people may have at home, as shown to them. */
export const HOME_GEAR = [
  { id: "Dumbbell", label: "Dumbbells" },
  { id: "Band", label: "Resistance band" },
  { id: "Kettlebell", label: "Kettlebell" },
  { id: "Bar", label: "Pull-up bar" },
  { id: "Rope", label: "Jump rope" },
  { id: "Stability ball", label: "Exercise ball" },
  { id: "Ab wheel", label: "Ab wheel" },
] as const;

export type HomeGear = (typeof HOME_GEAR)[number]["id"];

const NEEDS_BAR = /pull-up|chin-up|dead hang|hanging|toes to bar|inverted row/i;
// Gym benches and machines, or too big for a room.
const NOT_AT_HOME =
  /incline|decline|bench press|preacher|chest-supported|spider curl|chest dips|assisted|battle rope|outdoor|sprint|brisk walk/i;
// They need a flat bench or parallel bars.
const BENCH =
  /^(dumbbell chest press|single-arm dumbbell press|dumbbell squeeze press|dumbbell pullover|dumbbell skull crushers|lying dumbbell tricep extension|chest fly|tricep dips|dragon flag|dumbbell seal row|helms row|single-leg hip thrust|copenhagen plank|neutral-grip dumbbell press|tate press|bench reverse crunch)$/i;
const ALWAYS = ["Bodyweight", "Stairs", "Stick"];

/** What an exercise needs at home, or null when it needs a gym. */
export function homeGear(exercise: ExerciseInfo): HomeGear | "none" | null {
  if (NOT_AT_HOME.test(exercise.name) || BENCH.test(exercise.name)) return null;
  if (NEEDS_BAR.test(exercise.name)) return "Bar";
  if (exercise.name === "Jump Rope") return "Rope";
  if (ALWAYS.includes(exercise.gear)) return "none";
  return HOME_GEAR.some(({ id }) => id === exercise.gear)
    ? (exercise.gear as HomeGear)
    : null;
}

/** Can be done at home with this equipment. Nothing given means any of it. */
export const atHome = (exercise: ExerciseInfo, gear?: readonly string[]) => {
  const needs = homeGear(exercise);
  return needs !== null && (needs === "none" || !gear || gear.includes(needs));
};
