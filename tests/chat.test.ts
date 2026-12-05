import { describe, expect, it, vi } from "vitest";

import { buildReply, responseSchema } from "@/lib/chat/reply";
import { partialText, readChatStream } from "@/lib/chat/stream";

describe("partialText", () => {
  const full = JSON.stringify({ text: 'Say "hi"\n\\ ok 💪', actionType: "none" });

  it("never shows broken text, wherever the reply is cut", () => {
    let last = "";
    for (let i = 0; i <= full.length; i++) {
      const text = partialText(full.slice(0, i));
      expect(text.startsWith(last)).toBe(true);
      last = text;
    }
    expect(last).toBe('Say "hi"\n\\ ok 💪');
  });

  it("waits for a split escape", () => {
    expect(partialText('{"text":"a\\')).toBe("a");
    expect(partialText('{"text":"a\\u00')).toBe("a");
    expect(partialText('{"text":"a\\u00e9')).toBe("aé");
  });

  it("ignores text that is not the first property", () => {
    expect(partialText('{"notes":"x","text":"y"')).toBe("");
    expect(partialText("not json")).toBe("");
  });
});

describe("buildReply", () => {
  it("accepts a short reply without unused fields", () => {
    expect(buildReply('{"text":"Hello","actionType":"none"}')).toEqual({
      text: "Hello",
      action: null,
      remember: [],
      forget: [],
    });
  });

  it("adds up the ingredients of a meal", () => {
    const item = { portion: "1", protein: 5, carbs: 10, fat: 2 };
    const { action } = buildReply(
      JSON.stringify({
        text: "Review it.",
        actionType: "food",
        foodName: "Breakfast",
        mealCategory: "Breakfast",
        ingredients: [
          { name: "Egg", calories: 100, ...item },
          { name: "Roti", calories: 120, ...item },
        ],
      }),
    );
    expect(action).toMatchObject({
      kind: "food",
      entry: { calories: 220, protein: 10, category: "Breakfast" },
    });
  });

  it.each([
    "",
    "{",
    '{"text":"","actionType":"none"}',
    '{"text":"x","actionType":"food"}',
    '{"text":"x","actionType":"water"}',
    '{"text":"x","actionType":"weight","weightKg":5}',
    '{"text":"x","actionType":"workout","workoutName":"Gym","minutes":30}',
  ])("rejects %j", (json) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => buildReply(json)).toThrow();
    log.mockRestore();
  });

  it("orders every property, text first", () => {
    expect(responseSchema.propertyOrdering).toEqual(
      Object.keys(responseSchema.properties),
    );
    expect(responseSchema.propertyOrdering[0]).toBe("text");
  });
});

describe("readChatStream", () => {
  const body = (text: string, size = 3) => {
    const bytes = new TextEncoder().encode(text);
    return new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) {
          controller.enqueue(bytes.slice(i, i + size));
        }
        controller.close();
      },
    });
  };
  const line = (value: unknown) => `${JSON.stringify(value)}\n`;

  it("reads pieces that are cut anywhere", async () => {
    const seen: string[] = [];
    const result = await readChatStream(
      body(
        line({ type: "text", text: "é" }) +
          line({ type: "text", text: "é💪" }) +
          line({ type: "done", text: "é💪.", action: null }),
      ),
      (text) => seen.push(text),
    );
    expect(seen).toEqual(["é", "é💪"]);
    expect(result.text).toBe("é💪.");
  });

  it("reports errors and interrupted replies", async () => {
    await expect(
      readChatStream(body(line({ type: "error", error: "No." })), () => {}),
    ).rejects.toThrow("No.");
    await expect(
      readChatStream(body(line({ type: "text", text: "a" })), () => {}),
    ).rejects.toThrow("interrupted");
  });
});
