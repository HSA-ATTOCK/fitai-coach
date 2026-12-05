"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, ChefHat, LoaderCircle, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";

import { Dialog } from "@/components/ui/dialog";
import { NumberField } from "@/components/workout/number-field";
import { notifyDataUpdated, onDataUpdated } from "@/lib/data-events";
import { useUserId } from "@/lib/hooks/use-user-id";
import { categoryForHour } from "@/lib/meal-photo";
import { sumIngredients } from "@/lib/nutrition";
import {
  ingredientsSchema,
  mealToLog,
  perPortion,
  type SavedMeal,
} from "@/lib/saved-meals";
import { createClient } from "@/lib/supabase/client";
import type { MealCategory, NutritionIngredient } from "@/types/fitness";

const CATEGORIES: MealCategory[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
const capital = (value: string) => (value.charAt(0).toUpperCase() + value.slice(1)) as MealCategory;

/** The person's saved meals and recipes, most used first. */
export function useSavedMeals() {
  const userId = useUserId();
  const [meals, setMeals] = useState<SavedMeal[] | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await createClient()
      .from("saved_meals")
      .select("id, kind, name, meal_type, servings, ingredients, notes, last_used_at, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Saved meals could not be loaded:", error.message);
      setMeals([]);
      return;
    }
    setMeals(
      (data ?? [])
        .map((row) => ({
          ...row,
          servings: Number(row.servings) || 1,
          ingredients: ingredientsSchema.parse(row.ingredients),
        }))
        .sort((a, b) => (b.last_used_at ?? "").localeCompare(a.last_used_at ?? "")) as SavedMeal[],
    );
  }, [userId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    const unsubscribe = onDataUpdated(() => void load());
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [load]);

  return { meals, userId };
}

/** Logs a saved meal now. Returns the new meal's id. */
export async function logSaved(
  saved: SavedMeal,
  userId: string,
  portions = 1,
  category: MealCategory = saved.meal_type ? capital(saved.meal_type) : categoryForHour(new Date().getHours()),
) {
  const supabase = createClient();
  const id = crypto.randomUUID();
  const { error } = await supabase.from("meals").insert({ id, user_id: userId, ...mealToLog(saved, portions, category) });
  if (error) throw new Error(error.message);
  await supabase.from("saved_meals").update({ last_used_at: new Date().toISOString() }).eq("id", saved.id).eq("user_id", userId);
  notifyDataUpdated();
  return id;
}

const kcal = (saved: SavedMeal) => perPortion(saved).calories;

/** Up to four usual meals, each logged with one tap. */
export function QuickMeals() {
  const { meals, userId } = useSavedMeals();
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState("");

  if (!meals?.length || !userId) return null;

  async function log(saved: SavedMeal) {
    setBusy(saved.id);
    setError("");
    try {
      setLast({ id: await logSaved(saved, userId!), name: saved.name });
    } catch {
      setError("That could not be logged. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function undo() {
    if (!last) return;
    await createClient().from("meals").delete().eq("id", last.id).eq("user_id", userId!);
    setLast(null);
    notifyDataUpdated();
  }

  return (
    <div className="mt-4">
      <p className="flex items-center gap-2 text-xs text-zinc-400">
        <BookOpen size={15} className="text-lime-300" aria-hidden="true" /> Usual meals
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {meals.slice(0, 4).map((saved) => (
          <button
            key={saved.id}
            type="button"
            disabled={busy !== null}
            onClick={() => log(saved)}
            aria-label={`Log ${saved.name}, ${kcal(saved)} kcal`}
            className="min-h-11 rounded-xl border border-white/10 bg-[#0c0f0d] px-3 py-2 text-left text-xs transition hover:border-lime-300/40 disabled:opacity-40"
          >
            <span className="line-clamp-1 font-bold text-zinc-200">{saved.name}</span>
            <span className="text-zinc-400">{busy === saved.id ? "Logging…" : `${kcal(saved)} kcal`}</span>
          </button>
        ))}
      </div>
      <p role="status" className="mt-2 min-h-5 text-xs">
        {error ? (
          <span className="text-red-300">{error}</span>
        ) : (
          last && (
            <span className="text-zinc-300">
              Logged {last.name}.{" "}
              <button type="button" onClick={undo} className="font-bold text-lime-300 underline">
                Undo
              </button>
            </span>
          )
        )}
      </p>
    </div>
  );
}

const emptyItem = (): NutritionIngredient => ({ name: "", portion: "", calories: 0, protein: 0, carbs: 0, fat: 0 });

/** Makes or changes a recipe or usual meal. */
function SavedMealEditor({
  initial,
  userId,
  onClose,
}: {
  initial: SavedMeal | null;
  userId: string;
  onClose: () => void;
}) {
  const recipe = !initial || initial.kind === "recipe";
  const [name, setName] = useState(initial?.name ?? "");
  const [servings, setServings] = useState(initial?.servings ?? 4);
  const [list, setList] = useState("");
  const [items, setItems] = useState<NutritionIngredient[]>(initial?.ingredients ?? []);
  const [busy, setBusy] = useState<"ai" | "save" | null>(null);
  const [error, setError] = useState("");

  const totals = sumIngredients(items);
  const portion = sumIngredients(items.map((item) => ({ ...item, calories: item.calories / servings, protein: item.protein / servings, carbs: item.carbs / servings, fat: item.fat / servings })));

  async function estimate() {
    setBusy("ai");
    setError("");
    try {
      const response = await fetch("/api/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients: list }),
      });
      const result = (await response.json().catch(() => null)) as { ingredients?: NutritionIngredient[]; error?: string } | null;
      if (!response.ok || !result?.ingredients) throw new Error(result?.error ?? "The nutrition could not be worked out.");
      setItems([...items, ...result.ingredients]);
      setList("");
    } catch (err) {
      setError(err instanceof TypeError ? "This needs the internet. You can also enter the numbers yourself." : (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function change(index: number, field: keyof NutritionIngredient, value: string) {
    setItems(
      items.map((item, i) =>
        i !== index ? item : field === "name" || field === "portion" ? { ...item, [field]: value } : { ...item, [field]: Math.max(0, Number(value) || 0) },
      ),
    );
  }

  async function save() {
    const clean = items.filter((item) => item.name.trim());
    if (!name.trim()) return setError("Give it a name.");
    if (clean.length === 0) return setError("Add at least one ingredient.");
    setBusy("save");
    setError("");

    const values = {
      name: name.trim().slice(0, 100),
      kind: recipe ? "recipe" : "meal",
      servings: recipe ? servings : 1,
      ingredients: clean.map((item) => ({ ...item, name: item.name.trim(), portion: item.portion.trim() || "1 serving" })),
    };
    const supabase = createClient();
    const { error: saveError } = initial
      ? await supabase.from("saved_meals").update(values).eq("id", initial.id).eq("user_id", userId)
      : await supabase.from("saved_meals").insert({ ...values, user_id: userId });

    if (saveError) {
      setError("It could not be saved. Please try again.");
      setBusy(null);
      return;
    }
    notifyDataUpdated();
    onClose();
  }

  const input = "mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-[#0c0f0d] px-2.5 text-base text-white outline-none focus:border-lime-300/50";

  return (
    <Dialog labelledBy="saved-meal-title" onClose={onClose} locked={busy !== null} startAtTop className="max-w-xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <h2 id="saved-meal-title" className="text-lg font-bold text-white">
          {initial ? `Change ${initial.name}` : "New recipe"}
        </h2>
        <button type="button" onClick={onClose} disabled={busy !== null} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:text-white">
          <X size={18} />
        </button>
      </div>

      <div className="space-y-4">
        <div className={recipe ? "grid grid-cols-[minmax(0,1fr)_9rem] gap-3" : ""}>
          <label className="block text-sm font-semibold text-white">
            Name
            <input value={name} maxLength={100} onChange={(event) => setName(event.target.value)} placeholder="e.g. Chicken biryani" className={input} />
          </label>
          {recipe && (
            <div className="text-sm font-semibold text-white">
              <span className="mb-1 block">Portions it makes</span>
              <NumberField label="Portions it makes" value={servings} min={1} max={100} step={1} integer onChange={setServings} />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-white/[0.07] bg-[#111512] p-3">
          <label className="block text-sm font-semibold text-white">
            Add ingredients, one per line
            <textarea
              value={list}
              onChange={(event) => setList(event.target.value)}
              rows={4}
              maxLength={2000}
              placeholder={"500 g chicken thighs\n2 cups basmati rice\n3 tbsp oil"}
              className={`${input} resize-y py-2 placeholder:text-zinc-500`}
            />
          </label>
          <button
            type="button"
            onClick={estimate}
            disabled={busy !== null || list.trim().length < 2}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-40"
          >
            {busy === "ai" ? <LoaderCircle size={16} className="animate-spin" /> : <Sparkles size={16} aria-hidden="true" />}
            {busy === "ai" ? "Working it out…" : "Work out the nutrition"}
          </button>
        </div>

        {items.length > 0 && (
          <ul className="space-y-2">
            {items.map((item, index) => (
              <li key={index} className="rounded-xl border border-white/[0.07] bg-[#0c0f0d] p-3">
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-xs text-zinc-400">
                    Ingredient
                    <input value={item.name} onChange={(event) => change(index, "name", event.target.value)} className={input} />
                  </label>
                  <label className="w-28 text-xs text-zinc-400">
                    Amount
                    <input value={item.portion} onChange={(event) => change(index, "portion", event.target.value)} className={input} />
                  </label>
                  <button type="button" aria-label={`Remove ${item.name || "ingredient"}`} onClick={() => setItems(items.filter((_, i) => i !== index))} className="flex h-10 w-10 shrink-0 items-center justify-center text-zinc-400 hover:text-red-300">
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {(["calories", "protein", "carbs", "fat"] as const).map((field) => (
                    <label key={field} className="text-xs text-zinc-400">
                      {field === "calories" ? "kcal" : `${field[0].toUpperCase()}${field.slice(1)} g`}
                      <input type="number" min="0" step="any" inputMode="decimal" value={item[field]} onChange={(event) => change(index, field, event.target.value)} className={input} aria-label={`${item.name || "Ingredient"} ${field}`} />
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}

        <button type="button" onClick={() => setItems([...items, emptyItem()])} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 text-sm font-semibold text-zinc-300 hover:text-lime-300">
          <Plus size={16} aria-hidden="true" /> Add an ingredient myself
        </button>

        {items.length > 0 && (
          <div className="rounded-xl border border-lime-300/20 bg-lime-300/[0.05] p-3 text-sm">
            <p className="font-bold text-lime-300">
              {recipe ? `${portion.calories} kcal per portion` : `${totals.calories} kcal`}
            </p>
            <p className="mt-1 text-xs text-zinc-300">
              {recipe ? `Per portion: ${portion.protein} g protein · ${portion.carbs} g carbs · ${portion.fat} g fat. Whole recipe: ${totals.calories} kcal.` : `${totals.protein} g protein · ${totals.carbs} g carbs · ${totals.fat} g fat`}
            </p>
          </div>
        )}

        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

        <button type="button" onClick={save} disabled={busy !== null} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-40">
          {busy === "save" ? "Saving…" : initial ? "Save changes" : "Save recipe"}
        </button>
      </div>
    </Dialog>
  );
}

/** Chooses how much of a recipe, and for which meal. */
function LogRecipe({ saved, userId, onClose, onLogged }: { saved: SavedMeal; userId: string; onClose: () => void; onLogged: (name: string) => void }) {
  const [portions, setPortions] = useState(1);
  const [category, setCategory] = useState<MealCategory>(categoryForHour(new Date().getHours()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const amount = sumIngredients(mealToLog(saved, portions, category).ingredients);

  async function log() {
    setBusy(true);
    try {
      await logSaved(saved, userId, portions, category);
      onLogged(`${saved.name} (${portions} ${portions === 1 ? "portion" : "portions"})`);
      onClose();
    } catch {
      setError("That could not be logged. Please try again.");
      setBusy(false);
    }
  }

  return (
    <Dialog labelledBy="log-recipe-title" onClose={onClose} locked={busy} className="max-w-sm">
      <h2 id="log-recipe-title" className="text-lg font-bold text-white">Log {saved.name}</h2>
      <div className="mt-4 space-y-4">
        <div className="text-sm font-semibold text-white">
          <span className="mb-1 block">Portions you ate</span>
          <NumberField label="Portions you ate" value={portions} min={0.25} max={20} step={0.5} onChange={setPortions} />
        </div>
        <label className="block text-sm font-semibold text-white">
          Meal
          <select value={category} onChange={(event) => setCategory(event.target.value as MealCategory)} className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base text-white">
            {CATEGORIES.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <p className="text-sm text-zinc-300">
          <strong className="text-lime-300">{amount.calories} kcal</strong> · {amount.protein} g protein · {amount.carbs} g carbs · {amount.fat} g fat
        </p>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="min-h-12 rounded-xl border border-white/10 text-sm text-zinc-300">Cancel</button>
          <button type="button" onClick={log} disabled={busy} className="min-h-12 rounded-xl bg-lime-300 text-sm font-bold text-zinc-950">{busy ? "Logging…" : "Log it"}</button>
        </div>
      </div>
    </Dialog>
  );
}

/** Usual meals and recipes, for Food History. */
export function SavedMealsPanel() {
  const { meals, userId } = useSavedMeals();
  const [editing, setEditing] = useState<SavedMeal | "new" | null>(null);
  const [logging, setLogging] = useState<SavedMeal | null>(null);
  const [removing, setRemoving] = useState<SavedMeal | null>(null);
  const [message, setMessage] = useState("");

  async function quickLog(saved: SavedMeal) {
    if (!userId) return;
    try {
      await logSaved(saved, userId);
      setMessage(`Logged ${saved.name}.`);
    } catch {
      setMessage("That could not be logged. Please try again.");
    }
  }

  async function remove() {
    if (!removing || !userId) return;
    await createClient().from("saved_meals").delete().eq("id", removing.id).eq("user_id", userId);
    setRemoving(null);
    notifyDataUpdated();
  }

  return (
    <section aria-labelledby="saved-title" className="rounded-2xl border border-white/[0.07] bg-[#111512] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="saved-title" className="flex items-center gap-2 text-base font-semibold text-white">
            <ChefHat size={18} className="text-lime-300" aria-hidden="true" /> Usual meals and recipes
          </h2>
          <p className="mt-1 text-sm text-zinc-400">Log them again with one tap.</p>
        </div>
        <button type="button" onClick={() => setEditing("new")} disabled={!userId} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-semibold text-zinc-200 hover:border-lime-300/40">
          <Plus size={16} aria-hidden="true" /> New recipe
        </button>
      </div>

      {meals === null ? (
        <div className="mt-4 h-16 animate-pulse rounded-xl bg-white/[0.04]" />
      ) : meals.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-white/10 p-5 text-center text-sm text-zinc-400">
          Press <strong className="text-zinc-200">Save</strong> on a meal below to keep it here, or make a recipe.
        </p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {meals.map((saved) => {
            const one = perPortion(saved);
            return (
              <li key={saved.id} className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#0c0f0d] p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{saved.name}</p>
                  <p className="text-xs text-zinc-400">
                    {saved.kind === "recipe" ? `Recipe · ${saved.servings} portions · ${one.calories} kcal each` : `${one.calories} kcal · ${one.protein} g protein`}
                  </p>
                </div>
                <button type="button" onClick={() => (saved.kind === "recipe" ? setLogging(saved) : quickLog(saved))} className="min-h-11 shrink-0 rounded-xl bg-lime-300 px-3 text-xs font-bold text-zinc-950 hover:bg-lime-200">
                  Log<span className="sr-only"> {saved.name}</span>
                </button>
                <button type="button" aria-label={`Change ${saved.name}`} onClick={() => setEditing(saved)} className="flex h-11 w-9 shrink-0 items-center justify-center text-zinc-400 hover:text-white">
                  <Pencil size={15} />
                </button>
                <button type="button" aria-label={`Delete ${saved.name}`} onClick={() => setRemoving(saved)} className="flex h-11 w-9 shrink-0 items-center justify-center text-zinc-400 hover:text-red-300">
                  <Trash2 size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p role="status" className="mt-2 min-h-5 text-xs text-zinc-300">{message}</p>

      {editing && userId && <SavedMealEditor initial={editing === "new" ? null : editing} userId={userId} onClose={() => setEditing(null)} />}
      {logging && userId && <LogRecipe saved={logging} userId={userId} onClose={() => setLogging(null)} onLogged={(name) => setMessage(`Logged ${name}.`)} />}
      {removing && (
        <Dialog labelledBy="remove-saved-title" onClose={() => setRemoving(null)} className="max-w-sm">
          <h2 id="remove-saved-title" className="text-lg font-semibold">Delete {removing.name}?</h2>
          <p className="mt-2 text-sm text-zinc-400">Meals you already logged with it stay.</p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setRemoving(null)} className="min-h-11 rounded-xl border border-white/10 text-sm">Cancel</button>
            <button type="button" onClick={remove} className="min-h-11 rounded-xl bg-red-400 text-sm font-semibold text-zinc-950">Delete</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
