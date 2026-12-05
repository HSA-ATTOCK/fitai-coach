"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Brain, Check, Pencil, Plus, Trash2, X } from "lucide-react";

import { onDataUpdated } from "@/lib/data-events";
import { useUserId } from "@/lib/hooks/use-user-id";
import { MEMORY_KINDS, MEMORY_LABELS, MEMORY_LIMIT, memoryItemSchema, sameMemory, type Memory, type MemoryKind } from "@/lib/memory";
import { createClient } from "@/lib/supabase/client";

const input = "min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base text-white outline-none focus:border-lime-300";

/** Everything the coach remembers. Each note can be changed or deleted. */
export function CoachMemory() {
  const userId = useUserId();
  const [supabase] = useState(() => createClient());
  const [items, setItems] = useState<Memory[] | null>(null);
  const [kind, setKind] = useState<MemoryKind>("injury");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error: loadError } = await supabase
      .from("coach_memory")
      .select("id, kind, text, source, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (loadError) setError("What FitAI remembers could not be loaded.");
    else setItems((data ?? []) as Memory[]);
  }, [supabase, userId]);

  useEffect(() => {
    const timer = window.setTimeout(load, 0);
    const stop = onDataUpdated(load);
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [load]);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!userId || !items) return;
    setError("");
    setNote("");
    const parsed = memoryItemSchema.safeParse({ kind, text });
    if (!parsed.success) {
      setError("Write a short note, from 2 to 200 characters.");
      return;
    }
    if (items.some((item) => sameMemory(item, parsed.data))) {
      setError("FitAI already remembers that.");
      return;
    }
    setBusy(true);
    const { error: saveError } = await supabase.from("coach_memory").insert({ user_id: userId, ...parsed.data, source: "you" });
    setBusy(false);
    if (saveError) {
      setError(saveError.message.includes("up to 60") ? saveError.message : "It could not be saved. Please try again.");
      return;
    }
    setText("");
    setNote("Saved. FitAI will keep it in mind.");
    await load();
  }

  async function saveEdit() {
    if (!editing || !userId) return;
    const current = items?.find((item) => item.id === editing.id);
    const parsed = memoryItemSchema.safeParse({ kind: current?.kind ?? "other", text: editing.text });
    if (!parsed.success) {
      setError("Write a short note, from 2 to 200 characters.");
      return;
    }
    setBusy(true);
    const { error: saveError } = await supabase
      .from("coach_memory")
      .update({ text: parsed.data.text, source: "you", updated_at: new Date().toISOString() })
      .eq("id", editing.id)
      .eq("user_id", userId);
    setBusy(false);
    if (saveError) {
      setError("It could not be changed. Please try again.");
      return;
    }
    setEditing(null);
    setNote("Changed.");
    await load();
  }

  async function remove(item: Memory) {
    if (!userId) return;
    setError("");
    const { error: deleteError } = await supabase.from("coach_memory").delete().eq("id", item.id).eq("user_id", userId);
    if (deleteError) {
      setError("It could not be deleted. Please try again.");
      return;
    }
    setNote(`Forgot “${item.text}”.`);
    setItems((list) => list?.filter((entry) => entry.id !== item.id) ?? null);
  }

  return (
    <section id="coach-memory" aria-labelledby="memory-title" className="scroll-mt-24 rounded-2xl border border-white/5 bg-[#111512] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
          <Brain size={19} aria-hidden="true" />
        </span>
        <div>
          <h2 id="memory-title" className="font-semibold text-white">What FitAI remembers</h2>
          <p className="mt-1 text-sm leading-6 text-zinc-400">
            Notes the coach uses for every answer and plan. It learns them in the
            chat, or you add them here.
          </p>
        </div>
      </div>

      {items === null ? (
        <div className="mt-4 h-16 animate-pulse rounded-xl bg-white/[0.04]" />
      ) : items.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/10 p-4 text-sm text-zinc-400">
          Nothing yet. Tell the coach about injuries, foods you avoid, your
          equipment or when you like to train.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {MEMORY_KINDS.filter((group) => items.some((item) => item.kind === group)).map((group) => (
            <div key={group}>
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">{MEMORY_LABELS[group]}</h3>
              <ul className="mt-1 divide-y divide-white/[0.06]">
                {items
                  .filter((item) => item.kind === group)
                  .map((item) => (
                    <li key={item.id} className="flex items-center gap-2 py-1">
                      {editing?.id === item.id ? (
                        <>
                          <input aria-label="Change note" value={editing.text} maxLength={200} onChange={(event) => setEditing({ ...editing, text: event.target.value })} className={input} />
                          <button type="button" onClick={saveEdit} disabled={busy} aria-label="Save note" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-300 text-zinc-950">
                            <Check size={16} />
                          </button>
                          <button type="button" onClick={() => setEditing(null)} aria-label="Cancel" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-300">
                            <X size={16} />
                          </button>
                        </>
                      ) : (
                        <>
                          <p className="min-w-0 flex-1 text-sm text-zinc-200">
                            {item.text}
                            {item.source === "chat" && <span className="ml-2 text-xs text-zinc-400">from chat</span>}
                          </p>
                          <button type="button" onClick={() => setEditing({ id: item.id, text: item.text })} aria-label={`Change “${item.text}”`} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-white">
                            <Pencil size={15} />
                          </button>
                          <button type="button" onClick={() => remove(item)} aria-label={`Forget “${item.text}”`} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-red-300">
                            <Trash2 size={15} />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {items && items.length < MEMORY_LIMIT && (
        <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
          <label className="sr-only" htmlFor="memory-kind">Kind</label>
          <select id="memory-kind" value={kind} onChange={(event) => setKind(event.target.value as MemoryKind)} className={input}>
            {MEMORY_KINDS.map((value) => <option key={value} value={value}>{MEMORY_LABELS[value]}</option>)}
          </select>
          <label className="sr-only" htmlFor="memory-text">Note</label>
          <input id="memory-text" value={text} maxLength={200} onChange={(event) => setText(event.target.value)} placeholder="e.g. Lower back hurts on deadlifts" className={`${input} placeholder:text-zinc-500`} />
          <button type="submit" disabled={busy || text.trim().length < 2} className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-lime-300 px-4 text-sm font-bold text-zinc-950 disabled:opacity-40">
            <Plus size={16} aria-hidden="true" /> Add
          </button>
        </form>
      )}

      <p role="status" className="mt-2 min-h-5 text-xs text-lime-300">{note}</p>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </section>
  );
}
