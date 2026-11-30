/**
 * Exercise illustrations described as joint positions on a 120 x 100 canvas.
 * Elbows and knees are solved from limb lengths, so a pose only states where
 * the hips, hands and feet are.
 */
export type Point = readonly [number, number];

export type Equipment =
  | "none"
  | "barbell"
  | "dumbbell"
  | "kettlebell"
  | "bar"
  | "backBar"
  | "hipBar"
  | "footPad"
  | "footBall"
  | "footBand"
  | "wheel";

export interface Pose {
  hip: Point;
  /** Torso lean in degrees. 0 is upright, positive leans to the right. */
  torso?: number;
  torsoLength?: number;
  /** Hand position relative to the shoulder. */
  hand: Point;
  hand2?: Point;
  /** Side view: canvas position. Front view: offset from centre, then y. */
  foot: Point;
  foot2?: Point;
  elbow?: 1 | -1;
  knee?: 1 | -1;
}

export interface Figure {
  view: "side" | "front";
  start: Pose;
  finish: Pose;
  equipment?: Equipment;
  /** Where a cable is attached. In the front view it is mirrored. */
  cable?: Point;
  /** Both hands hold the same cable, so it is not mirrored. */
  oneCable?: boolean;
  /** SVG path data for benches, boxes and bars. */
  props?: string;
}

export interface Skeleton {
  head: Point;
  shoulder: Point;
  hip: Point;
  torso: Point[];
  /** Limbs nearest the viewer. */
  arms: Point[][];
  legs: Point[][];
  /** Limbs behind the body. */
  farArms: Point[][];
  farLegs: Point[][];
}

export const UPPER_ARM = 14;
export const FOREARM = 13;
export const THIGH = 19;
export const SHIN = 19;
const TORSO = 26;

export function limb(
  from: Point,
  to: Point,
  first: number,
  second: number,
  bend: number,
): Point[] {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const raw = Math.hypot(dx, dy) || 0.01;
  const distance = Math.min(raw, first + second - 0.01);
  const ux = dx / raw;
  const uy = dy / raw;
  const along =
    (first * first - second * second + distance * distance) / (2 * distance);
  const height = Math.sqrt(Math.max(0, first * first - along * along));

  return [
    from,
    [
      from[0] + ux * along - uy * height * bend,
      from[1] + uy * along + ux * height * bend,
    ],
    [from[0] + ux * distance, from[1] + uy * distance],
  ];
}

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];

export function buildSkeleton(view: Figure["view"], pose: Pose): Skeleton {
  const angle = ((pose.torso ?? 0) * Math.PI) / 180;
  const direction: Point = [Math.sin(angle), -Math.cos(angle)];
  const length = pose.torsoLength ?? TORSO;
  const { hip } = pose;
  const shoulder = add(hip, [direction[0] * length, direction[1] * length]);
  const head = add(shoulder, [direction[0] * 10, direction[1] * 10]);
  const elbow = pose.elbow ?? 1;
  const knee = pose.knee ?? -1;

  if (view === "front") {
    const arms: Point[][] = [];
    const legs: Point[][] = [];

    for (const side of [1, -1] as const) {
      const joint = add(shoulder, [11 * side, 0]);
      const hand = side === 1 ? pose.hand : (pose.hand2 ?? pose.hand);
      const foot = side === 1 ? pose.foot : (pose.foot2 ?? pose.foot);

      arms.push(
        limb(
          joint,
          add(joint, [hand[0] * side, hand[1]]),
          UPPER_ARM,
          FOREARM,
          -elbow * side,
        ),
      );
      const socket = add(hip, [5 * side, 0]);
      const ankle: Point = [hip[0] + foot[0] * side, foot[1]];
      const reach = Math.hypot(ankle[0] - socket[0], ankle[1] - socket[1]);
      // A nearly straight leg bends towards the viewer, not to the side.
      const size =
        reach > 31 && Math.abs(foot[0]) < 14
          ? Math.min(1, (reach + 0.4) / (THIGH + SHIN))
          : 1;

      legs.push(limb(socket, ankle, THIGH * size, SHIN * size, knee * side));
    }

    return {
      head,
      shoulder,
      hip,
      torso: [
        hip,
        add(hip, [5, 0]),
        add(shoulder, [11, 0]),
        add(shoulder, [-11, 0]),
        add(hip, [-5, 0]),
        hip,
      ],
      arms,
      legs,
      farArms: [],
      farLegs: [],
    };
  }

  return {
    head,
    shoulder,
    hip,
    torso: [hip, shoulder],
    arms: [limb(shoulder, add(shoulder, pose.hand), UPPER_ARM, FOREARM, elbow)],
    legs: [limb(hip, pose.foot, THIGH, SHIN, knee)],
    farArms: pose.hand2
      ? [limb(shoulder, add(shoulder, pose.hand2), UPPER_ARM, FOREARM, elbow)]
      : [],
    farLegs: pose.foot2 ? [limb(hip, pose.foot2, THIGH, SHIN, knee)] : [],
  };
}
