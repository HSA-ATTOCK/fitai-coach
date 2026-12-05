import type { MemoryChange, ProposedAction } from "./chat-types";

/** One line of the chat reply. The server sends one JSON object per line. */
export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "done"; text: string; action: ProposedAction | null; memory?: MemoryChange }
  | { type: "error"; error: string };

/**
 * The "text" value of a JSON reply that is still arriving. Only looks at the
 * first property, so the same word inside another value is never shown.
 */
export function partialText(json: string) {
  const match = /^\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)/.exec(
    json,
  );
  if (!match) return "";

  // Half of an emoji is not shown until the other half arrives.
  return (JSON.parse(`"${match[1].replace(/[\u0000-\u001f]/g, " ")}"`) as string).replace(
    /[\ud800-\udbff]$/,
    "",
  );
}

/** Reads a chat reply, calling `onText` as more of the text arrives. */
export async function readChatStream(
  body: ReadableStream<Uint8Array>,
  onText: (text: string) => void,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  for (;;) {
    const { done, value } = await reader.read();
    buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });

    const lines = buffer.split("\n");
    buffer = done ? "" : (lines.pop() ?? "");

    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as ChatEvent;

      if (event.type === "error") throw new Error(event.error);
      if (event.type === "done") return event;
      onText(event.text);
    }

    if (done) {
      throw new Error("The reply was interrupted. Please try again.");
    }
  }
}
