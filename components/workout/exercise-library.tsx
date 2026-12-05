"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Info, Plus, Search } from "lucide-react";

import { ExerciseFigure } from "@/components/workout/exercise-figure";
import { ExerciseGuideDialog } from "@/components/workout/exercise-guide";
import {
  EXERCISES,
  inGroup,
  LIBRARY_GROUPS,
  type GroupId,
  type ExerciseInfo,
} from "@/lib/workout/exercises";

/** Browse exercises by category or search, and pick them. */
export function ExerciseLibrary({
  category,
  onCategoryChange,
  selected,
  onPick,
}: {
  category: GroupId;
  onCategoryChange: (category: GroupId) => void;
  /** Names of exercises already chosen. */
  selected: string[];
  onPick: (name: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [details, setDetails] = useState<ExerciseInfo | null>(null);
  const chipsRef = useRef<HTMLDivElement>(null);

  // Brings the chosen group into view in its row, without moving the page.
  useEffect(() => {
    const row = chipsRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chip) return;

    row.scrollLeft =
      chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
  }, [category]);

  const [gear, setGear] = useState("");
  const query = search.trim().toLowerCase();
  const chosen = new Set(selected.map((name) => name.toLowerCase()));

  const matches = EXERCISES.filter((exercise) =>
    query
      ? `${exercise.name} ${exercise.muscle} ${exercise.gear}`
          .toLowerCase()
          .includes(query)
      : inGroup(exercise, category),
  );
  const gears = [...new Set(matches.map((exercise) => exercise.gear))];
  // A choice that this list does not have is ignored, not forgotten.
  const activeGear = gears.includes(gear) ? gear : "";
  const shown = activeGear
    ? matches.filter((exercise) => exercise.gear === activeGear)
    : matches;

  const exactMatch = EXERCISES.some(
    (exercise) => exercise.name.toLowerCase() === query,
  );

  return (
    <div className="min-w-0 space-y-4">
      <div className="relative">
        <Search
          size={16}
          aria-hidden="true"
          className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
        />
        <input
          type="search"
          value={search}
          maxLength={100}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Exercise, muscle or equipment"
          aria-label="Search exercises"
          className="min-h-12 w-full rounded-xl border border-white/10 bg-[#0c0f0d] pl-10 pr-3 text-sm text-white outline-none focus:border-lime-300"
        />
      </div>

      {!query && (
        <div ref={chipsRef} className="flex gap-2 overflow-x-auto pb-1">
          {LIBRARY_GROUPS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === category}
              onClick={() => onCategoryChange(item.id)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-xs font-bold transition ${
                item.id === category
                  ? "bg-lime-300 text-zinc-950"
                  : "border border-white/10 text-zinc-400 hover:text-white"
              }`}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}

      {gears.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-xs text-zinc-400">
            {shown.length} {shown.length === 1 ? "exercise" : "exercises"}
          </p>
          <label className="flex min-w-0 items-center gap-2 text-xs text-zinc-400">
            Equipment
            <select
              value={activeGear}
              onChange={(event) => setGear(event.target.value)}
              className="min-h-11 min-w-0 rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm text-white outline-none focus:border-lime-300"
            >
              <option value="">All</option>
              {gears.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {query && !exactMatch && (
        <button
          type="button"
          onClick={() => {
            onPick(search.trim());
            setSearch("");
          }}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-lime-300/30 px-4 text-sm font-semibold text-lime-300 hover:bg-lime-300/5"
        >
          <Plus size={16} />
          Add &ldquo;{search.trim()}&rdquo; as your own exercise
        </button>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {shown.map((exercise) => {
          const isChosen = chosen.has(exercise.name.toLowerCase());

          return (
            <div
              key={exercise.id}
              className={`group relative flex flex-col overflow-hidden rounded-2xl border transition [contain-intrinsic-size:auto_230px] [content-visibility:auto] ${
                isChosen
                  ? "border-lime-300/60 bg-lime-300/[0.06]"
                  : "border-white/[0.07] bg-[#0c0f0d] hover:border-lime-300/40"
              }`}
            >
              <button
                type="button"
                onClick={() => onPick(exercise.name)}
                disabled={isChosen}
                className="flex flex-1 flex-col text-left"
              >
                <span className="relative block w-full bg-[#131714] p-2">
                  <ExerciseFigure
                    exercise={exercise}
                    className="w-full"
                  />
                  <span
                    className={`absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full ${
                      isChosen
                        ? "bg-lime-300 text-zinc-950"
                        : "bg-zinc-800 text-zinc-300 group-hover:bg-lime-300 group-hover:text-zinc-950"
                    }`}
                  >
                    {isChosen ? <Check size={15} /> : <Plus size={15} />}
                  </span>
                </span>

                <span className="block p-3">
                  <span className="block text-sm font-semibold leading-5 text-white">
                    <span className="sr-only">
                      {isChosen ? "Added" : "Add"}{" "}
                    </span>
                    {exercise.name}
                  </span>
                  <span className="mt-1 block text-xs text-zinc-400">
                    {exercise.muscle} · {exercise.gear}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDetails(exercise)}
                aria-label={`How to do ${exercise.name}`}
                className="absolute left-1 top-1 flex h-11 w-11 items-center justify-center rounded-full text-zinc-400 hover:text-lime-300"
              >
                <Info size={17} />
              </button>
            </div>
          );
        })}
      </div>

      {details && (
        <ExerciseGuideDialog
          exercise={details}
          onClose={() => setDetails(null)}
          action={
            <button
              type="button"
              disabled={chosen.has(details.name.toLowerCase())}
              onClick={() => {
                onPick(details.name);
                setDetails(null);
              }}
              className="min-h-12 flex-1 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-40"
            >
              {chosen.has(details.name.toLowerCase()) ? "Added" : "Add to workout"}
            </button>
          }
        />
      )}
    </div>
  );
}
