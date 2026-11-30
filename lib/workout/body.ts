import {
  buildSkeleton,
  FOREARM,
  limb as joints,
  SHIN,
  THIGH,
  UPPER_ARM,
  type Figure,
  type Point,
  type Pose,
} from "@/lib/workout/figure";
import type { Area, Focus } from "@/lib/workout/muscles";

/** A drawn piece of the body. */
export interface Shape {
  d: string;
  kind: "skin" | "far" | "shorts" | "shoe" | "hair" | "line" | "main" | "helping" | "face";
}

const r1 = (value: number) => Math.round(value * 10) / 10;
const pt = ([x, y]: Point) => `${r1(x)} ${r1(y)}`;
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const mul = (a: Point, k: number): Point => [a[0] * k, a[1] * k];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const unit = (a: Point): Point => mul(a, 1 / (Math.hypot(...a) || 1));
const left = ([x, y]: Point): Point => [y, -x];

/** A smooth closed outline through these points. */
function smooth(points: Point[]) {
  const n = points.length;
  let d = `M${pt(points[0])}`;

  for (let i = 0; i < n; i++) {
    const [a, b, c, e] = [points[(i + n - 1) % n], points[i], points[(i + 1) % n], points[(i + 2) % n]];
    d += `C${pt(add(b, mul(sub(c, a), 1 / 6)))} ${pt(add(c, mul(sub(b, e), 1 / 6)))} ${pt(c)}`;
  }
  return `${d}Z`;
}

const circle = ([x, y]: Point, r: number) =>
  `M${r1(x - r)} ${r1(y)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

/** A limb with a round end at both sides and a thicker middle. */
function limb(p: Point, q: Point, a: number, b: number, bulge = 0) {
  const n = left(unit(sub(q, p)));
  const m = mix(p, q, 0.38);
  const w = Math.max(a, b) + bulge;

  return `M${pt(add(p, mul(n, a)))}Q${pt(add(m, mul(n, w)))} ${pt(add(q, mul(n, b)))}A${b} ${b} 0 0 1 ${pt(add(q, mul(n, -b)))}Q${pt(add(m, mul(n, -w)))} ${pt(add(p, mul(n, -a)))}A${a} ${a} 0 0 1 ${pt(add(p, mul(n, a)))}Z`;
}

/** A muscle on one side of a limb. `side` is 1 or -1, or 0 for the middle. */
function belly(p: Point, q: Point, from: number, to: number, side: Point, inner: number, outer: number) {
  const a = mix(p, q, from);
  const b = mix(p, q, to);
  const m = mix(p, q, (from + to) / 2);
  const at = (point: Point, w: number) => add(point, mul(side, w));

  return smooth([
    at(a, (inner + outer) / 2),
    at(mix(a, m, 0.5), outer * 0.92),
    at(m, outer),
    at(mix(m, b, 0.5), outer * 0.88),
    at(b, (inner + outer) / 2),
    at(m, inner),
  ]);
}

type Level = (area: Area) => "main" | "helping" | null;

const levels = (focus?: Focus): Level => (area) =>
  focus?.main.includes(area) ? "main" : focus?.helping.includes(area) ? "helping" : null;

/** The side to which a joint points, seen along the limb. */
function bendSide(a: Point, b: Point, c: Point, fallback: Point): Point {
  const out = sub(b, mix(a, c, 0.5));
  const n = left(unit(sub(b, a)));
  const way = Math.hypot(...out) > 1.2 ? dot(n, out) : dot(n, fallback);
  return way >= 0 ? n : mul(n, -1);
}

/** `far` limbs are darker. They are highlighted only if they really move. */
function arm(points: Point[], facing: Point, far: boolean, level: Level, back: boolean | null): Shape[] {
  const [s, e, h] = points;
  const base = far ? "far" : "skin";
  const shapes: Shape[] = [
    { d: limb(s, e, 3, 2.4, 0.5), kind: base },
    { d: limb(e, h, 2.5, 1.6, 0.5), kind: base },
    { d: circle(h, 2.1), kind: base },
  ];
  const push = (area: Area, d: string) => {
    const kind = level(area);
    if (kind) shapes.push({ d, kind });
  };

  if (back === null) {
    // The elbow points to the back of the arm.
    const rear = bendSide(s, e, h, mul(facing, -1));
    push("biceps", belly(s, e, 0.16, 0.94, mul(rear, -1), 0.1, 3.1));
    push("triceps", belly(s, e, 0.1, 0.92, rear, 0.1, 3.1));
  } else if (back) push("triceps", limb(mix(s, e, 0.2), mix(s, e, 0.85), 1.9, 1.5, 0.4));
  else push("biceps", limb(mix(s, e, 0.24), mix(s, e, 0.86), 1.8, 1.6, 0.4));

  push("forearms", limb(mix(e, h, 0.08), mix(e, h, 0.75), 2, 1.3, 0.3));
  return shapes;
}

function leg(points: Point[], facing: Point, far: boolean, level: Level, back: boolean | null, outward: Point): Shape[] {
  const [h, k, a] = points;
  const thigh = unit(sub(k, h));
  const shin = unit(sub(a, k));
  const base = far ? "far" : "skin";
  const shapes: Shape[] = [];
  const push = (area: Area, d: string) => {
    const kind = level(area);
    if (kind) shapes.push({ d, kind });
  };

  // Shoes
  let toe: Point;
  if (back === null) {
    const n = left(shin);
    toe = dot(n, facing) >= 0 ? n : mul(n, -1);
    const flat = a[1] > 84 && Math.abs(shin[1]) > 0.5;
    if (flat) toe = [Math.abs(facing[0]) > 0.35 ? Math.sign(facing[0]) : Math.sign(a[0] - h[0]) || 1, 0];
  } else toe = [outward[0] * 0.55, 0.85];

  const heel = add(a, mul(shin, 1.4));
  const shoe =
    back === null
      ? smooth([
          add(add(a, mul(toe, -2.6)), mul(shin, -0.4)),
          add(add(a, mul(toe, 1.6)), mul(shin, -1)),
          add(add(heel, mul(toe, 7)), mul(shin, 0.4)),
          add(add(heel, mul(toe, 7.4)), mul(shin, 1.8)),
          add(add(heel, mul(toe, -2.8)), mul(shin, 1.8)),
        ])
      : limb(add(a, [0, 0.6]), add(a, [outward[0] * 1.8, 2.8]), 2.5, 2.6);

  shapes.push({ d: limb(k, a, 3.3, 2, 0.7), kind: base });

  if (back === null) {
    const front = bendSide(h, k, a, facing);
    const kneeFront = dot(left(shin), front) >= 0 ? left(shin) : mul(left(shin), -1);
    push("calves", belly(k, a, 0.06, 0.72, mul(kneeFront, -1), 0.1, 3.7));
    push("shins", belly(k, a, 0.1, 0.85, kneeFront, 0.2, 2.9));
    shapes.push({ d: limb(h, k, 5, 3.4, 0.5), kind: base });
    push("hamstrings", belly(h, k, 0.14, 0.96, mul(front, -1), -0.2, 4.8));
    push("quads", belly(h, k, 0.14, 0.98, front, -0.2, 4.8));
    push("innerThighs", limb(mix(h, k, 0.3), mix(h, k, 0.82), 2.2, 1.4));
  } else {
    if (back) push("calves", limb(mix(k, a, 0.14), mix(k, a, 0.6), 2.3, 1.5, 0.4));
    else push("shins", limb(mix(k, a, 0.12), mix(k, a, 0.8), 1.5, 1));
    shapes.push({ d: limb(h, k, 5, 3.4, 0.4), kind: base });
    if (back) push("hamstrings", limb(mix(h, k, 0.32), mix(h, k, 0.92), 3.2, 2.2));
    else push("quads", limb(mix(h, k, 0.32), mix(h, k, 0.94), 3.3, 2.3));
    const inward = dot(left(thigh), outward) >= 0 ? mul(left(thigh), -1) : left(thigh);
    push("innerThighs", belly(h, k, 0.28, 0.85, inward, 0.8, 4.6));
    push("outerHips", belly(h, k, -0.1, 0.4, mul(inward, -1), 0.8, 5.2));
  }

  shapes.push({ d: limb(a, add(a, mul(shin, 0.6)), 2.1, 2.1), kind: base });
  shapes.push({ d: shoe, kind: far ? "far" : "shoe" });
  // Shorts over the top of the leg
  if (!far) shapes.push({ d: limb(h, mix(h, k, 0.3), 5.2, 5, 0.1), kind: "shorts" });
  return shapes;
}

function sideBody(figure: Figure, pose: Pose, level: Level): Shape[] {
  const s = buildSkeleton("side", pose);
  const angle = ((pose.torso ?? 0) * Math.PI) / 180;
  const up: Point = [Math.sin(angle), -Math.cos(angle)];
  const facing: Point = [Math.cos(angle), Math.sin(angle)];
  const length = pose.torsoLength ?? 26;
  const at = (u: number, v: number): Point => add(add(s.hip, mul(up, u * length)), mul(facing, v));
  const shapes: Shape[] = [];
  const top: Shape[] = [];
  const push = (area: Area, points: Point[]) => {
    const kind = level(area);
    // The main muscles are drawn last, so that the arm cannot hide them.
    if (kind) (kind === "main" ? top : shapes).push({ d: smooth(points), kind });
  };

  // The other arm and leg, a little behind.
  const behind = (points: Point[]) => points.map((point) => add(point, [1.8, -0.9]));
  const farLeg = s.farLegs[0] ?? behind(s.legs[0]);
  const farArm = s.farArms[0] ?? behind(s.arms[0]);
  const none: Level = () => null;
  shapes.push(...arm(farArm, facing, true, pose.hand2 ? level : none, null));
  shapes.push(...leg(farLeg, facing, true, pose.foot2 ? level : none, null, facing));

  // Neck and head
  shapes.push({ d: limb(at(0.96, 0), at(1.2, 0.6), 2.6, 2.3), kind: "skin" });

  // Torso
  shapes.push({
    d: smooth([at(-0.14, -2.6), at(0, -5.2), at(0.18, -4.8), at(0.42, -3.5), at(0.7, -4.8), at(0.92, -4.2), at(1.05, -1.6), at(1.04, 1.6), at(0.9, 4.2), at(0.74, 5.4), at(0.5, 4), at(0.25, 3.9), at(0.02, 4.2), at(-0.14, 2.4)]),
    kind: "skin",
  });
  push("chest", [at(0.92, 2), at(0.9, 4.1), at(0.75, 5.3), at(0.62, 4.6), at(0.64, 1.8), at(0.8, 0.8)]);
  push("abs", [at(0.6, 2.2), at(0.58, 4.2), at(0.36, 3.8), at(0.12, 3.9), at(0.1, 1.6), at(0.35, 1.4)]);
  push("obliques", [at(0.56, -0.6), at(0.54, 2), at(0.3, 2), at(0.1, 1.6), at(0.12, -1.8), at(0.36, -1.8)]);
  push("lats", [at(0.82, -1.2), at(0.78, -4.5), at(0.58, -4), at(0.36, -2.6), at(0.5, -0.2)]);
  push("midBack", [at(0.9, -2.4), at(0.88, -4.2), at(0.7, -4.8), at(0.52, -3.9), at(0.56, -2.2)]);
  push("lowerBack", [at(0.42, -1.6), at(0.42, -3.6), at(0.24, -4.4), at(0.08, -4.6), at(0.1, -1.8)]);
  push("traps", [at(1.12, -0.6), at(1.04, -2), at(0.92, -4.2), at(0.8, -4.4), at(0.86, -1.6), at(1, -0.4)]);

  shapes.push({
    d: smooth([at(-0.15, -2.8), at(-0.02, -5.4), at(0.12, -5), at(0.14, 0), at(0.12, 4.2), at(0, 4.5), at(-0.15, 2.6)]),
    kind: "shorts",
  });
  shapes.push(...leg(s.legs[0], facing, false, level, null, facing));
  // Over the shorts, which would hide them.
  push("glutes", [at(0.14, -2.2), at(0.1, -5), at(-0.02, -5.5), at(-0.16, -4), at(-0.16, -1.4), at(0, -0.8)]);
  push("hipFlexors", [at(0.14, 1.2), at(0.12, 4.2), at(-0.02, 4.6), at(-0.16, 3), at(-0.1, 1)]);
  push("outerHips", [at(0.12, -2), at(0.12, 1.4), at(-0.02, 2.2), at(-0.14, 0), at(-0.04, -2.4)]);

  shapes.push(...arm(s.arms[0], facing, false, level, null));

  // Shoulder cap
  const shoulder = s.shoulder;
  shapes.push({ d: circle(shoulder, 3.5), kind: "skin" });
  for (const [area, v] of [["rearDelts", -1.5], ["frontDelts", 1.5], ["sideDelts", 0]] as const) {
    const kind = level(area);
    if (kind) shapes.push({ d: circle(add(shoulder, mul(facing, v)), v === 0 ? 2.5 : 2.2), kind });
  }

  shapes.push(...top);

  // Head, looking where the body faces
  const head = add(add(s.hip, mul(up, length + 10.5)), mul(facing, 0.8));
  const h = (u: number, v: number): Point => add(add(head, mul(up, u)), mul(facing, v));
  shapes.push({ d: smooth([h(5.8, 0), h(4.6, 3.6), h(1.2, 4.9), h(0.2, 5.9), h(-0.8, 4.9), h(-3.6, 4.2), h(-5, 1.6), h(-4.4, -2.2), h(-1.6, -4.9), h(3, -4.6)]), kind: "skin" });
  shapes.push({ d: smooth([h(6.6, 0.2), h(5.4, 3.8), h(3.4, 3.2), h(3, 0), h(0.6, -1.4), h(-2.6, -3.2), h(-3, -5), h(1.2, -5.8), h(5, -4)]), kind: "hair" });
  shapes.push({ d: circle(h(1.2, 2.9), 0.65), kind: "face" });

  return shapes;
}

/** The hands are in front of the chest or stomach. */
export const handsInFront = ({ hand, hand2 }: Pose) =>
  [hand, hand2 ?? hand].some(([x, y]) => 11 + x < 9 && y > 2);

function frontBody(figure: Figure, pose: Pose, level: Level, back: boolean): Shape[] {
  const s = buildSkeleton("front", pose);
  const angle = ((pose.torso ?? 0) * Math.PI) / 180;
  const up: Point = [Math.sin(angle), -Math.cos(angle)];
  const right: Point = [Math.cos(angle), Math.sin(angle)];
  const length = pose.torsoLength ?? 26;
  const at = (u: number, x: number): Point => add(add(s.hip, mul(up, u * length)), mul(right, x));
  const shapes: Shape[] = [];
  const both = (area: Area, points: [number, number][]) => {
    const kind = level(area);
    if (!kind) return;
    for (const side of [1, -1]) shapes.push({ d: smooth(points.map(([u, x]) => at(u, x * side))), kind });
  };

  // Seen from behind, hands in front of the body are hidden by it.
  const arms: Shape[] = [];
  const hidden = back && handsInFront(pose);

  shapes.push({ d: limb(at(0.98, 0), add(s.shoulder, mul(up, 5.5)), 3.2, 2.5), kind: "skin" });
  for (const [i, points] of s.legs.entries()) {
    shapes.push(...leg(points, [0, 0], false, level, back, mul(right, i === 0 ? 1 : -1)));
  }

  const outline: [number, number][] = [[1.04, 3.4], [1, 9.5], [0.86, 11.6], [0.66, 9.6], [0.36, 6.9], [0.14, 7.4], [-0.04, 8.6], [-0.14, 5]];
  shapes.push({
    d: smooth([...outline.map(([u, x]) => at(u, x)), ...outline.map(([u, x]) => at(u, -x)).reverse()]),
    kind: "skin",
  });

  if (back) {
    both("traps", [[1.12, 0.3], [1.02, 5], [0.92, 7], [0.8, 3], [0.62, 0.4]]);
    both("midBack", [[0.88, 0.8], [0.86, 6.4], [0.7, 6.6], [0.52, 3], [0.46, 0.6]]);
    both("lats", [[0.78, 5.6], [0.74, 9.6], [0.5, 7.8], [0.3, 4.6], [0.34, 2], [0.56, 4]]);
    both("obliques", [[0.42, 4.6], [0.38, 6.6], [0.14, 7], [0.14, 4.6]]);
    both("lowerBack", [[0.38, 0.5], [0.34, 3], [0.12, 3.8], [0.06, 0.5]]);
  } else {
    both("traps", [[1.1, 2.2], [1.03, 7], [0.96, 8], [0.97, 3]]);
    both("chest", [[0.9, 0.7], [0.92, 6], [0.84, 9.4], [0.68, 8.6], [0.62, 4], [0.66, 0.7]]);
    both("lats", [[0.74, 8.4], [0.72, 9.8], [0.5, 7.8], [0.42, 6.4], [0.56, 6.8]]);
    both("obliques", [[0.56, 4.4], [0.52, 7], [0.36, 6.7], [0.14, 7.2], [0.1, 4.8], [0.34, 4]]);
    both("abs", [[0.58, 0.4], [0.58, 3.6], [0.36, 3.7], [0.12, 3], [0.06, 0.4]]);
    if (level("abs") && length > 20) {
      for (const u of [0.24, 0.36, 0.48]) shapes.push({ d: `M${pt(at(u, -3.4))}L${pt(at(u, 3.4))}`, kind: "line" });
      shapes.push({ d: `M${pt(at(0.1, 0))}L${pt(at(0.58, 0))}`, kind: "line" });
    }
  }

  shapes.push({
    d: smooth([at(0.13, 7.4), at(-0.02, 8.8), at(-0.2, 8), at(-0.16, 2), at(-0.2, 0), at(-0.16, -2), at(-0.2, -8), at(-0.02, -8.8), at(0.13, -7.4), at(0.12, 0)]),
    kind: "shorts",
  });
  if (back) both("glutes", [[0.08, 0.8], [0.08, 5.6], [-0.06, 8], [-0.2, 6.2], [-0.2, 1.4]]);
  else both("hipFlexors", [[0.14, 2.6], [0.14, 6.4], [0, 7], [-0.18, 4.4], [-0.1, 2.2]]);
  both("outerHips", [[0.1, 5.4], [0.1, 8], [-0.04, 9], [-0.2, 8.2], [-0.1, 5.6]]);
  if (!back) both("innerThighs", [[-0.18, 0.6], [-0.14, 4.2], [-0.34, 4.6], [-0.4, 1.4]]);

  for (const points of s.arms) {
    arms.push(...arm(points, [0, 0], false, level, back));
    const shoulder = points[0];
    arms.push({ d: circle(shoulder, 3.6), kind: "skin" });
    const front = level(back ? "rearDelts" : "frontDelts");
    const sideLevel = level("sideDelts");
    const out = mul(right, Math.sign(dot(sub(shoulder, s.shoulder), right)) || 1);
    if (front) arms.push({ d: circle(add(shoulder, mul(out, -0.6)), 2.6), kind: front });
    if (sideLevel) arms.push({ d: circle(add(shoulder, mul(out, 1.2)), 2.2), kind: sideLevel });
  }

  if (hidden) shapes.unshift(...arms);
  else shapes.push(...arms);

  const head = add(s.shoulder, mul(up, 10.8));
  const h = (u: number, x: number): Point => add(add(head, mul(up, u)), mul(right, x));
  shapes.push({ d: smooth([h(5.8, 0), h(3.6, 4.3), h(-0.6, 4.7), h(-4, 3), h(-5.4, 0), h(-4, -3), h(-0.6, -4.7), h(3.6, -4.3)]), kind: "skin" });
  if (back) {
    shapes.push({ d: smooth([h(6.4, 0), h(4, 4.8), h(-0.6, 5), h(-3.6, 3), h(-4, 0), h(-3.6, -3), h(-0.6, -5), h(4, -4.8)]), kind: "hair" });
  } else {
    shapes.push({ d: smooth([h(6.6, 0), h(4.4, 4.6), h(0.8, 5), h(2.6, 3.4), h(3.4, 0), h(2.6, -3.4), h(0.8, -5), h(4.4, -4.6)]), kind: "hair" });
    shapes.push({ d: circle(h(0.2, 1.9), 0.6), kind: "face" }, { d: circle(h(0.2, -1.9), 0.6), kind: "face" });
    shapes.push({ d: `M${pt(h(-2.6, -1.3))}Q${pt(h(-3.3, 0))} ${pt(h(-2.6, 1.3))}`, kind: "line" });
  }

  return shapes;
}

const BACK_AREAS = new Set<Area>(["rearDelts", "traps", "midBack", "lats", "lowerBack", "triceps", "glutes", "hamstrings", "calves"]);

/** Seen from behind when most of the main muscles are at the back. */
export function seenFromBehind(figure: Figure, focus?: Focus) {
  if (figure.view === "side" || !focus?.main.length) return false;
  const behind = focus.main.filter((area) => BACK_AREAS.has(area)).length;
  return behind * 2 > focus.main.length;
}

export function buildBody(figure: Figure, pose: Pose, focus?: Focus, back = seenFromBehind(figure, focus)) {
  return figure.view === "side"
    ? sideBody(figure, pose, levels(focus))
    : frontBody(figure, pose, levels(focus), back);
}

const turn = (from: number, to: number, t: number) => {
  let change = (to - from) % (2 * Math.PI);
  if (change > Math.PI) change -= 2 * Math.PI;
  if (change < -Math.PI) change += 2 * Math.PI;
  return from + change * t;
};
const angleOf = (p: Point, q: Point) => Math.atan2(q[1] - p[1], q[0] - p[0]);

/** Turns both joints of a limb. Returns where its end is, from its start. */
function swing(a: Point[], b: Point[], lengths: [number, number], t: number) {
  const upper = turn(angleOf(a[0], a[1]), angleOf(b[0], b[1]), t);
  const lower = turn(angleOf(a[1], a[2]), angleOf(b[1], b[2]), t);
  const mid: Point = [Math.cos(upper) * lengths[0], Math.sin(upper) * lengths[0]];
  const end = add(mid, [Math.cos(lower) * lengths[1], Math.sin(lower) * lengths[1]]);
  // The side to which the joint sticks out.
  const bend = dot(mid, [-end[1], end[0]]) >= 0 ? 1 : -1;
  return { end, bend };
}

const far = (a: Point, b: Point) => Math.hypot(...sub(a, b));

/**
 * Between two positions, moving like a body: hands and feet that hold on to
 * something stay there, and free ones swing around their joints.
 */
export function blendPose(a: Pose, b: Pose, t: number, view: Figure["view"] = "side"): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;

  const number = (x: number, y: number) => x + (y - x) * t;
  const base: Pose = {
    ...b,
    hip: mix(a.hip, b.hip, t),
    torso: number(a.torso ?? 0, b.torso ?? 0),
    torsoLength: number(a.torsoLength ?? 26, b.torsoLength ?? 26),
    knee: t < 0.5 ? a.knee : b.knee,
  };
  const front = view === "front";
  const shoulders = [a, b, base].map((pose) => buildSkeleton(view, pose).shoulder);
  const sign = front ? -1 : 1;

  const blendHand = (p: Point, q: Point) => {
    // Held on to a bar or the floor.
    if (far(add(shoulders[0], p), add(shoulders[1], q)) < 5) {
      return {
        hand: sub(mix(add(shoulders[0], p), add(shoulders[1], q), t), shoulders[2]),
        elbow: t < 0.5 ? a.elbow : b.elbow,
      };
    }
    const bends = [a, b].map((pose) => sign * (pose.elbow ?? 1));
    const turned = (at: number) =>
      swing(
        joints([0, 0], p, UPPER_ARM, FOREARM, bends[0]),
        joints([0, 0], q, UPPER_ARM, FOREARM, bends[1]),
        [UPPER_ARM, FOREARM],
        at,
      );

    // Halfway, the hand must not be in the floor or behind the body.
    const middle = turned(0.5).end;
    const floor = mix(shoulders[0], shoulders[1], 0.5)[1] + middle[1];
    const behind = (point: Point) => !front && point[0] < -5;
    if (
      floor > Math.max(shoulders[0][1] + p[1], shoulders[1][1] + q[1], 90) + 1 ||
      (behind(middle) && !behind(p) && !behind(q))
    ) {
      return {
        hand: sub(mix(add(shoulders[0], p), add(shoulders[1], q), t), shoulders[2]),
        elbow: t < 0.5 ? a.elbow : b.elbow,
      };
    }

    const { end, bend } = turned(t);
    return { hand: end, elbow: (bend * sign) as 1 | -1 };
  };

  const blendFoot = (p: Point, q: Point): Point => {
    // On the floor, or the whole body moves.
    if (far(p, q) < 5 || far(a.hip, b.hip) > 4) return mix(p, q, t);

    const socket = (hip: Point): Point => (front ? [5, hip[1]] : hip);
    const bend = (pose: Pose) => pose.knee ?? -1;
    const turned = (at: number) =>
      add(
        socket(mix(a.hip, b.hip, at)),
        swing(
          joints(socket(a.hip), p, THIGH, SHIN, bend(a)),
          joints(socket(b.hip), q, THIGH, SHIN, bend(b)),
          [THIGH, SHIN],
          at,
        ).end,
      );

    // A foot that slides along the floor must not go through it.
    return turned(0.5)[1] > Math.max(p[1], q[1], 88) + 1 ? mix(p, q, t) : turned(t);
  };

  const main = blendHand(a.hand, b.hand);
  return {
    ...base,
    ...main,
    hand2: a.hand2 || b.hand2 ? blendHand(a.hand2 ?? a.hand, b.hand2 ?? b.hand).hand : undefined,
    foot: blendFoot(a.foot, b.foot),
    foot2: a.foot2 || b.foot2 ? blendFoot(a.foot2 ?? a.foot, b.foot2 ?? b.foot) : undefined,
  };
}

/** Something moves between the start and the finish. */
export function hasMotion({ view, start, finish }: Figure) {
  const [a, b] = [start, finish].map((pose) => {
    const s = buildSkeleton(view, pose);
    return [s.head, s.hip, ...s.arms, ...s.legs, ...s.farArms, ...s.farLegs].flat() as (Point | number)[];
  });
  const flat = (list: (Point | number)[]) => list.flat(2) as number[];
  const [x, y] = [flat(a), flat(b)];
  return x.length !== y.length || x.some((value, i) => Math.abs(value - y[i]) > 1.2);
}

/** The path of the part that moves most, or null for a small movement. */
export function motionPath(figure: Figure): Point[] | null {
  const track = (t: number) => {
    const s = buildSkeleton(figure.view, blendPose(figure.start, figure.finish, t, figure.view));
    return { hand: s.arms[0][2], foot: s.legs[0][2], far: s.farLegs[0]?.[2], farHand: s.farArms[0]?.[2], hip: s.hip };
  };
  const steps = [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 1].map(track);
  let best: Point[] | null = null;
  let longest = 7;

  for (const part of ["hand", "foot", "far", "farHand", "hip"] as const) {
    const points = steps.flatMap((step) => (step[part] ? [step[part]] : []));
    if (points.length < steps.length) continue;
    const size = far(points[points.length - 1], points[0]);
    if (size > longest + 1) {
      longest = size;
      best = points;
    }
  }
  return best;
}

/** The corners and ends of a drawing made of straight absolute lines. */
function propPoints(path: string): Point[] {
  if (/[^MLHV\d\s.,-]/.test(path)) return [[0, 60], [120, 96]];
  const points: Point[] = [];
  let at: Point = [0, 0];

  for (const [, command, text] of path.matchAll(/([MLHV])([^MLHV]*)/g)) {
    const numbers = text.trim().split(/[\s,]+/).map(Number);
    if (command === "H") at = [numbers[0], at[1]];
    else if (command === "V") at = [at[0], numbers[0]];
    else at = [numbers[0], numbers[1]];
    points.push(at);
  }
  return points;
}

const RATIO = 120 / 114;

/** The part of the canvas that the exercise needs, always the same shape. */
export function viewOf(figure: Figure) {
  const points: Point[] = [0, 0.5, 1].flatMap((t) => {
    const s = buildSkeleton(figure.view, blendPose(figure.start, figure.finish, t, figure.view));
    const held = figure.equipment && figure.equipment !== "none" ? 11 : 3;
    return [
      ...[s.head, s.hip].flatMap(([x, y]): Point[] => [[x - 7, y - 8], [x + 7, y + 4]]),
      ...[...s.arms, ...s.farArms].flat().flatMap(([x, y]): Point[] => [[x - held, y - held], [x + held, y]]),
      ...[...s.legs, ...s.farLegs].flat().flatMap(([x, y]): Point[] => [[x - 7, y - 4], [x + 7, y]]),
    ];
  });
  if (figure.props) points.push(...propPoints(figure.props));
  if (figure.cable) points.push(figure.cable, [120 - figure.cable[0], figure.cable[1]]);

  const xs = points.map(([x]) => x);
  const left = Math.max(0, Math.min(...xs) - 4);
  const right = Math.min(120, Math.max(...xs) + 4);
  const topY = Math.max(-14, Math.min(...points.map(([, y]) => y)) - 4);
  const bottom = 100;
  // Not closer than this, so that all figures look alike.
  const width = Math.max(right - left, (bottom - topY) * RATIO, 84);
  const x = Math.min(Math.max((left + right) / 2 - width / 2, Math.min(0, 120 - width)), Math.max(0, 120 - width));

  return [x, bottom - width / RATIO, width, width / RATIO].map(r1).join(" ");
}
