"use client";

import { memo, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Pause, Play } from "lucide-react";

import {
  blendPose,
  buildBody,
  handsInFront,
  hasMotion,
  motionPath,
  seenFromBehind,
  viewOf,
  type Shape,
} from "@/lib/workout/body";
import type { ExerciseInfo } from "@/lib/workout/exercise-builder";
import {
  buildSkeleton,
  type Figure,
  type Point,
  type Pose,
} from "@/lib/workout/figure";
import { focusOf, type Focus } from "@/lib/workout/muscles";

/** Colors of the pictures. Orange works hardest, amber helps. */
export const FOCUS_COLORS = { main: "#ff5c35", helping: "#ffb84d" };

const ACCENT = "#b7ff3c";
const STEEL = "#8b958c";
const DARK = "#1d231e";
const OUTLINE = "#39423b";

const FILL: Record<Shape["kind"], string> = {
  skin: "#d5dbd5",
  far: "#8a938c",
  shorts: "#3c4d63",
  shoe: "#f4f7f3",
  hair: "#59443a",
  face: "#39423b",
  line: "none",
  main: FOCUS_COLORS.main,
  helping: FOCUS_COLORS.helping,
};

const round = (value: number) => Math.round(value * 10) / 10;
const last = (points: readonly Point[]) => points[points.length - 1];

function Line({
  points,
  ...style
}: {
  points: readonly Point[];
  stroke: string;
  strokeWidth: number;
}) {
  return (
    <polyline
      points={points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ")}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      {...style}
    />
  );
}

function Dot({
  at,
  ...style
}: {
  at: Point;
  r: number;
  fill: string;
  stroke?: string;
  strokeWidth?: number;
}) {
  return <circle cx={round(at[0])} cy={round(at[1])} {...style} />;
}

const shift = ([x, y]: Point, dx: number, dy: number): Point => [
  x + dx,
  y + dy,
];

/** A weight plate, seen from the side. */
function Plate({ at }: { at: Point }) {
  return (
    <>
      {/* See-through, so that the muscles behind it stay visible. */}
      <circle cx={round(at[0])} cy={round(at[1])} r={8.4} fill={DARK} fillOpacity={0.3} stroke={ACCENT} strokeWidth={2.2} />
      <Dot at={at} r={4.8} fill="none" stroke="#4a544c" strokeWidth={1} />
      <Dot at={at} r={2} fill={STEEL} />
    </>
  );
}

function Equipment({ figure, pose }: { figure: Figure; pose: Pose }) {
  const kind = figure.equipment ?? "none";
  const front = figure.view === "front";
  const s = buildSkeleton(figure.view, pose);
  const hands = s.arms.map(last);

  return (
    <>
      {figure.cable &&
        hands.map((hand, i) => {
          const [x, y] = figure.cable!;
          const anchor: Point =
            front && i === 1 && !figure.oneCable ? [120 - x, y] : [x, y];

          return (
            <g key={i}>
              <Line points={[anchor, hand]} stroke="#b9c2ba" strokeWidth={0.9} />
              <Dot at={anchor} r={2.2} fill={DARK} stroke={STEEL} strokeWidth={1.2} />
              {kind === "none" && <Dot at={hand} r={2.4} fill={ACCENT} />}
            </g>
          );
        })}

      {(kind === "barbell" || kind === "bar") && front && (
        <>
          <Line
            points={[shift(hands[1], kind === "barbell" ? -14 : -9, 0), shift(hands[0], kind === "barbell" ? 14 : 9, 0)]}
            stroke="#c3ccc4"
            strokeWidth={1.9}
          />
          {kind === "barbell" &&
            [1, -1].map((side, i) =>
              [9, 12].map((dx) => (
                <Line
                  key={`${side}${dx}`}
                  points={[
                    shift(hands[i], dx * side, dx === 9 ? -8 : -5.5),
                    shift(hands[i], dx * side, dx === 9 ? 8 : 5.5),
                  ]}
                  stroke={dx === 9 ? ACCENT : STEEL}
                  strokeWidth={2.6}
                />
              )),
            )}
        </>
      )}

      {kind === "barbell" && !front && <Plate at={hands[0]} />}
      {kind === "bar" && !front && (
        <Dot at={hands[0]} r={2.6} fill={ACCENT} stroke={DARK} strokeWidth={0.8} />
      )}
      {kind === "backBar" && <Plate at={shift(s.shoulder, -3, -1)} />}
      {kind === "hipBar" && <Plate at={shift(s.hip, 0, -6)} />}
      {kind === "footPad" && (
        <Dot at={last(s.legs[0])} r={4} fill={DARK} stroke={ACCENT} strokeWidth={2} />
      )}
      {kind === "footBall" && (
        <Dot at={shift(last(s.legs[0]), 0, 8)} r={8} fill={DARK} stroke={ACCENT} strokeWidth={2} />
      )}
      {kind === "footBand" && (
        <Line
          points={[shift(last(s.legs[0]), 0, -6), shift(last(s.legs[1]), 0, -6)]}
          stroke={ACCENT}
          strokeWidth={2.2}
        />
      )}
      {kind === "wheel" && (
        <>
          <Dot at={hands[0]} r={5.5} fill={DARK} stroke={ACCENT} strokeWidth={2.4} />
          <Dot at={hands[0]} r={1.6} fill={STEEL} />
        </>
      )}

      {kind === "dumbbell" &&
        hands.map((hand, i) => (
          <g key={i}>
            <Line points={[shift(hand, -4, 0), shift(hand, 4, 0)]} stroke="#c3ccc4" strokeWidth={2} />
            {[-5.4, 5.4].map((dx) => (
              <rect
                key={dx}
                x={round(hand[0] + dx - 2.1)}
                y={round(hand[1] - 4.2)}
                width={4.2}
                height={8.4}
                rx={1.3}
                fill={ACCENT}
                stroke={DARK}
                strokeWidth={0.8}
              />
            ))}
          </g>
        ))}

      {kind === "kettlebell" &&
        hands.map((hand, i) => (
          <g key={i}>
            <Dot at={shift(hand, 0, 1)} r={2.8} fill="none" stroke={ACCENT} strokeWidth={1.6} />
            <Dot at={shift(hand, 0, 6.5)} r={5.2} fill={ACCENT} stroke={DARK} strokeWidth={0.8} />
          </g>
        ))}
    </>
  );
}

function Shapes({ shapes }: { shapes: Shape[] }) {
  return shapes.map(({ d, kind }, i) => (
    <path
      key={i}
      d={d}
      fill={FILL[kind]}
      stroke={kind === "main" || kind === "helping" ? "#7a2a14" : OUTLINE}
      strokeWidth={kind === "line" ? 0.6 : kind === "main" || kind === "helping" ? 0.35 : 0.55}
      strokeLinejoin="round"
    />
  ));
}

/** An arrow along the way that the hands, feet or hips move. */
function Arrow({ points }: { points: Point[] }) {
  const end = last(points);
  const before = points[points.length - 2];
  const angle = Math.atan2(end[1] - before[1], end[0] - before[0]);
  const wing = (turn: number): Point => [
    end[0] - Math.cos(angle + turn) * 5,
    end[1] - Math.sin(angle + turn) * 5,
  ];

  return (
    <g opacity={0.95}>
      <polyline
        points={points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ")}
        fill="none"
        stroke={ACCENT}
        strokeWidth={1.5}
        strokeDasharray="3 2.4"
        strokeLinecap="round"
      />
      <Line points={[wing(0.5), end, wing(-0.5)]} stroke={ACCENT} strokeWidth={1.8} />
    </g>
  );
}

function Frame({
  figure,
  pose,
  focus,
  ghost,
  arrow,
}: {
  figure: Figure;
  pose: Pose;
  focus?: Focus;
  /** Shows faintly where the movement starts. */
  ghost?: boolean;
  arrow?: boolean;
}) {
  const path = useMemo(() => (arrow ? motionPath(figure) : null), [arrow, figure]);
  const shapes = buildBody(figure, pose, focus);
  const behind = seenFromBehind(figure, focus) && handsInFront(pose);
  const equipment = <Equipment figure={figure} pose={pose} />;

  return (
    <>
      <ellipse cx={round(pose.hip[0])} cy={96.5} rx={30} ry={1.8} fill="#000" opacity={0.35} />
      <path d="M4 96H116" stroke="#3a433b" strokeWidth={1.5} strokeLinecap="round" />
      {figure.props && (
        <>
          <path d={figure.props} stroke={DARK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d={figure.props} stroke="#5f6b61" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      )}
      {ghost && hasMotion(figure) && (
        <g opacity={0.2}>
          <Shapes shapes={buildBody(figure, figure.start)} />
        </g>
      )}
      {behind && equipment}
      <Shapes shapes={shapes} />
      {!behind && equipment}
      {path && <Arrow points={path} />}
    </>
  );
}

/** A still picture: the finish, or with `at` the start, with focus areas. */
export const ExerciseFigure = memo(function ExerciseFigure({
  exercise,
  label = "",
  at = "both",
  className = "",
}: {
  exercise: ExerciseInfo;
  label?: string;
  at?: "start" | "finish" | "both";
  className?: string;
}) {
  const { figure } = exercise;
  const focus = focusOf(exercise);

  return (
    <svg
      viewBox={viewOf(figure)}
      // Without a label it only decorates the text beside it.
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      className={className}
    >
      <Frame
        figure={figure}
        pose={at === "start" ? figure.start : figure.finish}
        focus={focus}
        ghost={at === "both"}
        arrow={at === "both"}
      />
    </svg>
  );
});

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia(MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// Seconds: rest at the start, move, rest at the finish, move back.
const REST = 0.6;
const MOVE = 1.3;
const CYCLE = 2 * (REST + MOVE);
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

function progress(seconds: number) {
  const t = seconds % CYCLE;
  if (t < REST) return 0;
  if (t < REST + MOVE) return ease((t - REST) / MOVE);
  if (t < 2 * REST + MOVE) return 1;
  return ease(1 - (t - 2 * REST - MOVE) / MOVE);
}

/** A moving demonstration that can be paused. */
export function ExerciseDemo({
  exercise,
  label,
  className = "",
}: {
  exercise: ExerciseInfo;
  label: string;
  className?: string;
}) {
  const { figure } = exercise;
  const focus = useMemo(() => focusOf(exercise), [exercise]);
  const moves = useMemo(() => hasMotion(figure), [figure]);
  const reduced = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(MOTION_QUERY).matches,
    () => true,
  );
  // null follows the device's setting.
  const [choice, setChoice] = useState<boolean | null>(null);
  const playing = moves && (choice ?? !reduced);
  const [t, setT] = useState(1);
  const [back, setBack] = useState(false);

  useEffect(() => {
    if (!playing) return;

    let frame = 0;
    let shown = 0;
    let first: number | null = null;

    const tick = (now: number) => {
      first ??= now;
      // Thirty pictures a second are smooth and save battery.
      if (now - shown > 32) {
        shown = now;
        const seconds = (now - first) / 1000;
        setT(progress(seconds));
        setBack(seconds % CYCLE >= 2 * REST + MOVE);
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const phase = !moves
    ? "Hold this position"
    : t < 0.02
      ? "Start"
      : t > 0.98
        ? "Finish"
        : back
          ? "Slowly back"
          : "Move";

  return (
    <div className="relative">
      <svg viewBox={viewOf(figure)} role="img" aria-label={label} className={className}>
        <Frame
          figure={figure}
          pose={moves ? blendPose(figure.start, figure.finish, t, figure.view) : figure.finish}
          focus={focus}
          arrow={moves}
        />
      </svg>
      <span
        aria-hidden="true"
        className="absolute left-1 top-1 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white"
      >
        {phase}
      </span>
      {moves && (
        <button
          type="button"
          aria-label={playing ? "Pause the demo" : "Play the demo"}
          onClick={() => setChoice(!playing)}
          className="absolute right-1 top-1 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white hover:text-lime-300"
        >
          {playing ? <Pause size={17} /> : <Play size={17} />}
        </button>
      )}
    </div>
  );
}

const STAND: Pose = { hip: [60, 55], hand: [6, 25], foot: [7, 92] };

/** The body from the front and the back with the areas that work. */
export function FocusMap({ focus, className = "" }: { focus: Focus; className?: string }) {
  const figure: Figure = { view: "front", start: STAND, finish: STAND };

  return (
    <svg viewBox="0 0 120 104" aria-hidden="true" className={className}>
      {[false, true].map((back) => (
        <g key={String(back)} transform={`translate(${back ? 30 : -30} 0)`}>
          <Shapes shapes={buildBody(figure, STAND, focus, back)} />
          <text x={60} y={103} textAnchor="middle" fontSize={5.5} fill="#a8b0a9">
            {back ? "Back" : "Front"}
          </text>
        </g>
      ))}
    </svg>
  );
}
