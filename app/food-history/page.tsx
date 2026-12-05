
"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Bookmark,
  Camera,
  Search,
  Trash2,
  Utensils,
  CalendarDays,
  Pencil,
  X,
  ChevronDown,
  Plus,
  Repeat2,
  ScanBarcode,
} from "lucide-react";

import { BarcodeScanner } from "@/components/food/barcode-scanner";
import { MealPhotoDialog } from "@/components/food/meal-photo";
import { SavedMealsPanel } from "@/components/food/saved-meals";
import { savedFromMeal } from "@/lib/saved-meals";
import { Dialog } from "@/components/ui/dialog";
import { notifyDataUpdated, onDataUpdated } from "@/lib/data-events";
import { useToday } from "@/lib/hooks/use-today";
import { EXTRA_NUTRIENTS, sumExtras } from "@/lib/meal-photo";
import { sumIngredients } from "@/lib/nutrition";
import { createClient } from "@/lib/supabase/client";
import type {
  FoodEntry,
  MealCategory,
  NutritionIngredient,
} from "@/types/fitness";
import {
  Card,
  EmptyState,
  PrimaryButton,
  SectionTitle,
} from "@/components/ui/primitives";

const categories = [
  "All meals",
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snack",
] as const;

const mealCategories: MealCategory[] = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snack",
];

// datetime-local inputs use local time without a zone.
function toLocalInput(value: string) {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export default function FoodHistoryPage() {
  const [supabase] = useState(() => createClient());

  const [foodEntries, setFoodEntries] = useState<FoodEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [category, setCategory] =
    useState<(typeof categories)[number]>("All meals");
    type DateRange = 1 | 7 | 30 | 90;

const [dateRange, setDateRange] = useState<DateRange>(30);

const today = useToday();

  const [photoOpen, setPhotoOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  // The app icon's "Meal photo" shortcut.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("photo") !== "1") return;

    const timer = window.setTimeout(() => {
      window.history.replaceState(null, "", window.location.pathname);
      setPhotoOpen(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const [confirmId, setConfirmId] = useState<string | null>(null);
const [editingEntry, setEditingEntry] = useState<FoodEntry | null>(null);
const [expandedMealId, setExpandedMealId] = useState<string | null>(null);

  // Load meals from Supabase
  useEffect(() => {
    async function loadMeals() {
      setIsLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError?.name === "AuthSessionMissingError") return; // Signing out.

      if (authError || !user) {
        setError("Unable to verify your account. Please log in again.");
        setIsLoading(false);
        return;
      }

      // The longest range shown is 90 days.
      const since = new Date();
      since.setHours(0, 0, 0, 0);
      since.setDate(since.getDate() - 89);

      const { data, error: mealsError } = await supabase
        .from("meals")
        .select(
  "id, meal_type, description, calories, protein_g, carbs_g, fat_g, logged_at, ingredients"
)
        .eq("user_id", user.id)
        .gte("logged_at", since.toISOString())
        .order("logged_at", { ascending: false });

      if (mealsError) {
        setError(mealsError.message);
        setIsLoading(false);
        return;
      }

      const meals: FoodEntry[] = (data ?? []).map((meal) => ({
  id: meal.id,
  name: meal.description,
  category: (meal.meal_type.charAt(0).toUpperCase() +
    meal.meal_type.slice(1)) as MealCategory,
  date: meal.logged_at,
  calories: Number(meal.calories),
  protein: Number(meal.protein_g),
  carbs: Number(meal.carbs_g),
  fat: Number(meal.fat_g),
  ingredients: Array.isArray(meal.ingredients)
    ? (meal.ingredients as unknown as NutritionIngredient[])
    : [],
}));

      setFoodEntries(meals);
      setIsLoading(false);
    }

    loadMeals();

    return onDataUpdated(loadMeals);
  }, [supabase]);

  // Date range filtering
const startDate = useMemo(() => {
  if (!today) return null;

  const date = new Date(today);
  date.setDate(date.getDate() - (dateRange - 1));

  return date;
}, [today, dateRange]);

const endDate = useMemo(() => {
  if (!today) return null;

  const date = new Date(today);
  date.setHours(23, 59, 59, 999);

  return date;
}, [today]);

// Search, category and date filtering
const filtered = useMemo(
  () =>
    foodEntries.filter((entry) => {
      if (!startDate || !endDate) return false;

      const timestamp = new Date(entry.date).getTime();

      const matchesDate =
        Number.isFinite(timestamp) &&
        timestamp >= startDate.getTime() &&
        timestamp <= endDate.getTime();

      const matchesSearch = entry.name
        .toLowerCase()
        .includes(search.trim().toLowerCase());

      const matchesCategory =
        category === "All meals" || entry.category === category;

      return matchesDate && matchesSearch && matchesCategory;
    }),
  [foodEntries, search, category, startDate, endDate],
);

  // Calculate nutrition totals
  const totals = filtered.reduce(
    (total, entry) => ({
      calories: total.calories + entry.calories,
      protein: total.protein + entry.protein,
      carbs: total.carbs + entry.carbs,
      fat: total.fat + entry.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );

  // Change the ingredients of the meal being edited and recalculate its totals.
  function setEditingIngredients(ingredients: NutritionIngredient[]) {
    if (!editingEntry) return;

    setEditingEntry({
      ...editingEntry,
      ingredients,
      // With no ingredients left, keep the totals and let the user type them.
      ...(ingredients.length > 0 ? sumIngredients(ingredients) : {}),
    });
  }

  const [savedNote, setSavedNote] = useState("");

  // Keeps a meal under "Usual meals" to log it again with one tap.
  async function saveAsUsual(entry: FoodEntry) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { error: saveError } = await supabase
      .from("saved_meals")
      .insert({ ...savedFromMeal(entry), user_id: user.id });
    setSavedNote(
      saveError
        ? "That meal could not be saved. Please try again."
        : `Saved ${entry.name} to Usual meals.`,
    );
    if (!saveError) notifyDataUpdated();
  }

  // Open a copy of a meal, dated now, ready to save.
  function logAgain(entry: FoodEntry) {
    setEditingEntry({ ...entry, id: "", date: new Date().toISOString() });
  }

  // Update an existing meal
  async function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingEntry || !editingEntry.name.trim()) {
      return;
    }

    const numbers = [
      editingEntry.calories,
      editingEntry.protein,
      editingEntry.carbs,
      editingEntry.fat,
    ];

    if (
      numbers.some(
        (value) => !Number.isFinite(value) || value < 0,
      )
    ) {
      setError("Nutrition values must be valid non-negative numbers.");
      return;
    }

    setIsSaving(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please log in again.");
      setIsSaving(false);
      return;
    }

    const values = {
      description: editingEntry.name.trim(),
      meal_type: editingEntry.category.toLowerCase(),
      calories: Math.round(editingEntry.calories),
      protein_g: editingEntry.protein,
      carbs_g: editingEntry.carbs,
      fat_g: editingEntry.fat,
      ingredients: editingEntry.ingredients ?? [],
      logged_at: editingEntry.date,
    };

    const { error: updateError } = editingEntry.id
      ? await supabase
          .from("meals")
          .update(values)
          .eq("id", editingEntry.id)
          .eq("user_id", user.id)
      : await supabase.from("meals").insert({
          ...values,
          user_id: user.id,
        });

    if (updateError) {
      setError(updateError.message);
      setIsSaving(false);
      return;
    }

    // Reloads this list and any other view of today's meals.
    notifyDataUpdated();
    setEditingEntry(null);
    setIsSaving(false);
  }

  // Delete a meal
  async function handleDeleteMeal() {
    if (!confirmId || isDeleting) return;

    setIsDeleting(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please log in again.");
      setConfirmId(null);
      setIsDeleting(false);
      return;
    }

    const { error: deleteError } = await supabase
      .from("meals")
      .delete()
      .eq("id", confirmId)
      .eq("user_id", user.id);

    if (deleteError) {
      setError(deleteError.message);
      setIsDeleting(false);
      setConfirmId(null);
      return;
    }

    notifyDataUpdated();

    setConfirmId(null);
    setIsDeleting(false);
  }

  const editingIngredients = editingEntry?.ingredients ?? [];

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-lime-300">
            Nutrition journal
          </p>
          <h1 className="mt-2 text-3xl font-bold">Food History</h1>
          <p className="mt-2 text-sm text-zinc-400">
            Review and manage your saved meals and nutrition information.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex">
        <PrimaryButton onClick={() => setPhotoOpen(true)}>
          <Camera size={16} /> Meal photo
        </PrimaryButton>
        <PrimaryButton
          className="border border-lime-300/30 bg-lime-300/[0.08]! text-lime-300! hover:bg-lime-300/[0.14]!"
          onClick={() => setScanOpen(true)}
        >
          <ScanBarcode size={16} /> Scan barcode
        </PrimaryButton>
        <PrimaryButton
          className="col-span-2 border border-white/10 bg-transparent! text-zinc-200! hover:border-lime-300/40"
          onClick={() =>
            setEditingEntry({
              id: "",
              name: "",
              category: "Lunch",
              date: new Date().toISOString(),
              calories: 0,
              protein: 0,
              carbs: 0,
              fat: 0,
            })
          }
        >
          <Plus size={16} /> Add meal
        </PrimaryButton>
        </div>
      </div>

      <SavedMealsPanel />

      <p role="status" className="-mt-3 min-h-5 text-xs text-lime-300">
        {savedNote}
      </p>

      {/* Nutrition totals */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ["Calories", totals.calories.toLocaleString(), "kcal"],
          ["Protein", Math.round(totals.protein * 10) / 10, "g"],
          ["Carbs", Math.round(totals.carbs * 10) / 10, "g"],
          ["Fat", Math.round(totals.fat * 10) / 10, "g"],
        ].map(([label, value, unit]) => (
          <Card key={label} className="p-4">
            <p className="text-xs text-zinc-400">{label}</p>
            <p className="mt-2 text-2xl font-bold">
              {value}
              <span className="ml-1 text-xs font-normal text-zinc-400">
                {unit}
              </span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              In the list below
            </p>
          </Card>
        ))}
      </div>

      {/* Meals */}
      <Card className="p-4 sm:p-5">
        <SectionTitle
  title="Your meals"
  subtitle="Search and filter your saved meals."
/>

{/* Date range filters */}
<div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap">
  {(
    [
      { days: 1, label: "Today" },
      { days: 7, label: "7 Days" },
      { days: 30, label: "30 Days" },
      { days: 90, label: "90 Days" },
    ] as const
  ).map(({ days, label }) => (
    <button
      key={days}
      type="button"
      onClick={() => setDateRange(days)}
      aria-pressed={dateRange === days}
      className={`min-h-11 rounded-xl px-1 text-xs font-bold sm:px-4 transition-colors ${
        dateRange === days
          ? "bg-lime-300 text-zinc-950"
          : "border border-white/10 bg-zinc-900 text-zinc-400 hover:text-white"
      }`}
    >
      {label}
    </button>
  ))}
</div>

<p className="my-3 text-xs text-zinc-400">
  Showing {filtered.length} matching{" "}
  {filtered.length === 1 ? "meal" : "meals"}
</p>

<div className="flex flex-col gap-3 lg:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Search meals</span>
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search food or meal…"
              className="min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] pl-10 pr-3 text-sm outline-none focus:border-lime-300/50"
            />
          </label>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={`min-h-11 shrink-0 rounded-xl px-3 text-xs font-medium ${
                  category === item
                    ? "bg-lime-300 text-zinc-950"
                    : "border border-white/10 bg-zinc-900 text-zinc-400 hover:text-white"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {isLoading && (
            <p className="py-8 text-center text-sm text-zinc-400">
              Loading your meals...
            </p>
          )}

          {!isLoading &&
  filtered.map((entry) => {
    const isExpanded = expandedMealId === entry.id;
    const ingredients = entry.ingredients ?? [];
    const extras = sumExtras(ingredients);

    return (
      <div key={entry.id} className="space-y-2">
        {/* Main meal card */}
        <div className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-[#0d100e] p-4 sm:flex-row sm:items-center">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
            <Utensils size={20} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{entry.name}</h3>

              <span className="rounded-full bg-zinc-800 px-2 py-1 text-xs text-zinc-400">
                {entry.category}
              </span>
            </div>

            <p className="mt-1 flex items-center gap-1 text-xs text-zinc-400">
              <CalendarDays size={12} />
              {new Date(entry.date).toLocaleString([], {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
              <span>
                <strong className="text-white">{entry.calories}</strong> kcal
              </span>

              <span>
                <strong className="text-white">{entry.protein}g</strong>{" "}
                protein
              </span>

              <span>
                <strong className="text-white">{entry.carbs}g</strong> carbs
              </span>

              <span>
                <strong className="text-white">{entry.fat}g</strong> fat
              </span>
            </div>
          </div>

          {/* Meal actions */}
          <div className="grid w-full shrink-0 grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:self-center">
            <button
              type="button"
              onClick={() =>
                setExpandedMealId(isExpanded ? null : entry.id)
              }
              aria-expanded={isExpanded}
              aria-label={`Ingredients of ${entry.name}`}
              className="col-span-2 flex min-h-11 items-center sm:col-span-1 justify-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-zinc-400 transition hover:border-lime-300/30 hover:text-lime-300"
            >
              Ingredients
              <ChevronDown
                size={14}
                className={`transition-transform ${
                  isExpanded ? "rotate-180" : ""
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => saveAsUsual(entry)}
              aria-label={`Save ${entry.name} as a usual meal`}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-zinc-400 transition hover:border-lime-300/30 hover:text-lime-300"
            >
              <Bookmark size={14} />
              Save
            </button>

            <button
              type="button"
              onClick={() => logAgain(entry)}
              aria-label={`Again: log ${entry.name}`}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-zinc-400 transition hover:border-lime-300/30 hover:text-lime-300"
            >
              <Repeat2 size={14} />
              Again
            </button>

            <button
              type="button"
              onClick={() => setEditingEntry({ ...entry })}
              aria-label={`Edit ${entry.name}`}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-zinc-400 transition hover:border-lime-300/30 hover:text-lime-300"
            >
              <Pencil size={14} />
              Edit
            </button>

            <button
              type="button"
              onClick={() => setConfirmId(entry.id)}
              aria-label={`Remove ${entry.name}`}
              className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-zinc-400 transition hover:border-red-400/30 hover:text-red-300"
            >
              <Trash2 size={14} />
              Remove
            </button>
          </div>
        </div>

        {/* Expanded ingredient details */}
        {isExpanded && (
          <div className="rounded-xl border border-lime-300/15 bg-[#101510] p-4 sm:p-5">
            <h4 className="mb-4 text-sm font-semibold text-lime-300">
              Ingredient breakdown
            </h4>

            {ingredients.length > 0 ? (
              <div className="space-y-3">
                {ingredients.map((ingredient, index) => (
                  <div
                    key={`${entry.id}-ingredient-${index}`}
                    className="rounded-lg border border-white/[0.06] bg-[#0c0f0d] p-3"
                  >
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-sm font-semibold text-white">
                        {ingredient.name}
                      </p>

                      <span className="text-xs text-zinc-400">
                        {ingredient.portion}
                        {ingredient.grams ? ` · ${ingredient.grams} g` : ""}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <p className="text-xs text-zinc-400">Calories</p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {ingredient.calories} kcal
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-zinc-400">Protein</p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {ingredient.protein}g
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-zinc-400">Carbs</p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {ingredient.carbs}g
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-zinc-400">Fat</p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {ingredient.fat}g
                        </p>
                      </div>

                      {EXTRA_NUTRIENTS.map(({ field, label, unit }) =>
                        ingredient[field] === undefined ? null : (
                          <div key={field}>
                            <p className="text-xs text-zinc-400">{label}</p>
                            <p className="mt-1 text-sm font-semibold text-white">
                              {ingredient[field]}
                              {unit}
                            </p>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                ))}

                {extras.length > 0 && (
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
                    Whole meal:
                    {extras.map(({ field, label, unit, value }) => (
                      <span key={field}>
                        <strong className="text-white">
                          {value.toLocaleString()}
                          {unit}
                        </strong>{" "}
                        {label.toLowerCase()}
                      </span>
                    ))}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-zinc-400">
                Ingredient details aren&apos;t available for this meal. Meals
saved before ingredient tracking was enabled won&apos;t have
individual ingredient information.
              </p>
            )}
          </div>
        )}
      </div>
    );
  })}

          {!isLoading && filtered.length === 0 && (
            <EmptyState
              title="No meals found"
              description="Try another search or category, or reset your filters."
              action={
                <PrimaryButton
                  onClick={() => {
  setSearch("");
  setCategory("All meals");
  setDateRange(30);
}}
                >
                  Reset filters
                </PrimaryButton>
              }
            />
          )}
        </div>
      </Card>

      {photoOpen && <MealPhotoDialog onClose={() => setPhotoOpen(false)} />}
      {scanOpen && <BarcodeScanner onClose={() => setScanOpen(false)} onSaved={(name, calories) => setSavedNote(`Saved ${name} (${calories} kcal).`)} />}

      {/* Edit meal modal */}
      {editingEntry && (
        <Dialog
          labelledBy="edit-meal-title"
          locked={isSaving}
          onClose={() => setEditingEntry(null)}
          className="max-w-lg"
        >
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 id="edit-meal-title" className="text-lg font-semibold">
                  {editingEntry.id ? "Edit meal" : "Add meal"}
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Update the meal details and nutrition estimates.
                </p>
              </div>

              <button
                type="button"
                onClick={() => !isSaving && setEditingEntry(null)}
                disabled={isSaving}
                aria-label="Close edit meal dialog"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 text-zinc-400 hover:text-white disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="meal-name"
                  className="mb-1.5 block text-xs font-medium text-zinc-400"
                >
                  Meal name
                </label>
                <input
                  id="meal-name"
                  required
                  maxLength={100}
                  value={editingEntry.name}
                  onChange={(event) =>
                    setEditingEntry({
                      ...editingEntry,
                      name: event.target.value,
                    })
                  }
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm text-white outline-none focus:border-lime-300/50"
                />
              </div>

              <div>
                <label
                  htmlFor="meal-category"
                  className="mb-1.5 block text-xs font-medium text-zinc-400"
                >
                  Category
                </label>
                <select
                  id="meal-category"
                  value={editingEntry.category}
                  onChange={(event) =>
                    setEditingEntry({
                      ...editingEntry,
                      category: event.target.value as MealCategory,
                    })
                  }
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm text-white outline-none focus:border-lime-300/50"
                >
                  {mealCategories.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="meal-date"
                  className="mb-1.5 block text-xs font-medium text-zinc-400"
                >
                  Date and time
                </label>
                <input
                  id="meal-date"
                  type="datetime-local"
                  required
                  value={toLocalInput(editingEntry.date)}
                  onChange={(event) => {
                    const date = new Date(event.target.value);
                    if (Number.isNaN(date.getTime())) return;
                    setEditingEntry({
                      ...editingEntry,
                      date: date.toISOString(),
                    });
                  }}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm text-white outline-none focus:border-lime-300/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["calories", "Calories", "kcal"],
                    ["protein", "Protein", "g"],
                    ["carbs", "Carbs", "g"],
                    ["fat", "Fat", "g"],
                  ] as const
                ).map(([field, label, unit]) => (
                  <div key={field}>
                    <label
                      htmlFor={`meal-${field}`}
                      className="mb-1.5 block text-xs font-medium text-zinc-400"
                    >
                      {label} ({unit})
                    </label>
                    <input
                      id={`meal-${field}`}
                      type="number"
                      min="0"
                      step="any"
                      required
                      readOnly={editingIngredients.length > 0}
                      value={editingEntry[field]}
                      onChange={(event) =>
                        setEditingEntry({
                          ...editingEntry,
                          [field]:
                            event.target.value === ""
                              ? 0
                              : Number(event.target.value),
                        })
                      }
                      className="min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-sm text-white outline-none focus:border-lime-300/50 read-only:text-zinc-400 read-only:focus:border-white/10"
                    />
                  </div>
                ))}
              </div>

              {editingIngredients.length > 0 && (
                <fieldset className="space-y-3">
                  <legend className="text-xs font-medium text-zinc-400">
                    Ingredients
                  </legend>
                  <p className="text-xs text-zinc-400">
                    Meal totals are calculated from these ingredients.
                  </p>

                  <div className="max-h-64 space-y-3 overflow-y-auto">
                    {editingIngredients.map((ingredient, index) => (
                      <div
                        key={index}
                        className="rounded-xl border border-white/[0.06] bg-[#0c0f0d] p-3"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <p className="min-w-0 truncate text-sm font-semibold">
                            {ingredient.name}
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingIngredients(
                                editingIngredients.filter(
                                  (_, i) => i !== index,
                                ),
                              )
                            }
                            aria-label={`Remove ${ingredient.name}`}
                            className="-my-2 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-red-300"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {(
                            [
                              ["calories", "Calories"],
                              ["protein", "Protein (g)"],
                              ["carbs", "Carbs (g)"],
                              ["fat", "Fat (g)"],
                            ] as const
                          ).map(([field, label]) => (
                            <label
                              key={field}
                              className="text-xs text-zinc-400"
                            >
                              {label}
                              <input
                                type="number"
                                min="0"
                                step="any"
                                required
                                aria-label={`${ingredient.name} ${label}`}
                                value={ingredient[field]}
                                onChange={(event) =>
                                  setEditingIngredients(
                                    editingIngredients.map((item, i) =>
                                      i === index
                                        ? {
                                            ...item,
                                            [field]: Math.max(
                                              0,
                                              Number(event.target.value) || 0,
                                            ),
                                          }
                                        : item,
                                    ),
                                  )
                                }
                                className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-[#151916] px-2 text-sm text-white outline-none focus:border-lime-300/50"
                              />
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </fieldset>
              )}

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  disabled={isSaving}
                  className="min-h-11 rounded-xl border border-white/10 px-4 text-sm text-zinc-300 transition hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>

                <PrimaryButton type="submit" disabled={isSaving}>
                  {isSaving ? "Saving..." : editingEntry.id
                      ? "Save changes"
                      : "Save meal"}
                </PrimaryButton>
              </div>
            </form>
            {error && (
              <p role="alert" className="mt-3 text-sm text-red-300">
                {error}
              </p>
            )}
        </Dialog>
      )}

      {/* Delete confirmation */}
      {confirmId && (
        <Dialog
          labelledBy="delete-title"
          locked={isDeleting}
          onClose={() => setConfirmId(null)}
          className="max-w-sm"
        >
            <h2 id="delete-title" className="text-lg font-semibold">
              Remove this meal?
            </h2>

            <p className="mt-2 text-sm text-zinc-400">
              This meal will be permanently removed from your food history.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmId(null)}
                disabled={isDeleting}
                className="min-h-11 rounded-lg border border-white/10 px-4 text-sm disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDeleteMeal}
                disabled={isDeleting}
                className="min-h-11 rounded-lg bg-red-400 px-4 text-sm font-semibold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isDeleting ? "Removing..." : "Remove"}
              </button>
            </div>
        </Dialog>
      )}
    </div>
  );
}
