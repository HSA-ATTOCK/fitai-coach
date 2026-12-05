"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";

/** Number input with thumb-sized steppers. Can be cleared while typing. */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  integer = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  integer?: boolean;
}) {
  // Text being typed, or null to show the stored value.
  const [text, setText] = useState<string | null>(null);

  function commit(next: number) {
    const rounded = integer ? Math.round(next) : Math.round(next * 100) / 100;
    onChange(Math.min(max, Math.max(min, rounded)));
  }

  const button =
    "flex h-11 w-9 min-w-7 items-center justify-center text-zinc-400 hover:text-lime-300";

  return (
    <div className="flex min-w-0 items-center rounded-xl border border-white/10 bg-[#151916] focus-within:border-lime-300">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        onClick={() => commit(value - step)}
        className={button}
      >
        <Minus size={14} />
      </button>
      <input
        type="text"
        inputMode={integer ? "numeric" : "decimal"}
        aria-label={label}
        value={text ?? String(value)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => {
          const raw = event.target.value.replace(",", ".");
          setText(raw);
          const parsed = Number(raw);
          if (raw.trim() && Number.isFinite(parsed)) commit(parsed);
        }}
        onBlur={() => setText(null)}
        className="h-11 w-full min-w-9 flex-1 bg-transparent text-center text-base font-bold tabular-nums text-white outline-none"
      />
      <button
        type="button"
        aria-label={`Increase ${label}`}
        onClick={() => commit(value + step)}
        className={button}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}
