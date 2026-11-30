import { expect, it } from "vitest";

import { parseAiText } from "@/lib/ai-text";

const plain = (value: string) =>
  parseAiText(value).map(
    (line) =>
      (line.bullet ? "• " : "") + line.parts.map((part) => part.text).join(""),
  );

it("turns an inline Markdown list into bullets", () => {
  expect(
    plain("Choose: - **Sedentary:** Sitting. - **Very active:** Hard work."),
  ).toEqual(["Choose:", "• Sedentary: Sitting.", "• Very active: Hard work."]);
});

it("marks bold parts", () => {
  expect(parseAiText("* **A:** b")).toEqual([
    {
      bullet: true,
      parts: [
        { text: "A:", bold: true },
        { text: " b", bold: false },
      ],
    },
  ]);
});

it("drops stray marks and keeps ordinary text", () => {
  expect(plain("## Hi **there\n\n2 - 3 sets, 5 * 5 reps")).toEqual([
    "Hi there",
    "2 - 3 sets, 5 * 5 reps",
  ]);
});
