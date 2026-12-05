import { describe, expect, it } from "vitest";

import { forgotten, memoryForPrompt, newMemories, planAvoidFromMemory, sameMemory } from "@/lib/memory";

const knee = { id: "1", kind: "injury" as const, text: "Left knee hurts on deep squats", source: "chat" as const };
const fish = { id: "2", kind: "dislike" as const, text: "Does not eat fish", source: "you" as const };

describe("sameMemory", () => {
  it("matches the same note written a little differently", () => {
    expect(sameMemory(knee, { kind: "injury", text: "left knee hurts on deep squats." })).toBe(true);
    expect(sameMemory(knee, { kind: "injury", text: "Left knee hurts" })).toBe(true);
  });
  it("keeps different kinds and different facts apart", () => {
    expect(sameMemory(knee, { kind: "dislike", text: "Left knee hurts on deep squats" })).toBe(false);
    expect(sameMemory(knee, { kind: "injury", text: "Right shoulder clicks" })).toBe(false);
  });
});

describe("newMemories", () => {
  it("adds only new, valid notes, within the room left", () => {
    const out = newMemories([knee], [
      { kind: "injury", text: "Left knee hurts on deep squats" },
      { kind: "schedule", text: "Trains before work at 6 am" },
      { kind: "secret", text: "nope" },
      { kind: "other", text: "x" },
      { kind: "equipment", text: "Has two 10 kg dumbbells" },
      { kind: "equipment", text: "Has two 10 kg dumbbells" },
    ], 5);
    expect(out).toEqual([
      { kind: "schedule", text: "Trains before work at 6 am" },
      { kind: "equipment", text: "Has two 10 kg dumbbells" },
    ]);
    expect(newMemories([], [{ kind: "goal", text: "Run 5 km" }, { kind: "goal", text: "Do a pull-up" }], 1)).toHaveLength(1);
    expect(newMemories([], [{ kind: "goal", text: "Run 5 km" }], 0)).toHaveLength(0);
  });
  it("tidies spaces and refuses very long notes", () => {
    expect(newMemories([], [{ kind: "diet", text: "  Vegetarian \n  on Tuesdays " }], 3)[0].text).toBe("Vegetarian on Tuesdays");
    expect(newMemories([], [{ kind: "diet", text: "a".repeat(201) }], 3)).toHaveLength(0);
  });
});

describe("forgotten", () => {
  it("finds the notes that are no longer true", () => {
    expect(forgotten([knee, fish], [{ kind: "injury", text: "left knee hurts on deep squats" }, { kind: "goal", text: "??" }])).toEqual([knee]);
    expect(forgotten([knee], ["junk", null])).toEqual([]);
  });
});

describe("prompts", () => {
  it("groups the notes for the AI and keeps each on one line", () => {
    expect(memoryForPrompt([knee, fish, { kind: "injury", text: "Bad\nback" }])).toBe(
      "Injuries and pain: Left knee hurts on deep squats; Bad back\nDislikes: Does not eat fish",
    );
    expect(memoryForPrompt([])).toBe("Nothing yet.");
  });
  it("turns injuries and dislikes into what a plan must avoid", () => {
    expect(planAvoidFromMemory([knee, fish, { kind: "like", text: "Loves running" }])).toBe("Left knee hurts on deep squats; Does not eat fish");
  });
});
