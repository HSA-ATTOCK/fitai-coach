"use client";

import { useState } from "react";
import Link from "next/link";
import { Brain } from "lucide-react";

import type { MemoryChange } from "@/lib/chat/chat-types";
import { notifyDataUpdated } from "@/lib/data-events";
import { createClient } from "@/lib/supabase/client";

/** Shows what the coach just remembered or forgot, with a way to undo it. */
export function MemoryNote({ change }: { change: MemoryChange }) {
  const [undone, setUndone] = useState<string[]>([]);
  const [error, setError] = useState("");
  const added = change.added.filter((item) => !undone.includes(item.id));

  async function undo(id: string) {
    setError("");
    const { error: deleteError } = await createClient().from("coach_memory").delete().eq("id", id);
    if (deleteError) {
      setError("It could not be removed. Try again in Profile.");
      return;
    }
    setUndone((list) => [...list, id]);
    notifyDataUpdated();
  }

  if (!added.length && !change.removed.length && !undone.length) return null;

  return (
    <div className="mt-2 space-y-1 border-t border-white/[0.06] pt-2 text-xs text-zinc-400">
      {added.map((item) => (
        <p key={item.id} className="flex flex-wrap items-center gap-x-2">
          <Brain size={13} className="shrink-0 text-lime-300" aria-hidden="true" />
          <span>
            Remembered: <span className="text-zinc-200">{item.text}</span>
          </span>
          <button type="button" onClick={() => undo(item.id)} className="min-h-11 font-semibold text-lime-300 underline underline-offset-2">
            Undo<span className="sr-only"> remembering {item.text}</span>
          </button>
        </p>
      ))}
      {change.removed.map((item) => (
        <p key={item.text} className="flex items-center gap-2">
          <Brain size={13} className="shrink-0 text-zinc-400" aria-hidden="true" />
          <span>
            Forgot: <span className="text-zinc-300 line-through">{item.text}</span>
          </span>
        </p>
      ))}
      {undone.length > 0 && <p role="status">Not remembered.</p>}
      {error && <p role="alert" className="text-red-300">{error}</p>}
      <Link href="/profile#coach-memory" className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-white">
        See everything FitAI remembers
      </Link>
    </div>
  );
}
