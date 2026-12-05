import type { ExerciseInfo } from "@/lib/workout/exercise-builder";

/** Body areas in plain words, with the gym name where it helps. */
export const AREAS = {
  chest: "Chest",
  frontDelts: "Front of shoulders",
  sideDelts: "Side of shoulders",
  rearDelts: "Back of shoulders",
  traps: "Upper back and neck (traps)",
  midBack: "Middle back",
  lats: "Sides of the back (lats)",
  lowerBack: "Lower back",
  biceps: "Front of upper arms (biceps)",
  triceps: "Back of upper arms (triceps)",
  forearms: "Forearms and grip",
  abs: "Stomach (abs)",
  obliques: "Sides of the waist (obliques)",
  hipFlexors: "Front of hips",
  glutes: "Buttocks (glutes)",
  quads: "Front of thighs (quads)",
  hamstrings: "Back of thighs (hamstrings)",
  innerThighs: "Inner thighs",
  outerHips: "Outer hips",
  calves: "Calves",
  shins: "Shins",
} as const;

export type Area = keyof typeof AREAS;

export interface Focus {
  main: Area[];
  helping: Area[];
}

/** Which areas the words in an exercise's muscle text mean. */
const WORDS: [RegExp, Area[]][] = [
  [/chest/, ["chest"]],
  [/all delts/, ["frontDelts", "sideDelts", "rearDelts"]],
  [/^shoulders|and shoulders/, ["frontDelts", "sideDelts"]],
  [/front delts/, ["frontDelts"]],
  [/side delts/, ["sideDelts"]],
  [/rear delts|rotator/, ["rearDelts"]],
  [/lower traps|upper back/, ["traps", "midBack"]],
  [/^traps/, ["traps"]],
  [/mid back/, ["midBack", "lats"]],
  [/lats/, ["lats"]],
  [/lower back|spine/, ["lowerBack"]],
  [/whole back|^back|and back/, ["lowerBack", "lats", "midBack"]],
  [/biceps|brachialis/, ["biceps"]],
  [/triceps/, ["triceps"]],
  [/forearms|grip/, ["forearms"]],
  [/^arms/, ["biceps", "triceps"]],
  [/\babs\b|core/, ["abs"]],
  [/obliques/, ["obliques"]],
  [/hip flexors/, ["hipFlexors"]],
  [/inner thighs/, ["innerThighs"]],
  [/outer hips|outer glutes/, ["outerHips"]],
  [/^glutes|and glutes/, ["glutes"]],
  [/^hips/, ["glutes", "hipFlexors"]],
  [/and hips/, ["glutes"]],
  [/quads/, ["quads"]],
  [/hamstrings/, ["hamstrings"]],
  [/legs|whole body/, ["quads", "glutes"]],
  [/calves|ankles/, ["calves"]],
  [/shins/, ["shins"]],
  [/conditioning/, ["quads", "calves"]],
  [/balance/, ["calves"]],
];

/** Moves whose text does not name muscles. */
const VAGUE =
  /whole body|conditioning|^shoulders$|spine|grip and core|deep abs|legs and balance|hips and back|and cardio|grip and shoulders|^balance$/;

const BY_NAME: [RegExp, Area[]][] = [
  [/boxing|heavy bag|battle ropes/i, ["frontDelts", "sideDelts", "triceps"]],
  [/dead hang/i, ["forearms", "lats"]],
  [/rowing machine/i, ["quads", "lats", "midBack"]],
  [/ski machine/i, ["lats", "triceps", "abs"]],
  [/swimming/i, ["lats", "frontDelts", "chest"]],
  [/carry/i, ["forearms", "traps", "abs"]],
  [/bear crawl/i, ["frontDelts", "abs", "quads"]],
  [/medicine ball slam/i, ["lats", "abs", "frontDelts"]],
  [/burpees|squat thrust|devil press|man makers/i, ["chest", "quads", "abs"]],
  [/snatch|clean|jerk/i, ["glutes", "quads", "traps"]],
  [/get-up/i, ["frontDelts", "abs", "glutes"]],
  [/air bike/i, ["quads", "chest"]],
  [/jump rope|fast feet/i, ["calves", "quads"]],
  [/butt kicks/i, ["hamstrings", "calves"]],
  [/star jumps|jumping jacks|step jacks/i, ["quads", "sideDelts", "calves"]],
  [/shuffle|skaters/i, ["outerHips", "quads"]],
  [/high knees|march in place/i, ["hipFlexors", "quads"]],
  [/kettlebell swing/i, ["glutes", "hamstrings"]],
  [/greatest stretch/i, ["hipFlexors", "hamstrings", "midBack"]],
  [/arm circles|pass-through/i, ["frontDelts", "rearDelts"]],
  [/tree/i, ["quads", "abs", "glutes"]],
  [/pallof|torso twists/i, ["abs", "obliques"]],
  [/plank jacks/i, ["abs", "frontDelts"]],
];

/** What else works, by the kind of movement. */
const HELPERS: [RegExp, Area[]][] = [
  [/y-raise/i, ["rearDelts"]],
  [/reverse fly|rear delt|face pull|pull-apart|reverse pec|external/i, ["midBack", "traps"]],
  [/fly$|crossover|pec deck/i, ["frontDelts"]],
  [/pullover/i, ["triceps", "abs"]],
  [/diamond|close-grip bench/i, ["chest", "frontDelts"]],
  [/pike|handstand/i, ["triceps", "traps", "abs"]],
  [/push-up|bench press|chest press|floor press|incline.*press|decline.*press|squeeze press|landmine press/i, ["triceps", "frontDelts"]],
  [/dips/i, ["chest", "triceps", "frontDelts"]],
  [/push press|thruster|to press|wall ball/i, ["triceps", "abs", "quads"]],
  [/shoulder press|arnold|barbell press|kettlebell press|overhead carry/i, ["triceps", "sideDelts", "traps"]],
  [/lateral raise|upright row/i, ["traps", "frontDelts"]],
  [/front raise/i, ["sideDelts", "chest"]],
  [/shrug/i, ["forearms"]],
  [/pull-up|chin-up|pulldown/i, ["biceps", "midBack", "forearms"]],
  [/dead hang/i, ["traps"]],
  [/renegade/i, ["biceps", "obliques"]],
  [/\brow$/i, ["biceps", "rearDelts"]],
  [/romanian|stiff-leg|good morning|pull-through/i, ["glutes", "lowerBack"]],
  [/deadlift|rack pull/i, ["glutes", "hamstrings", "forearms"]],
  [/back extension|superman|hyperextension/i, ["glutes", "hamstrings"]],
  [/wrist|reverse curl/i, ["biceps"]],
  [/nordic|leg curl|ball curl/i, ["calves", "glutes"]],
  [/leg extension/i, ["hipFlexors"]],
  [/curl$|curl\b(?! to)/i, ["forearms"]],
  [/tricep kickback|pushdown|extension|skull/i, ["forearms"]],
  [/calf|tibialis/i, ["shins"]],
  [/squat|lunge|step-up|leg press|wall sit|box jump|tuck jump/i, ["glutes", "hamstrings", "abs"]],
  [/hip thrust|bridge|kickback|donkey/i, ["hamstrings", "abs"]],
  [/hydrant|clamshell|abduction|side-lying|band walk|adduction/i, ["glutes"]],
  [/plank|rollout|dragon|hollow|mountain/i, ["obliques", "frontDelts"]],
  [/crunch|sit-up|v-up|toe touches|heel|russian|jackknife/i, ["obliques", "hipFlexors"]],
  [/butt kicks/i, ["quads", "abs"]],
  [/raises?$|tuck|flutter|scissor|l-sit|toes to bar/i, ["hipFlexors", "obliques"]],
  [/bird dog|dead bug/i, ["glutes", "obliques"]],
  [/side bend|woodchopper|suitcase/i, ["abs", "lowerBack"]],
  [/run|walk|sprint|stair|bike|elliptical|sled|jump|skater|shuffle|feet|knees|march|jacks/i, ["glutes", "hamstrings", "abs"]],
  [/swing|clean|snatch|jerk|slam|burpee|get-up|maker|devil|crawl|crab|inchworm|thrust|ropes|boxing|bag|carry|rowing|ski|swim/i, ["abs", "hamstrings", "lowerBack"]],
];

/** The areas an exercise works, for its pictures and its description. */
export function focusOf({
  name,
  muscle,
  category,
}: Pick<ExerciseInfo, "name" | "muscle" | "category">): Focus {
  const text = muscle.toLowerCase();
  const byName =
    VAGUE.test(text) && BY_NAME.find(([pattern]) => pattern.test(name))?.[1];
  const main = new Set<Area>(
    byName ||
      WORDS.filter(([pattern]) => pattern.test(text)).flatMap(([, areas]) => areas),
  );

  // A stretch lengthens its area and works little else.
  const helping =
    category === "mobility"
      ? []
      : (HELPERS.find(([pattern]) => pattern.test(name))?.[1] ?? []).filter(
          (area) => !main.has(area),
        );

  return { main: [...main], helping };
}
