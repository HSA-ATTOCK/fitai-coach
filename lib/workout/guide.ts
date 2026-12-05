import type { ExerciseInfo } from "@/lib/workout/exercise-builder";

export interface Guide {
  /** What to do, in order. */
  steps: [string, string, string];
  breathing: string;
  mistake: string;
  easier: string;
}

type Match = (exercise: ExerciseInfo) => boolean;

const named =
  (pattern: RegExp): Match =>
  ({ name }) =>
    pattern.test(name);
const inGroup =
  (group: ExerciseInfo["category"]): Match =>
  ({ category }) =>
    category === group;
const lying = ({ figure }: ExerciseInfo) =>
  figure.view === "side" && Math.abs(figure.start.torso ?? 0) > 40;

const EFFORT = "Breathe out on the hard part and in on the way back.";
const DOWN_IN = "Breathe in on the way down and out on the way up.";
const STEADY = "Breathe slowly and steadily. Do not hold your breath.";

const kind = (
  match: Match,
  steps: Guide["steps"],
  breathing: string,
  mistake: string,
  easier: string,
) => ({ match, guide: { steps, breathing, mistake, easier } });

/** The first kind that matches is used, so special ones come first. */
const KINDS = [
  // Stretching and balance
  kind(named(/cat-cow/i), ["Kneel on all fours, hands under your shoulders and knees under your hips.", "Round your back up like a cat and let your head hang.", "Let your belly sink, lift your chest and look forward. Move slowly between the two."], "Breathe out as you round and in as you arch.", "Moving fast. Let each position last one full breath.", "Make the movement smaller, or sit on a chair with your hands on your knees."),
  kind(named(/arm circles|hip circles|ankle circles|wrist circles|knee circles|shoulder rolls|pass-through|torso twists|leg swings/i), ["Stand tall with your feet hip-width apart. Hold on to something if you need balance.", "Start with a small, loose movement.", "Let it grow a little with every repetition, without forcing it."], STEADY, "Throwing the limb. The movement should stay smooth and free of pain.", "Make the movement smaller and slower."),
  kind(named(/tree|warrior|balance/i), ["Stand tall and look at one fixed point in front of you.", "Step or lift into the position slowly, as in the picture.", "Hold it with your chest up, then change sides."], STEADY, "Looking around. Your eyes help you keep your balance.", "Keep one hand on a wall or chair."),
  kind((exercise) => exercise.category === "mobility" && !/bridge/i.test(exercise.name), ["Get into the starting position slowly, as in the picture.", "Move until you feel a gentle pull in the highlighted area.", "Stay still and relax into it. Change sides if it is one-sided."], "Breathe slowly. Sink a little deeper each time you breathe out.", "Bouncing or pushing into pain. A stretch should feel mild.", "Stretch less far, or use a cushion or strap."),

  // Cardio
  kind(named(/treadmill|bike|elliptical|stair climber|rowing machine|ski machine/i), ["Set the machine to the lowest level and find a comfortable position.", "Start slowly for two minutes to warm up.", "Go a little faster until talking gets harder, and slow down again at the end."], STEADY, "Leaning on the handles. Hold them lightly and keep your back long.", "Go slower, and take a short break whenever you need one."),
  kind(named(/swimming/i), ["Start in water where you can stand.", "Swim calm, long strokes for one lap.", "Rest at the wall until your breath is back, then go again."], "Breathe out under water and in when your face is out.", "Holding your breath, which tires you quickly.", "Use a board, or walk in the water."),
  kind(named(/boxing|heavy bag/i), ["Stand with one foot ahead, knees soft and fists by your chin.", "Punch straight out, turning your hip and shoulder with it.", "Bring the fist straight back to your chin and punch with the other."], "Breathe out sharply with every punch.", "Dropping the other hand, or locking the elbow hard.", "Punch slower, or sit down while you do it."),
  kind((exercise) => exercise.category === "cardio" && /jump|jacks|skaters|high knees|butt kicks|fast feet|shuffle|star/i.test(exercise.name), ["Stand tall with soft knees and your stomach tight.", "Do the movement at an easy speed first.", "Land softly on the balls of your feet with bent knees, and keep a steady rhythm."], STEADY, "Landing loudly on straight legs. Quiet landings protect your knees.", "Step instead of jumping."),
  kind(inGroup("cardio"), ["Stand tall, look ahead and relax your shoulders.", "Start slowly, swinging your arms from the shoulders.", "Speed up until talking gets harder, and slow down again at the end."], STEADY, "Starting too fast. The first minutes should feel easy.", "Walk instead, and go for a shorter time."),

  // Whole body
  kind(named(/carry|farmer's hold|dead hang/i), ["Take a firm grip and stand or hang tall, with your shoulders away from your ears.", "Tighten your stomach as if someone will poke it.", "Keep still above the waist while you walk or hold."], STEADY, "Leaning to one side or shrugging your shoulders.", "Use less weight, or stop earlier."),
  kind(named(/kettlebell swing/i), ["Stand with your feet a bit wider than your hips and the weight in front of you.", "Push your hips back and swing the weight between your legs.", "Snap your hips forward so that the weight floats up to chest height."], "Breathe in as it falls and out sharply as your hips snap.", "Squatting, or lifting with the arms. The hips do the work.", "Learn the hip movement without a weight first."),
  kind(named(/clean|snatch|jerk/i), ["Stand over the weight with a flat back and your chest up.", "Push the floor away and keep the weight close to your body.", "Drive your hips forward, catch the weight softly and stand tall."], "Take a deep breath first, and breathe out when you stand.", "Pulling with bent arms or a round back.", "Practise with an empty bar or a very light weight, best with a coach."),
  kind(named(/get-up/i), ["Lie on your back with the weight straight up above your shoulder.", "Roll to your elbow, then to your hand, and lift your hips.", "Sweep your leg under you, kneel and stand. Come back the same way."], "Take one calm breath in every position.", "Taking your eyes off the weight, or bending that arm.", "Practise with a shoe balanced on your fist."),
  kind(named(/burpee|squat thrust|man maker|devil|inchworm/i), ["Stand tall, then bend down and put your hands on the floor or the weights.", "Step, walk or jump your feet back until your body is straight.", "Come back to your hands and stand up tall."], "Breathe out as you go down and as you stand up.", "Letting your lower back sag when your feet go back.", "Step one foot at a time, or put your hands on a bench."),
  kind(named(/crawl|crab/i), ["Get on your hands and feet, as in the picture.", "Move the opposite hand and foot one small step.", "Keep your back still and go on slowly."], STEADY, "Swinging your hips from side to side.", "Take fewer steps and rest in between."),
  kind(named(/sled/i), ["Take the handles and lean forward with straight arms.", "Drive one knee forward and push the floor behind you.", "Take short, strong steps without stopping."], STEADY, "Standing upright, or rounding your back.", "Take weight off the sled."),
  kind(named(/battle rope/i), ["Hold the ends with soft knees and a flat back.", "Move your arms up and down quickly to make waves.", "Keep your shoulders down and the waves even."], STEADY, "Standing upright with stiff legs.", "Make smaller waves, or go for a shorter time."),
  kind(named(/ball slam/i), ["Stand with your feet shoulder-width apart and lift the ball above your head.", "Throw it down hard in front of your feet, using your stomach.", "Bend your knees to pick it up with a flat back."], "Breathe out as you throw.", "Bending over with straight legs to pick it up.", "Use a lighter ball."),
  kind(named(/wall ball|thruster|to press|push press/i), ["Hold the weight at shoulder height with your feet shoulder-width apart.", "Bend your knees or squat, curl or lunge as the picture shows, with your chest up.", "Straighten up and use that force to send the weight overhead."], DOWN_IN, "Pressing before your body is straight.", "Do the two parts separately."),

  // Core
  kind(named(/plank jacks|mountain climbers|shoulder taps|spiderman|up-downs/i), ["Start in a high plank: hands under your shoulders, body in one line.", "Tighten your stomach and buttocks.", "Move your arm or legs as shown without letting your hips turn."], STEADY, "Lifting your hips high or letting them rock.", "Go slower, or put your hands on a bench."),
  kind((exercise) => /plank|wall sit|hollow|l-sit/i.test(exercise.name) && !/hip twists|hip dips|reach-through/i.test(exercise.name), ["Get into the position shown and keep your back straight.", "Tighten your stomach and buttocks.", "Hold still for the time, and stop when you lose the position."], STEADY, "Letting your lower back sag, or holding your breath.", "Hold for 10 seconds, rest, and repeat."),
  kind(named(/bird dog|dead bug/i), ["Get into the starting position with your back still.", "Slowly stretch the opposite arm and leg away from you.", "Bring them back with control and change sides."], "Breathe out as you stretch out.", "Letting your lower back move.", "Move only the arm or only the leg."),
  kind(named(/rollout/i), ["Kneel and hold the wheel or ball under your shoulders.", "Tighten your stomach and roll forward only as far as your back stays flat.", "Pull yourself back with your stomach."], "Breathe in as you roll out and out as you come back.", "Letting your lower back sag.", "Roll a shorter way, or towards a wall."),
  kind(named(/pallof|woodchopper/i), ["Stand sideways to the cable and hold the handle with both hands.", "Tighten your stomach and keep your hips still.", "Move the handle slowly as in the picture, and come back with control."], EFFORT, "Turning with your hips or leaning away.", "Use less weight."),
  kind(named(/side bend/i), ["Stand tall with the weight in one hand.", "Bend sideways towards it, as if between two walls.", "Pull yourself up with the other side of your waist."], EFFORT, "Leaning forward while you bend.", "Do it without a weight."),
  kind((exercise) => exercise.category === "core" && /leg raise|knee raise|captain|toes to bar|tucks|reverse crunch|flutter|scissor|dragon/i.test(exercise.name), ["Get into the starting position and tighten your stomach.", "Lift your legs with your stomach, not with a swing.", "Lower them slowly, only as far as your back stays still."], "Breathe out as your legs come up.", "Swinging, or letting your lower back arch.", "Bend your knees."),
  kind(inGroup("core"), ["Get into the starting position and tighten your stomach.", "Curl your ribs towards your hips, or turn, as in the picture.", "Go back slowly, without falling."], "Breathe out as you curl or turn.", "Pulling on your neck with your hands.", "Make the movement smaller."),

  // Legs
  kind(named(/leg extension/i), ["Sit with your back against the pad and your knees at its edge.", "Straighten your legs until they are almost locked.", "Lower the weight slowly."], EFFORT, "Kicking the weight up with speed.", "Use less weight."),
  kind(named(/nordic|leg curl|ball curl/i), ["Get into the position shown, with your hips steady.", "Move from the knees, with the backs of your thighs doing the work.", "Go back slowly, for about three seconds."], EFFORT, "Bending at the hips to help.", "Use less weight, or a smaller movement."),
  kind(named(/calf raise|tibialis/i), ["Stand or sit tall with your weight on the whole foot.", "Lift your heels, or your toes, as high as you can.", "Pause for a second and lower slowly."], STEADY, "Bouncing quickly up and down.", "Hold on to a wall and use no weight."),
  kind(named(/hip thrust|glute bridge/i), ["Put your feet flat, hip-width apart, with your knees bent.", "Push through your heels and lift your hips until your body is straight.", "Squeeze your buttocks for a second and lower slowly."], "Breathe out as your hips come up.", "Arching your lower back at the top.", "Use no weight and both feet."),
  kind(named(/donkey|hydrant|clamshell|side-lying|glute kickback|abduction|adduction|band walk/i), ["Get into the position shown and hold the rest of your body still.", "Move your legs slowly with the highlighted muscle.", "Pause for a second and come back with control."], STEADY, "Leaning or turning your hips to go further.", "Use less resistance and a smaller movement."),
  kind(named(/romanian|stiff-leg|good morning|pull-through/i), ["Stand tall with your knees slightly bent.", "Push your hips back, as if closing a door behind you, with a flat back.", "Stop when the backs of your thighs pull, then push your hips forward."], DOWN_IN, "Rounding your back, or bending your knees more and more.", "Practise without a weight, with your back to a wall."),
  kind(named(/leg press$/i), ["Sit with your back flat and your feet shoulder-width apart on the plate.", "Bend your knees slowly towards your chest.", "Push the plate away without locking your knees."], EFFORT, "Letting your lower back lift off the seat.", "Use less weight and go less deep."),
  kind(named(/lunge|split squat|step-ups|cossack|pistol|shrimp/i), ["Stand tall with your feet as in the picture.", "Lower yourself slowly, with your bent knee in line with your toes.", "Push through the whole foot to come back up."], DOWN_IN, "Letting the knee fall inwards.", "Hold on to a chair, use no weight and go less deep."),
  kind(named(/squat/i), ["Stand with your feet about shoulder-width apart and your toes slightly out.", "Sit back and down, as if onto a chair, with your chest up.", "Push the floor away with your whole feet and stand up."], DOWN_IN, "Letting your knees fall inwards or your heels lift.", "Sit down on a real chair and stand up again."),
  kind(named(/box jump/i), ["Stand a step away from a low box with your feet hip-width apart.", "Swing your arms, bend your knees and jump.", "Land softly with bent knees, stand tall and step down."], "Breathe out as you jump.", "Jumping back down. Step down instead.", "Step up onto the box."),

  // Back
  kind(named(/deadlift|rack pull/i), ["Stand close to the weight and take hold of it with a flat back.", "Tighten your stomach and push the floor away with your legs.", "Stand tall, then push your hips back and lower the weight close to your legs."], "Breathe in before you lift and out when you stand.", "Rounding your back. Keep your chest up.", "Raise the weight on blocks, or use a light kettlebell."),
  kind(named(/back extension|superman|hyperextension/i), ["Get into the starting position with your neck long.", "Lift slowly with your lower back and buttocks until your body is straight.", "Lower yourself with control."], EFFORT, "Going higher than a straight line.", "Lift only your arms or only your legs."),
  kind(named(/scapular/i), ["Hang from the bar with straight arms.", "Pull only your shoulders down, away from your ears.", "Let them rise again slowly. Your arms stay straight."], "Breathe out as you pull down.", "Bending your elbows.", "Keep your feet on a box to take some weight."),
  kind(named(/negative pull/i), ["Use a box to get your chin above the bar.", "Hold still for a second.", "Lower yourself as slowly as you can until your arms are straight."], STEADY, "Dropping the last part.", "Keep one foot on the box."),
  kind(named(/pull-up|chin-up/i), ["Hang from the bar with straight arms and a firm grip.", "Pull your shoulders down, then your elbows towards your ribs.", "Bring your chin up to the bar and lower yourself slowly."], "Breathe out as you pull up.", "Swinging, or stopping halfway down.", "Use a band or machine, or only lower yourself slowly."),
  kind(named(/pulldown/i), ["Sit or stand tall with straight arms and hold the bar or band.", "Pull your shoulders down first, then bring your arms down.", "Let it go up slowly until your arms are straight."], EFFORT, "Leaning far back to move more weight.", "Use less weight."),
  kind(named(/external rotation/i), ["Stand with your elbows bent and pressed to your sides.", "Turn your hands outwards without moving your elbows.", "Come back slowly."], EFFORT, "Letting your elbows leave your sides.", "Use a lighter band."),
  kind(named(/face pull|reverse fly|rear delt|pull-apart|reverse pec|y-raise/i), ["Start with your arms in front of you and your shoulders down.", "Open your arms, as in the picture, by squeezing your shoulder blades.", "Go back slowly until your arms are in front again."], EFFORT, "Shrugging your shoulders up to your ears.", "Use a lighter weight or band."),
  kind(named(/upright row|shrug/i), ["Stand tall with the weight in front of your thighs.", "Lift straight up, close to your body, as in the picture.", "Pause for a second and lower slowly."], EFFORT, "Swinging your body.", "Use less weight and lift less high."),
  kind(named(/\brow\b/i), ["Get into the position shown, with a straight back and long arms.", "Pull your elbows back, close to your body, and squeeze your shoulder blades.", "Let your arms go long again slowly."], EFFORT, "Jerking with your body.", "Use less weight, or support your chest on a bench."),

  // Arms
  kind(named(/wrist/i), ["Rest your forearm on your thigh or a bench, with your hand over the edge.", "Bend your wrist up as far as you can.", "Lower it slowly."], STEADY, "Lifting your forearm.", "Use less weight."),
  kind(named(/curl/i), ["Hold the weight with straight arms and keep your upper arms still.", "Bend your elbows and lift the weight.", "Lower it slowly until your arms are straight."], EFFORT, "Swinging your back to lift the weight.", "Use less weight, or sit down."),
  kind(named(/pushdown|kickback|extension|skull/i), ["Get into the position shown and hold your elbows still.", "Straighten your arms by moving only your forearms.", "Bend your elbows again slowly."], EFFORT, "Letting your elbows move or spread out.", "Use less weight."),
  kind(named(/dips/i), ["Support yourself on straight arms with your shoulders down.", "Bend your elbows and lower yourself slowly.", "Push back up until your arms are straight."], DOWN_IN, "Going so deep that your shoulders hurt.", "Keep your feet on the floor and help with your legs."),

  // Pressing and raising
  kind(named(/handstand hold/i), ["Put your hands on the floor and walk your feet up a wall.", "Push the floor away and tighten your whole body.", "Hold still, and walk your feet down before you get tired."], STEADY, "Arching your lower back.", "Put your feet on a bench instead of high on the wall."),
  kind(named(/pike|handstand/i), ["Get into the position shown, with your hands shoulder-width apart.", "Lower your head slowly between your hands.", "Push the floor away until your arms are straight."], DOWN_IN, "Arching your lower back.", "Put your hands on a bench and bend your elbows less."),
  kind(named(/push-up/i), ["Put your hands a little wider than your shoulders and make your body one straight line.", "Lower your chest slowly, with your elbows pointing half back.", "Push away until your arms are straight."], DOWN_IN, "Letting your hips sag or your head drop.", "Put your hands on a wall or bench, or your knees on the floor."),
  kind(named(/fly|crossover|pec deck/i), ["Start with your arms open wide and your elbows a little bent.", "Bring your hands together in a wide arc, as if hugging a tree.", "Open your arms slowly until your chest feels a stretch."], "Breathe in as you open and out as you close.", "Bending your elbows more and more, like a press.", "Use less weight and open less far."),
  kind(named(/pullover/i), ["Lie down and hold the weight above your chest with both hands.", "Lower it slowly behind your head with soft elbows.", "Pull it back above your chest."], "Breathe in as it goes back and out as it comes up.", "Arching your back to go further.", "Use less weight and a smaller movement."),
  kind(named(/lateral raise|front raise/i), ["Stand or sit tall with the weight by your body and your elbows soft.", "Lift to shoulder height without swinging.", "Lower slowly, for about two seconds."], EFFORT, "Shrugging or leaning back.", "Use less weight, or lift one arm at a time."),
  kind((exercise) => /press/i.test(exercise.name) && exercise.category !== "shoulders" && lying(exercise), ["Lie back with your feet flat on the floor and your shoulder blades squeezed together.", "Lower the weight slowly towards your chest.", "Press it up until your arms are straight."], "Breathe in on the way down and out as you press.", "Bouncing the weight, or letting your elbows point straight out.", "Use less weight, and have someone stand by for heavy sets."),
  kind((exercise) => /press/i.test(exercise.name) && exercise.category === "chest", ["Get into the position shown, with your chest up and your shoulders down.", "Press away from you until your arms are almost straight.", "Come back slowly until your hands are near your chest."], EFFORT, "Shrugging, or leaning into the movement.", "Use less weight."),
  kind(named(/press/i), ["Stand or sit tall, with the weight at shoulder height.", "Tighten your stomach and press the weight up.", "Lower it slowly to your shoulders."], "Breathe out as you press and in on the way down.", "Leaning back. Keep your ribs down.", "Use less weight, or sit against a backrest."),
];

const ANY: Guide = {
  steps: [
    "Get into the starting position, as in the picture.",
    "Move slowly into the finish position with the highlighted muscles.",
    "Come back with control.",
  ],
  breathing: EFFORT,
  mistake: "Moving too fast. Control matters more than speed.",
  easier: "Use less weight or a smaller movement.",
};

/** Instructions for someone who has never done this exercise. */
export function guideFor(exercise: ExerciseInfo): Guide {
  return KINDS.find(({ match }) => match(exercise))?.guide ?? ANY;
}
