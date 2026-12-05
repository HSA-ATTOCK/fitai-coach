import { z } from "zod";

/** The most pictures taken from one clip. */
export const MAX_FRAMES = 16;
/** Only the first part of a longer clip is checked. */
export const MAX_CLIP_SECONDS = 20;
/** The longest side of each picture, in pixels. */
export const FRAME_SIZE = 480;
/** About 16 pictures of up to ~90 kB each, as base64. */
export const MAX_FRAME_CHARS = 160_000;
export const MAX_BODY_BYTES = 2_800_000;

/**
 * When to take each picture: evenly over the clip (or its first 20 seconds),
 * about 2 a second, skipping the very start and end, which are often the
 * phone being set down or picked up.
 */
export function frameTimes(duration: number, max = MAX_FRAMES) {
  if (!Number.isFinite(duration) || duration <= 0) return [];
  const length = Math.min(duration, MAX_CLIP_SECONDS);
  const margin = Math.min(0.4, length * 0.05);
  const span = length - margin * 2;
  const count = Math.max(1, Math.min(max, Math.round(span * 2)));
  if (count === 1) return [round1(length / 2)];
  return Array.from({ length: count }, (_, index) => round1(margin + (span * index) / (count - 1)));
}

const round1 = (value: number) => Math.round(value * 10) / 10;

export const formRequestSchema = z.object({
  exercise: z.object({
    name: z.string().trim().min(2).max(80),
    cue: z.string().trim().max(300).optional(),
    steps: z.array(z.string().trim().max(300)).max(5).optional(),
  }),
  frames: z
    .array(
      z.object({
        t: z.number().min(0).max(MAX_CLIP_SECONDS + 1),
        jpeg: z.string().min(100).max(MAX_FRAME_CHARS).regex(/^[A-Za-z0-9+/]+={0,2}$/),
      }),
    )
    .min(3)
    .max(MAX_FRAMES),
});

export type FormRequest = z.infer<typeof formRequestSchema>;

export const FORM_RATINGS = ["good", "okay", "needs-work", "unclear"] as const;
export type FormRating = (typeof FORM_RATINGS)[number];

const text = (max: number) => z.string().trim().max(max);

/** The coach's answer, made safe to show. */
export const formAnswerSchema = z.object({
  /** False when the clip does not show this exercise (or any exercise). */
  matches: z.boolean().catch(false),
  /** What the clip seems to show, when it is not the exercise. */
  seen: text(120).catch(""),
  rating: z.enum(FORM_RATINGS).catch("unclear"),
  summary: text(300).catch(""),
  good: z.array(text(200)).max(4).catch([]),
  fixes: z
    .array(
      z.object({
        issue: text(160),
        tip: text(240),
        /** Seconds into the clip where it shows best, if any. */
        at: z.number().min(0).max(MAX_CLIP_SECONDS + 1).nullable().catch(null),
      }),
    )
    .max(4)
    .catch([]),
  /** A warning about something that risks injury, or empty. */
  safety: text(240).catch(""),
  /** How to film it better next time, or empty. */
  filming: text(200).catch(""),
});

export type FormAnswer = z.infer<typeof formAnswerSchema>;

export function parseFormAnswer(raw: string): FormAnswer | null {
  try {
    const parsed = formAnswerSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const answer = parsed.data;
    answer.good = answer.good.filter(Boolean);
    answer.fixes = answer.fixes.filter((fix) => fix.issue && fix.tip);
    return answer;
  } catch {
    return null;
  }
}

/** The JSON shape Gemini is asked for. */
export const formResponseSchema = {
  type: "OBJECT",
  properties: {
    matches: { type: "BOOLEAN" },
    seen: { type: "STRING" },
    rating: { type: "STRING", enum: [...FORM_RATINGS] },
    summary: { type: "STRING" },
    good: { type: "ARRAY", items: { type: "STRING" } },
    fixes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { issue: { type: "STRING" }, tip: { type: "STRING" }, at: { type: "NUMBER", nullable: true } },
        required: ["issue", "tip"],
        propertyOrdering: ["issue", "tip", "at"],
      },
    },
    safety: { type: "STRING" },
    filming: { type: "STRING" },
  },
  required: ["matches", "seen", "rating", "summary", "good", "fixes", "safety", "filming"],
  propertyOrdering: ["matches", "seen", "rating", "summary", "good", "fixes", "safety", "filming"],
};

/** The picture closest to a moment in the clip. */
export function nearestFrame(times: number[], at: number | null) {
  if (at === null || times.length === 0) return -1;
  let best = 0;
  times.forEach((time, index) => {
    if (Math.abs(time - at) < Math.abs(times[best] - at)) best = index;
  });
  return best;
}
