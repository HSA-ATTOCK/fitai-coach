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

function ex(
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

const side = (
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

const front = (
  start: Pose,
  finish: Partial<Pose>,
  equipment: Equipment = "none",
  props?: string,
  cable?: Point,
): Figure => ({ ...side(start, finish, equipment, props, cable), view: "front" });

// Reusable positions
const STAND: Pose = { hip: [58, 55], hand: [2, 26], foot: [58, 92] };
const FRONT: Pose = { hip: [60, 56], hand: [2, 26], foot: [8, 92] };
const FRONT_SEAT: Pose = { hip: [60, 68], hand: [5, -6], foot: [17, 92] };
const FLAT: Pose = { hip: [68, 61], torso: -90, hand: [0, -26], foot: [82, 92] };
const FLAT_BENCH = "M30 69H76M40 69V94M68 69V94";
const SEAT = "M48 73H72M60 73V94";
const PLANK: Pose = { hip: [52, 75], torso: 72, hand: [0, 25], foot: [15, 90] };
const FLOOR: Pose = { hip: [58, 86], torso: -90, hand: [-5, -7], foot: [80, 92] };

const incline = (equipment: Equipment, hand: Point, finishHand: Point) =>
  side(
    { hip: [64, 72], torso: -48, hand, foot: [84, 92] },
    { hand: finishHand },
    equipment,
    "M74 81H58L34 57M62 82V94M44 70V94",
  );

const squat = (equipment: Equipment, hand: Point) =>
  side(
    { hip: [58, 55], torso: 4, hand, foot: [58, 92] },
    { hip: [42, 74], torso: 38 },
    equipment,
  );

const curl = (equipment: Equipment) => side(STAND, { hand: [14, 6] }, equipment);

const SHORT = { reps: 12, rest: 60 };
const HEAVY = { reps: 8, rest: 120 };
const HOLD = { reps: 30, rest: 45, timed: true };

export const EXERCISES: ExerciseInfo[] = [
  // Chest
  ex("chest", "Bench Press", "Mid chest", "Barbell", side(FLAT, { hand: [4, -7] }, "barbell", FLAT_BENCH), "Keep your shoulder blades pinched and lower the bar to mid chest.", { ...HEAVY, sets: 4 }),
  ex("chest", "Incline Bench Press", "Upper chest", "Barbell", incline("barbell", [4, -26], [6, -6]), "Lower to the upper chest with elbows slightly tucked.", HEAVY),
  ex("chest", "Decline Bench Press", "Lower chest", "Barbell", side({ hip: [66, 56], torso: -106, hand: [2, -26], foot: [90, 80] }, { hand: [5, -7] }, "barbell", "M74 62L28 76M40 73V94M72 63V94M92 72V94"), "Lower the bar to the bottom of your chest under control.", HEAVY),
  ex("chest", "Dumbbell Chest Press", "Mid chest", "Dumbbell", side(FLAT, { hand: [6, -4] }, "dumbbell", FLAT_BENCH), "Press up and slightly inward without clashing the dumbbells."),
  ex("chest", "Incline Dumbbell Press", "Upper chest", "Dumbbell", incline("dumbbell", [4, -26], [8, -3]), "Keep wrists stacked over elbows all the way up."),
  ex("chest", "Chest Fly", "Mid chest", "Dumbbell", front({ hip: [60, 74], torsoLength: 9, hand: [24, -4], foot: [18, 92] }, { hand: [-5, -24] }, "dumbbell", "M46 77H74M60 77V94"), "Keep a soft bend in the elbows and hug a wide arc.", SHORT),
  ex("chest", "Cable Crossover", "Inner chest", "Cable", front({ ...FRONT, hand: [25, -6] }, { hand: [-8, 20] }, "none", "M8 8V94M112 8V94", [110, 12]), "Lean forward a little and bring your hands together low.", SHORT),
  ex("chest", "Machine Chest Press", "Mid chest", "Machine", side({ hip: [48, 68], torso: -8, hand: [9, 5], foot: [72, 92] }, { hand: [26, 4] }, "bar", "M38 74H60M40 74L34 36M50 74V94"), "Keep your back on the pad and press without locking hard."),
  ex("chest", "Push-ups", "Chest", "Bodyweight", side(PLANK, { hip: [53, 84], torso: 84, hand: [0, 10] }), "Body in one straight line; elbows about 45 degrees.", SHORT),
  ex("chest", "Incline Push-ups", "Lower chest", "Bodyweight", side({ hip: [50, 68], torso: 52, hand: [12, 20], foot: [24, 92] }, { hip: [54, 74], torso: 60, hand: [7, 10] }, "none", "M80 72H110M84 72V94M106 72V94"), "Hands on a bench; lower your chest to the edge.", SHORT),
  ex("chest", "Chest Dips", "Lower chest", "Bodyweight", side({ hip: [56, 52], torso: 14, hand: [-2, 26], foot: [40, 80] }, { hip: [53, 62], torso: 26, hand: [-4, 13], foot: [36, 88] }, "none", "M44 53H84M80 53V94"), "Lean forward and stop when your elbows reach 90 degrees.", { reps: 8 }),

  // Back
  ex("back", "Pull-ups", "Lats", "Bodyweight", front({ hip: [60, 60], hand: [9, -26], foot: [5, 94] }, { hip: [60, 47], hand: [13, -12], foot: [5, 82] }, "none", "M16 9H104"), "Drive your elbows down and bring your chin over the bar.", { reps: 6, rest: 120 }),
  ex("back", "Chin-ups", "Lats and biceps", "Bodyweight", front({ hip: [60, 60], hand: [-3, -26], foot: [5, 94] }, { hip: [60, 47], hand: [-2, -12], foot: [5, 82] }, "none", "M28 9H92"), "Palms facing you, shoulder-width grip.", { reps: 6, rest: 120 }),
  ex("back", "Lat Pulldown", "Lats", "Cable", front({ ...FRONT_SEAT, hand: [13, -24] }, { hand: [12, -4] }, "bar", SEAT, [60, 2]), "Pull to your upper chest and keep your chest tall."),
  ex("back", "Seated Cable Row", "Mid back", "Cable", side({ hip: [38, 76], torso: 8, hand: [26, 8], foot: [74, 84] }, { torso: -6, hand: [5, 15] }, "bar", "M26 82H52M30 82V94M48 82V94M80 70V94", [112, 66]), "Squeeze your shoulder blades; avoid swinging.", { reps: 12 }),
  ex("back", "Bent Over Row", "Mid back", "Barbell", side({ hip: [44, 58], torso: 66, hand: [0, 26], foot: [54, 92] }, { hand: [-8, 11] }, "barbell"), "Flat back; pull the bar to your lower ribs.", HEAVY),
  ex("back", "One-Arm Dumbbell Row", "Lats", "Dumbbell", side({ hip: [42, 58], torso: 72, hand: [0, 26], hand2: [12, 24], foot: [46, 92], foot2: [54, 78] }, { hand: [-9, 9] }, "dumbbell", "M48 80H96M52 80V94M90 80V94"), "Support yourself on the bench and row toward your hip."),
  ex("back", "T-Bar Row", "Mid back", "Barbell", side({ hip: [44, 60], torso: 52, hand: [6, 25], foot: [56, 92] }, { hand: [0, 12] }, "barbell", "M72 86L112 93"), "Keep your chest up and pull to your stomach.", HEAVY),
  ex("back", "Deadlift", "Whole back", "Barbell", side({ hip: [40, 66], torso: 52, hand: [0, 27], foot: [56, 92] }, { hip: [57, 55], torso: 0, hand: [3, 26] }, "barbell"), "Brace, push the floor away and keep the bar close.", { sets: 4, reps: 5, rest: 180 }),
  ex("back", "Straight-Arm Pulldown", "Lats", "Cable", side({ hip: [46, 56], torso: 14, hand: [22, -14], foot: [46, 92] }, { hand: [7, 25] }, "bar", "M108 6V94", [106, 10]), "Sweep the bar to your thighs with nearly straight arms.", SHORT),
  ex("back", "Back Extension", "Lower back", "Bodyweight", side({ hip: [60, 56], torso: 128, hand: [-6, 8], foot: [32, 84] }, { torso: 50 }, "none", "M54 62H70M62 62V94M28 78V94"), "Hinge at the hips and rise until your body is straight.", SHORT),

  // Shoulders
  ex("shoulders", "Shoulder Press", "Front delts", "Barbell", front({ ...FRONT, hand: [5, -5] }, { hand: [5, -26] }, "barbell"), "Squeeze your glutes and press straight overhead.", { ...HEAVY, sets: 4 }),
  ex("shoulders", "Dumbbell Shoulder Press", "Front delts", "Dumbbell", front({ ...FRONT_SEAT, hand: [8, -9] }, { hand: [1, -26] }, "dumbbell", SEAT), "Start beside your ears and press up without arching."),
  ex("shoulders", "Lateral Raises", "Side delts", "Dumbbell", front(FRONT, { hand: [26, 0] }, "dumbbell"), "Lead with your elbows and stop at shoulder height.", SHORT),
  ex("shoulders", "Front Raises", "Front delts", "Dumbbell", side(STAND, { hand: [26, -1] }, "dumbbell"), "Raise to eye level without swinging.", SHORT),
  ex("shoulders", "Reverse Fly", "Rear delts", "Dumbbell", front({ hip: [60, 56], torsoLength: 13, hand: [-4, 25], foot: [8, 92] }, { hand: [25, 2] }, "dumbbell"), "Hinge forward and open your arms wide.", SHORT),
  ex("shoulders", "Face Pull", "Rear delts", "Cable", side({ hip: [44, 55], hand: [26, -3], foot: [44, 92] }, { hand: [6, -6], elbow: -1 }, "bar", "M110 6V94", [108, 24]), "Pull the rope to your face with elbows high.", { reps: 15, rest: 60 }),
  ex("shoulders", "Upright Row", "Side delts", "Barbell", front({ ...FRONT, hand: [-4, 25] }, { hand: [-5, 6] }, "barbell"), "Lead with the elbows and stop at chest height.", { rest: 60 }),
  ex("shoulders", "Shrugs", "Traps", "Dumbbell", front({ ...FRONT, hand: [4, 26] }, { torsoLength: 31 }, "dumbbell"), "Lift straight up, pause, and lower slowly.", SHORT),

  // Arms
  ex("arms", "Barbell Bicep Curl", "Biceps", "Barbell", curl("barbell"), "Keep your elbows pinned to your sides.", { rest: 60 }),
  ex("arms", "Dumbbell Bicep Curl", "Biceps", "Dumbbell", front({ ...FRONT, hand: [4, 26] }, { hand: [5, 3] }, "dumbbell"), "Turn your palms up as you lift.", { rest: 60 }),
  ex("arms", "Hammer Curl", "Biceps and forearms", "Dumbbell", curl("dumbbell"), "Palms face each other for the whole movement.", { rest: 60 }),
  ex("arms", "Preacher Curl", "Biceps", "Barbell", side({ hip: [42, 68], torso: 14, hand: [24, 12], foot: [60, 92] }, { hand: [12, -4] }, "barbell", "M32 74H54M43 74V94M58 52L76 66M68 60V94"), "Keep the back of your arms flat on the pad.", { rest: 60 }),
  ex("arms", "Cable Curl", "Biceps", "Cable", side({ ...STAND, hip: [46, 55], foot: [46, 92] }, { hand: [14, 6] }, "bar", "M108 6V94", [106, 90]), "Control the way down; keep tension on the cable.", SHORT),
  ex("arms", "Tricep Pushdown", "Triceps", "Cable", side({ ...STAND, hip: [48, 55], foot: [48, 92], hand: [15, 5] }, { hand: [4, 26] }, "bar", "M104 4V94M104 4H68", [68, 5]), "Only your forearms move; lock out at the bottom.", SHORT),
  ex("arms", "Tricep Extension", "Triceps", "Dumbbell", side({ ...STAND, hand: [-11, -5] }, { hand: [1, -26] }, "dumbbell"), "Keep your elbows pointing up beside your head.", SHORT),
  ex("arms", "Skull Crushers", "Triceps", "Barbell", side(FLAT, { hand: [-13, -7] }, "barbell", FLAT_BENCH), "Lower toward your forehead with elbows fixed.", { rest: 60 }),
  ex("arms", "Close-Grip Bench Press", "Triceps", "Barbell", side(FLAT, { hand: [8, -8] }, "barbell", FLAT_BENCH), "Hands shoulder-width, elbows close to your body.", { reps: 8 }),
  ex("arms", "Bench Dips", "Triceps", "Bodyweight", side({ hip: [58, 64], hand: [-8, 25], foot: [88, 92] }, { hip: [58, 78], hand: [-9, 11] }, "none", "M26 66H50M30 66V94M46 66V94"), "Keep your back close to the bench.", SHORT),

  // Lower body
  ex("lower", "Barbell Squat", "Quads and glutes", "Barbell", squat("backBar", [4, 8]), "Sit between your hips and keep your chest up.", { sets: 4, reps: 8, rest: 150 }),
  ex("lower", "Goblet Squat", "Quads", "Dumbbell", squat("dumbbell", [12, 9]), "Hold the weight at your chest; elbows inside knees.", { reps: 12 }),
  ex("lower", "Bodyweight Squat", "Quads", "Bodyweight", side({ hip: [58, 55], torso: 4, hand: [20, 12], foot: [58, 92] }, { hip: [42, 74], torso: 38, hand: [25, -4] }), "Weight on your whole foot; knees follow your toes.", { reps: 15, rest: 60 }),
  ex("lower", "Leg Press", "Quads and glutes", "Machine", side({ hip: [44, 78], torso: -52, hand: [16, 18], foot: [78, 52] }, { foot: [66, 58] }, "none", "M54 86H38L14 62M36 86V94M70 38L94 62"), "Lower until knees reach 90 degrees; never lock hard.", { reps: 12, rest: 120 }),
  ex("lower", "Leg Extension", "Quads", "Machine", side({ hip: [46, 62], torso: -10, hand: [6, 24], foot: [62, 92] }, { foot: [83, 62] }, "footPad", "M34 68H62M36 68L32 34M48 68V94"), "Pause at the top and lower slowly.", SHORT),
  ex("lower", "Leg Curl", "Hamstrings", "Machine", side({ hip: [58, 60], torso: 92, hand: [2, 20], foot: [20, 62] }, { foot: [38, 38] }, "footPad", "M30 67H96M40 67V94M88 67V94"), "Curl your heels to your glutes without lifting hips.", SHORT),
  ex("lower", "Romanian Deadlift", "Hamstrings", "Barbell", side({ hip: [57, 55], hand: [4, 26], foot: [57, 92] }, { hip: [44, 57], torso: 68, hand: [-2, 26], foot: [56, 92] }, "barbell"), "Push your hips back with a flat back and soft knees.", { rest: 120 }),
  ex("lower", "Lunges", "Quads and glutes", "Dumbbell", side({ hip: [56, 55], hand: [0, 26], foot: [62, 92], foot2: [50, 92] }, { hip: [54, 70], foot: [72, 92], foot2: [24, 90] }, "dumbbell"), "Step long and drop your back knee toward the floor."),
  ex("lower", "Bulgarian Split Squat", "Quads and glutes", "Dumbbell", side({ hip: [60, 57], torso: 6, hand: [0, 26], foot: [66, 92], foot2: [28, 74] }, { hip: [54, 70], torso: 14, foot: [70, 92] }, "dumbbell", "M10 80H32M14 80V94M28 80V94"), "Keep most of your weight on the front foot."),
  ex("lower", "Step-ups", "Glutes", "Dumbbell", side({ hip: [48, 56], torso: 8, hand: [0, 26], foot: [70, 74], foot2: [46, 92] }, { hip: [68, 38], torso: 2, foot: [70, 74], foot2: [60, 72] }, "dumbbell", "M58 79H96V94M58 79V94"), "Drive through the heel on the box.", { rest: 60 }),
  ex("lower", "Hip Thrust", "Glutes", "Barbell", side({ hip: [62, 84], torso: -60, hand: [20, 12], foot: [84, 92] }, { hip: [62, 68], torso: -86, hand: [22, -4] }, "hipBar", "M22 78H42M26 78V94M38 78V94"), "Finish with ribs down and a hard glute squeeze."),
  ex("lower", "Glute Bridge", "Glutes", "Bodyweight", side({ hip: [58, 87], torso: -90, hand: [24, 4], foot: [80, 92] }, { hip: [58, 73], torso: -120, hand: [24, 3] }), "Push through your heels and pause at the top.", { reps: 15, rest: 60 }),
  ex("lower", "Calf Raises", "Calves", "Dumbbell", side({ hip: [58, 55], hand: [0, 26], foot: [58, 93] }, { hip: [58, 46], foot: [58, 84] }, "dumbbell", "M50 91H70"), "Rise as high as you can and pause.", { reps: 15, rest: 60 }),

  // Core
  ex("core", "Plank", "Abs", "Bodyweight", side({ hip: [52, 78], torso: 76, hand: [13, 18], foot: [15, 91] }, { hip: [52, 77] }), "Straight line from head to heels; keep breathing.", HOLD),
  ex("core", "Crunches", "Upper abs", "Bodyweight", side(FLOOR, { torso: -62 }), "Curl your ribs to your hips; don't pull your neck.", { reps: 15, rest: 45 }),
  ex("core", "Sit-ups", "Abs", "Bodyweight", side({ ...FLOOR, foot: [84, 92] }, { torso: -6, hand: [8, -2] }), "Roll up smoothly and lower slowly.", { reps: 15, rest: 45 }),
  ex("core", "Bicycle Crunches", "Obliques", "Bodyweight", side({ ...FLOOR, torso: -64, foot: [94, 82], foot2: [74, 72] }, { foot: [74, 72], foot2: [94, 82] }), "Rotate slowly, elbow toward the opposite knee.", { reps: 20, rest: 45 }),
  ex("core", "Leg Raises", "Lower abs", "Bodyweight", side({ hip: [58, 86], torso: -90, hand: [24, 4], foot: [96, 88] }, { foot: [64, 49] }), "Keep your lower back pressed into the floor.", { reps: 12, rest: 45 }),
  ex("core", "Hanging Leg Raise", "Lower abs", "Bodyweight", side({ hip: [52, 58], hand: [0, -26], foot: [52, 95] }, { foot: [89, 56] }, "none", "M34 6H70"), "Lift without swinging; lower under control.", { rest: 60 }),
  ex("core", "Russian Twists", "Obliques", "Bodyweight", side({ hip: [52, 84], torso: -32, hand: [23, 4], foot: [80, 82] }, { hand: [12, 22] }), "Turn your shoulders, not only your hands.", { reps: 20, rest: 45 }),
  ex("core", "Mountain Climbers", "Abs", "Bodyweight", side({ ...PLANK, foot2: [52, 92] }, { foot: [52, 92], foot2: [15, 90] }), "Hips low, quick knees.", HOLD),

  // Full body
  ex("full", "Burpees", "Whole body", "Bodyweight", side({ hip: [53, 84], torso: 84, hand: [0, 10], foot: [16, 91] }, { hip: [56, 50], torso: 0, hand: [4, -26], foot: [56, 87] }), "Chest down, jump up, land softly.", { rest: 60 }),
  ex("full", "Kettlebell Swing", "Hips and back", "Kettlebell", side({ hip: [42, 62], torso: 52, hand: [-14, 22], foot: [56, 92] }, { hip: [57, 55], torso: 0, hand: [26, 2] }, "kettlebell"), "Snap your hips; your arms only guide.", { reps: 15, rest: 60 }),
  ex("full", "Thruster", "Legs and shoulders", "Barbell", side({ hip: [42, 74], torso: 30, hand: [9, 0], foot: [58, 92] }, { hip: [58, 55], torso: 0, hand: [3, -26] }, "barbell"), "Use the drive from the squat to press."),
  ex("full", "Clean and Press", "Whole body", "Barbell", side({ hip: [40, 66], torso: 52, hand: [0, 27], foot: [56, 92] }, { hip: [57, 55], torso: 0, hand: [3, -26] }, "barbell"), "Pull fast, catch at the shoulders, press overhead.", { reps: 6, rest: 120 }),
  ex("full", "Dumbbell Snatch", "Whole body", "Dumbbell", side({ hip: [42, 68], torso: 48, hand: [2, 26], foot: [56, 92] }, { hip: [57, 55], torso: 2, hand: [4, -26] }, "dumbbell"), "One smooth pull from floor to overhead.", { reps: 8 }),
  ex("full", "Renegade Row", "Back and core", "Dumbbell", side({ ...PLANK, hand2: [0, 25] }, { hand: [-10, 8] }, "dumbbell"), "Feet wide; don't let your hips rotate."),
  ex("full", "Farmer's Carry", "Grip and core", "Dumbbell", side({ hip: [56, 55], hand: [0, 26], foot: [66, 92], foot2: [46, 91] }, { foot: [48, 91], foot2: [66, 92] }, "dumbbell"), "Walk tall with your shoulders down.", { reps: 40, timed: true }),
  ex("full", "Medicine Ball Slam", "Whole body", "Medicine ball", side({ hip: [57, 55], torso: -4, hand: [4, -26], foot: [57, 92] }, { hip: [44, 66], torso: 52, hand: [8, 24], foot: [56, 92] }, "kettlebell"), "Reach high and throw down with your whole body.", SHORT),

  // Cardio
  ex("cardio", "Jumping Jacks", "Conditioning", "Bodyweight", front(FRONT, { hip: [60, 56], hand: [4, -26], foot: [20, 91] }), "Stay light on your feet.", { reps: 40, rest: 30, timed: true }),
  ex("cardio", "High Knees", "Conditioning", "Bodyweight", side({ hip: [56, 55], torso: 4, hand: [14, 8], hand2: [-8, 18], foot: [56, 92], foot2: [70, 72] }, { hand: [-8, 18], hand2: [14, 8], foot: [70, 72], foot2: [56, 92] }), "Drive knees to hip height.", { reps: 30, rest: 30, timed: true }),
  ex("cardio", "Jump Rope", "Conditioning", "Rope", front({ ...FRONT, hand: [8, 20], foot: [5, 92] }, { hip: [60, 50], foot: [5, 86] }, "none", "M33 52Q18 95 60 95Q102 95 87 52"), "Small jumps, turn the rope with your wrists.", { reps: 60, rest: 45, timed: true }),
  ex("cardio", "Squat Jumps", "Legs", "Bodyweight", side({ hip: [44, 74], torso: 36, hand: [-12, 20], foot: [58, 92] }, { hip: [58, 50], torso: 2, hand: [4, -26], foot: [58, 87] }), "Land softly into the next squat.", SHORT),
  ex("cardio", "Treadmill Run", "Conditioning", "Machine", side({ hip: [52, 52], torso: 8, hand: [12, 8], hand2: [-12, 14], foot: [68, 84], foot2: [30, 74] }, { hand: [-12, 14], hand2: [12, 8], foot: [30, 74], foot2: [68, 84] }, "none", "M16 91H92L100 40H88"), "Easy, even strides.", { sets: 1, reps: 600, rest: 60, timed: true }),
  ex("cardio", "Rowing Machine", "Conditioning", "Machine", side({ hip: [52, 78], torso: 18, hand: [24, 8], foot: [76, 84] }, { hip: [40, 78], torso: -18, hand: [8, 13] }, "bar", "M14 88H108M30 88V94M100 88V70", [104, 72]), "Legs, then back, then arms; reverse on return.", { sets: 1, reps: 600, rest: 60, timed: true }),
];

const BY_ID = new Map(EXERCISES.map((exercise) => [exercise.id, exercise]));
const BY_NAME = new Map(
  EXERCISES.map((exercise) => [exercise.name.toLowerCase(), exercise]),
);

export const exerciseById = (id: string) => BY_ID.get(id);

export const exerciseByName = (name: string) =>
  BY_NAME.get(name.trim().toLowerCase());

export const isCategory = (value: string | null): value is CategoryId =>
  CATEGORIES.some((category) => category.id === value);

/** Ready-made workouts shown next to the user's own plans. */
export const TEMPLATES: { name: string; focus: string; exercises: string[] }[] = [
  { name: "Push Day", focus: "Chest, shoulders, triceps", exercises: ["bench-press", "incline-dumbbell-press", "dumbbell-shoulder-press", "lateral-raises", "tricep-pushdown"] },
  { name: "Pull Day", focus: "Back and biceps", exercises: ["lat-pulldown", "bent-over-row", "seated-cable-row", "face-pull", "barbell-bicep-curl"] },
  { name: "Leg Day", focus: "Quads, hamstrings, calves", exercises: ["barbell-squat", "romanian-deadlift", "leg-press", "leg-curl", "calf-raises"] },
  { name: "Full Body", focus: "One session, everything", exercises: ["goblet-squat", "dumbbell-chest-press", "one-arm-dumbbell-row", "dumbbell-shoulder-press", "plank"] },
  { name: "Home, No Equipment", focus: "Bodyweight only", exercises: ["jumping-jacks", "bodyweight-squat", "push-ups", "glute-bridge", "mountain-climbers"] },
  { name: "Core Finisher", focus: "Abs and obliques", exercises: ["plank", "crunches", "leg-raises", "russian-twists"] },
];
