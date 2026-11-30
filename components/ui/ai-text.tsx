import { parseAiText } from "@/lib/ai-text";

/** Shows AI text with real bold and bullets instead of Markdown symbols. */
export function AiText({ children }: { children: string }) {
  return (
    <span className="block space-y-1.5 break-words">
      {parseAiText(children).map((line, index) => (
        <span key={index} className={line.bullet ? "flex gap-2" : "block"}>
          {line.bullet && <span aria-hidden="true">•</span>}
          <span className="min-w-0">
            {line.parts.map((part, i) =>
              part.bold ? (
                <strong key={i}>{part.text}</strong>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
          </span>
        </span>
      ))}
    </span>
  );
}
