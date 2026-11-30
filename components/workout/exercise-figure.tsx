"use client";

import { useSyncExternalStore } from "react";

import {
  buildSkeleton,
  type Figure,
  type Point,
  type Skeleton,
} from "@/lib/workout/figure";

const round = (value: number) => Math.round(value * 10) / 10;
const toPoints = (points: readonly Point[]) =>
  points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ");

const LOOP = {
  dur: "2.6s",
  repeatCount: "indefinite",
  calcMode: "spline" as const,
  keyTimes: "0;0.45;0.55;1",
  keySplines: "0.4 0 0.2 1;0 0 1 1;0.4 0 0.2 1",
};

const cycle = (a: string | number, b: string | number) =>
  `${a};${b};${b};${a}`;

function Line({
  from,
  to,
  animated,
  ...style
}: {
  from: readonly Point[];
  to: readonly Point[];
  animated: boolean;
  stroke: string;
  strokeWidth: number;
  fill?: string;
}) {
  return (
    <polyline
      points={toPoints(from)}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      {...style}
    >
      {animated && (
        <animate
          attributeName="points"
          values={cycle(toPoints(from), toPoints(to))}
          {...LOOP}
        />
      )}
    </polyline>
  );
}

function Dot({
  from,
  to,
  r,
  animated,
  ...style
}: {
  from: Point;
  to: Point;
  r: number;
  animated: boolean;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
}) {
  return (
    <circle cx={round(from[0])} cy={round(from[1])} r={r} {...style}>
      {animated && (
        <>
          <animate
            attributeName="cx"
            values={cycle(round(from[0]), round(to[0]))}
            {...LOOP}
          />
          <animate
            attributeName="cy"
            values={cycle(round(from[1]), round(to[1]))}
            {...LOOP}
          />
        </>
      )}
    </circle>
  );
}

const last = (points: readonly Point[]) => points[points.length - 1];
const shift = ([x, y]: Point, dx: number, dy: number): Point => [
  x + dx,
  y + dy,
];

const ACCENT = "#b7ff3c";
const STEEL = "#8b958c";

function Plate({
  from,
  to,
  animated,
}: {
  from: Point;
  to: Point;
  animated: boolean;
}) {
  return (
    <>
      <Dot
        from={from}
        to={to}
        r={8}
        fill="#1d231e"
        stroke={ACCENT}
        strokeWidth={2.5}
        animated={animated}
      />
      <Dot from={from} to={to} r={1.8} fill={ACCENT} animated={animated} />
    </>
  );
}

function EquipmentLayer({
  figure,
  a,
  b,
  animated,
}: {
  figure: Figure;
  a: Skeleton;
  b: Skeleton;
  animated: boolean;
}) {
  const kind = figure.equipment ?? "none";
  const front = figure.view === "front";
  const hands = a.arms.map((arm, i) => [last(arm), last(b.arms[i])] as const);

  return (
    <>
      {figure.cable &&
        hands.map(([from, to], i) => {
          const [x, y] = figure.cable!;
          const anchor: Point = front && i === 1 && !figure.oneCable ? [120 - x, y] : [x, y];

          return (
            <Line
              key={i}
              from={[anchor, from]}
              to={[anchor, to]}
              stroke={STEEL}
              strokeWidth={1}
              animated={animated}
            />
          );
        })}

      {(kind === "barbell" || kind === "bar") && front && (
        <>
          <Line
            from={[shift(hands[1][0], -9, 0), shift(hands[0][0], 9, 0)]}
            to={[shift(hands[1][1], -9, 0), shift(hands[0][1], 9, 0)]}
            stroke={ACCENT}
            strokeWidth={2.2}
            animated={animated}
          />
          {kind === "barbell" &&
            [9, -9].map((dx, i) => (
              <Line
                key={dx}
                from={[shift(hands[i][0], dx, -7), shift(hands[i][0], dx, 7)]}
                to={[shift(hands[i][1], dx, -7), shift(hands[i][1], dx, 7)]}
                stroke={ACCENT}
                strokeWidth={4}
                animated={animated}
              />
            ))}
        </>
      )}

      {kind === "barbell" && !front && (
        <Plate from={hands[0][0]} to={hands[0][1]} animated={animated} />
      )}
      {kind === "bar" && !front && (
        <Dot
          from={hands[0][0]}
          to={hands[0][1]}
          r={2.5}
          fill={ACCENT}
          animated={animated}
        />
      )}
      {kind === "backBar" && (
        <Plate
          from={shift(a.shoulder, -3, -1)}
          to={shift(b.shoulder, -3, -1)}
          animated={animated}
        />
      )}
      {kind === "hipBar" && (
        <Plate
          from={shift(a.hip, 0, -6)}
          to={shift(b.hip, 0, -6)}
          animated={animated}
        />
      )}
      {kind === "footPad" && (
        <Dot
          from={last(a.legs[0])}
          to={last(b.legs[0])}
          r={4}
          fill="#1d231e"
          stroke={ACCENT}
          strokeWidth={2}
          animated={animated}
        />
      )}

      {kind === "footBall" && (
        <Dot
          from={shift(last(a.legs[0]), 0, 8)}
          to={shift(last(b.legs[0]), 0, 8)}
          r={8}
          fill="#1d231e"
          stroke={ACCENT}
          strokeWidth={2}
          animated={animated}
        />
      )}
      {kind === "footBand" && (
        <Line
          from={[shift(last(a.legs[0]), 0, -6), shift(last(a.legs[1]), 0, -6)]}
          to={[shift(last(b.legs[0]), 0, -6), shift(last(b.legs[1]), 0, -6)]}
          stroke={ACCENT}
          strokeWidth={2.2}
          animated={animated}
        />
      )}
      {kind === "wheel" && (
        <Dot
          from={hands[0][0]}
          to={hands[0][1]}
          r={5}
          fill="#1d231e"
          stroke={ACCENT}
          strokeWidth={2.5}
          animated={animated}
        />
      )}

      {kind === "dumbbell" &&
        hands.map(([from, to], i) => (
          <g key={i}>
            <Line
              from={[shift(from, -5, 0), shift(from, 5, 0)]}
              to={[shift(to, -5, 0), shift(to, 5, 0)]}
              stroke={ACCENT}
              strokeWidth={2}
              animated={animated}
            />
            {[-5, 5].map((dx) => (
              <Line
                key={dx}
                from={[shift(from, dx, -2.5), shift(from, dx, 2.5)]}
                to={[shift(to, dx, -2.5), shift(to, dx, 2.5)]}
                stroke={ACCENT}
                strokeWidth={4}
                animated={animated}
              />
            ))}
          </g>
        ))}

      {kind === "kettlebell" &&
        hands.map(([from, to], i) => (
          <Dot
            key={i}
            from={shift(from, 0, 5)}
            to={shift(to, 0, 5)}
            r={5}
            fill={ACCENT}
            animated={animated}
          />
        ))}
    </>
  );
}

function Body({
  a,
  b,
  animated,
  front,
}: {
  a: Skeleton;
  b: Skeleton;
  animated: boolean;
  front: boolean;
}) {
  const limbs = (
    from: Point[][],
    to: Point[][],
    stroke: string,
    strokeWidth: number,
  ) =>
    from.map((points, i) => (
      <Line
        key={i}
        from={points}
        to={to[i] ?? points}
        stroke={stroke}
        strokeWidth={strokeWidth}
        animated={animated}
      />
    ));

  return (
    <>
      {limbs(a.farLegs, b.farLegs, "#6d766f", 5.5)}
      {limbs(a.farArms, b.farArms, "#6d766f", 4.5)}
      {limbs(a.legs, b.legs, "#c9d0ca", 6)}
      <Line
        from={a.torso}
        to={b.torso}
        stroke="#e7ebe7"
        strokeWidth={front ? 4 : 8.5}
        fill={front ? "#e7ebe7" : "none"}
        animated={animated}
      />
      {limbs(a.arms, b.arms, "#aab3ab", 4.8)}
      <Dot
        from={a.head}
        to={b.head}
        r={5.8}
        fill="#e7ebe7"
        animated={animated}
      />
    </>
  );
}

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * Draws an exercise. Static by default: the finish pose with a faint start
 * pose behind it. `animated` loops between the two.
 */
export function ExerciseFigure({
  figure,
  label,
  animated = false,
  className = "",
}: {
  figure: Figure;
  label: string;
  animated?: boolean;
  className?: string;
}) {
  const reducedMotion = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(MOTION_QUERY).matches,
    () => true,
  );

  const start = buildSkeleton(figure.view, figure.start);
  const finish = buildSkeleton(figure.view, figure.finish);
  const front = figure.view === "front";
  const moving = animated && !reducedMotion;
  const shown = moving ? start : finish;

  return (
    <svg
      viewBox="0 -14 120 112"
      role="img"
      aria-label={label}
      className={className}
    >
      <path
        d="M6 96H114"
        stroke="#2b322c"
        strokeWidth={1.5}
        strokeLinecap="round"
      />
      {figure.props && (
        <path
          d={figure.props}
          stroke="#4a544c"
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      )}
      {!moving && (
        <g opacity={0.16}>
          <Body a={start} b={start} animated={false} front={front} />
        </g>
      )}
      <Body a={shown} b={finish} animated={moving} front={front} />
      <EquipmentLayer figure={figure} a={shown} b={finish} animated={moving} />
    </svg>
  );
}
