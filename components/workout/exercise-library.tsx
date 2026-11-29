"use client";

import { useState } from "react";
import { Check, Plus, Search } from "lucide-react";

import { ExerciseFigure } from "@/components/workout/exercise-figure";
import {
  CATEGORIES,
  EXERCISES,
  type CategoryId,
} from "@/lib/workout/exercises";

/** Browse exercises by category or search, and pick them. */
export function ExerciseLibrary({
  category,
  onCategoryChange,
  selected,
  onPick,
}: {
  category: CategoryId;
  onCategoryChange: (category: CategoryId) => void;
  /** Names of exercises already chosen. */
  selected: string[];
  onPick: (name: string) => void;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const chosen = new Set(selected.map((name) => name.toLowerCase()));

  const shown = EXERCISES.filter((exercise) =>
    query
      ? `${exercise.name} ${exercise.muscle} ${exercise.gear}`
          .toLowerCase()
          .includes(query)
      : exercise.category === category,
  );

  const exactMatch = EXERCISES.some(
    (exercise) => exercise.name.toLowerCase() === query,
  );

  return (
    <div className="space-y-4">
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
          placeholder="Search by exercise, muscle or equipment"
          aria-label="Search exercises"
          className="min-h-12 w-full rounded-xl border border-white/10 bg-[#0c0f0d] pl-10 pr-3 text-sm text-white outline-none focus:border-lime-300"
        />
      </div>

      {!query && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === category}
              onClick={() => onCategoryChange(item.id)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-xs font-bold transition ${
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
            <button
              key={exercise.id}
              type="button"
              onClick={() => onPick(exercise.name)}
              disabled={isChosen}
              aria-label={`${isChosen ? "Added" : "Add"} ${exercise.name}`}
              className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition ${
                isChosen
                  ? "border-lime-300/60 bg-lime-300/[0.06]"
                  : "border-white/[0.07] bg-[#0c0f0d] hover:border-lime-300/40"
              }`}
            >
              <div className="relative bg-[#131714] p-2">
                <ExerciseFigure
                  figure={exercise.figure}
                  label={`${exercise.name} illustration`}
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
              </div>

              <div className="p-3">
                <p className="text-sm font-semibold leading-5 text-white">
                  {exercise.name}
                </p>
                <p className="mt-1 text-[11px] text-zinc-400">
                  {exercise.muscle} · {exercise.gear}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
