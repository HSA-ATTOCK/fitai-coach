import { z } from "zod";

export const MEMORY_KINDS = ["injury", "dislike", "like", "schedule", "equipment", "goal", "diet", "other"] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const MEMORY_LABELS: Record<MemoryKind, string> = {
  injury: "Injuries and pain",
  dislike: "Dislikes",
  like: "Likes",
  schedule: "Schedule",
  equipment: "Equipment",
  goal: "Goals",
  diet: "Food and diet",
  other: "Other",
};

export const MEMORY_LIMIT = 60;

export interface Memory {
  id: string;
  kind: MemoryKind;
  text: string;
  source: "chat" | "you";
  created_at?: string;
}

export const memoryItemSchema = z.object({
  kind: z.enum(MEMORY_KINDS),
  text: z
    .string()
    .trim()
    .transform((value) => value.replace(/\s+/g, " "))
    .pipe(z.string().min(2).max(200)),
});

const normal = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\b(i|my|me|the|a|an|is|am|have|has|to|of)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** True when two notes say the same thing. */
export function sameMemory(a: { kind: string; text: string }, b: { kind: string; text: string }) {
  if (a.kind !== b.kind) return false;
  const x = normal(a.text);
  const y = normal(b.text);
  return x === y || (x.length >= 6 && y.includes(x)) || (y.length >= 6 && x.includes(y));
}

/** New notes that are not already remembered, at most `room` of them. */
export function newMemories(existing: { kind: string; text: string }[], proposed: unknown[], room: number) {
  const out: z.infer<typeof memoryItemSchema>[] = [];
  for (const raw of proposed) {
    const parsed = memoryItemSchema.safeParse(raw);
    if (!parsed.success) continue;
    if ([...existing, ...out].some((item) => sameMemory(item, parsed.data))) continue;
    out.push(parsed.data);
  }
  return out.slice(0, Math.max(0, room));
}

/** The remembered notes that the person said are no longer true. */
export function forgotten<T extends { kind: string; text: string }>(existing: T[], gone: unknown[]) {
  const wanted = gone.map((raw) => memoryItemSchema.safeParse(raw)).flatMap((result) => (result.success ? [result.data] : []));
  return existing.filter((item) => wanted.some((target) => sameMemory(item, target)));
}

/** The notes as the AI reads them: grouped, short, and clearly data. */
export function memoryForPrompt(items: { kind: MemoryKind; text: string }[]) {
  if (!items.length) return "Nothing yet.";
  return MEMORY_KINDS.flatMap((kind) => {
    const list = items.filter((item) => item.kind === kind);
    return list.length ? [`${MEMORY_LABELS[kind]}: ${list.map((item) => item.text.replace(/[\r\n]+/g, " ")).join("; ")}`] : [];
  }).join("\n");
}

/** What a workout plan should avoid, from the notes. */
export function planAvoidFromMemory(items: { kind: MemoryKind; text: string }[]) {
  return items
    .filter((item) => item.kind === "injury" || item.kind === "dislike")
    .map((item) => item.text)
    .join("; ")
    .slice(0, 300);
}
