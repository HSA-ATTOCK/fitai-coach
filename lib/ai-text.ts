export interface TextPart {
  text: string;
  bold: boolean;
}

export interface TextLine {
  bullet: boolean;
  parts: TextPart[];
}

/**
 * Splits AI text into lines with bold parts and bullets. Other Markdown marks
 * are removed, so symbols such as ** never reach the user.
 */
export function parseAiText(value: string): TextLine[] {
  return value
    .replace(/\r/g, "")
    // Lists sometimes arrive on one line: "choose: - **A:** x. - **B:** y."
    .replace(/[ \t]+[-*•][ \t]+(?=\*\*)/g, "\n- ")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const bullet = /^[-*•]\s+/.test(line);
      const content = line
        .replace(/^[-*•]\s+/, "")
        .replace(/^#{1,6}\s+/, "");

      const parts = content
        .split(/(\*\*[^*]+\*\*|__[^_]+__)/)
        .filter(Boolean)
        .map((part) => {
          const match = /^(?:\*\*([^*]+)\*\*|__([^_]+)__)$/.exec(part);

          return match
            ? { text: match[1] ?? match[2], bold: true }
            : { text: part.replace(/\*\*|`/g, ""), bold: false };
        });

      return { bullet, parts };
    });
}
