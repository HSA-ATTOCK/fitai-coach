"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  Camera,
  ImagePlus,
  LoaderCircle,
  Plus,
  Trash2,
  X,
} from "lucide-react";

import { Dialog } from "@/components/ui/dialog";
import { PrimaryButton } from "@/components/ui/primitives";
import { NumberField } from "@/components/workout/number-field";
import { notifyDataUpdated } from "@/lib/data-events";
import {
  categoryForHour,
  EXTRA_NUTRIENTS,
  MAIN_NUTRIENTS,
  MAX_NOTE_LENGTH,
  MAX_PHOTO_BYTES,
  scaleToGrams,
  sumExtras,
  type NutrientField,
  type PhotoMeal,
} from "@/lib/meal-photo";
import { sumIngredients } from "@/lib/nutrition";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { createClient } from "@/lib/supabase/client";
import type { MealCategory, NutritionIngredient } from "@/types/fitness";

const CATEGORIES: MealCategory[] = ["Breakfast", "Lunch", "Dinner", "Snack"];

const CONFIDENCE = {
  low: "Not very sure about the amounts. Please check them.",
  medium: "Fairly sure about the amounts.",
  high: "Quite sure about the amounts.",
};

/** A food being reviewed. `base` is what a change of weight is worked out from. */
type Row = {
  key: string;
  base: NutritionIngredient;
  item: NutritionIngredient;
  range?: [number, number];
};

type Review = {
  id: string;
  name: string;
  category: MealCategory;
  rows: Row[];
  confidence: PhotoMeal["confidence"];
  notes: string;
};

const toRow = (
  item: NutritionIngredient,
  range?: [number, number],
): Row => ({
  key: crypto.randomUUID(),
  base: item,
  item,
  range,
});

const inputClass =
  "mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-[#0c0f0d] px-2.5 text-sm text-white outline-none focus:border-lime-300/50";

/** Number input that can be empty or half typed, such as "1." */
function AmountInput({
  label,
  unit,
  food,
  value,
  max,
  onChange,
}: {
  label: string;
  unit: string;
  food: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  // Text being typed, or null to show the stored value.
  const [text, setText] = useState<string | null>(null);

  return (
    <label className="text-xs text-zinc-400">
      {label} ({unit})
      <input
        type="text"
        inputMode="decimal"
        aria-label={`${food} ${label} (${unit})`}
        value={text ?? String(value)}
        onChange={(event) => {
          const raw = event.target.value.replace(",", ".");
          if (!/^\d*\.?\d*$/.test(raw)) return;
          setText(raw);
          onChange(Math.min(max, Number(raw) || 0));
        }}
        onBlur={() => setText(null)}
        className={inputClass}
      />
    </label>
  );
}

/** Logs a meal from a photo: choose a photo, check the estimate, save. */
export function MealPhotoDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved?: (name: string, calories: number) => void;
}) {
  const [supabase] = useState(() => createClient());
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [note, setNote] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [busy, setBusy] = useState<"photo" | "analyze" | "save" | null>(null);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const photoUrl = photo?.url;
  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  // Closing stops an analysis that is still running.
  useEffect(() => () => request.current?.abort(), []);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // The same photo can be chosen again.
    if (!file) return;

    setBusy("photo");
    setError("");

    try {
      const blob = await shrinkPhoto(file);
      if (blob.size > MAX_PHOTO_BYTES) throw new Error("Photo is too large.");
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch (err) {
      console.error("Photo could not be opened:", err);
      setError(
        "That photo could not be opened. Please choose a JPEG, PNG or WebP photo.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function analyze() {
    if (!photo || busy) return;

    const controller = new AbortController();
    request.current = controller;
    setBusy("analyze");
    setError("");

    try {
      const form = new FormData();
      form.append("photo", photo.blob, "meal.jpg");
      form.append("note", note.trim());

      const response = await fetch("/api/meal-photo", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      const result = (await response.json().catch(() => null)) as
        | (PhotoMeal & { error?: undefined })
        | { error: string }
        | null;

      if (!response.ok || !result || result.error !== undefined) {
        throw new Error(
          result?.error || "The photo could not be analyzed. Please try again.",
        );
      }

      setReview({
        // Saving twice by accident cannot add the meal twice.
        id: crypto.randomUUID(),
        name: result.name,
        category: categoryForHour(new Date().getHours()),
        rows: result.items.map(({ item, range }) => toRow(item, range)),
        confidence: result.confidence,
        notes: result.notes,
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(
        err instanceof TypeError
          ? "Analyzing a photo needs the internet. Your photo stays here: try again when you're connected."
          : (err as Error).message,
      );
    } finally {
      setBusy(null);
    }
  }

  function updateRow(key: string, change: (row: Row) => Row) {
    setReview(
      (current) =>
        current && {
          ...current,
          rows: current.rows.map((row) => (row.key === key ? change(row) : row)),
        },
    );
  }

  // Values typed by hand become the new starting point for weight changes.
  const edit = (key: string, values: Partial<NutritionIngredient>) =>
    updateRow(key, (row) => {
      const item = { ...row.item, ...values };
      return { ...row, base: item, item };
    });

  const items = review?.rows.map((row) => row.item) ?? [];
  const totals = sumIngredients(items);

  async function save() {
    if (!review || busy) return;

    if (!review.name.trim() || items.some((item) => !item.name.trim())) {
      setError("Please give the meal and every food a name.");
      return;
    }

    setBusy("save");
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const { error: insertError } = await supabase.from("meals").insert({
        id: review.id,
        user_id: user.id,
        meal_type: review.category.toLowerCase(),
        description: review.name.trim(),
        calories: totals.calories,
        protein_g: totals.protein,
        carbs_g: totals.carbs,
        fat_g: totals.fat,
        logged_at: new Date().toISOString(),
        ingredients: items.map((item) => ({
          ...item,
          name: item.name.trim(),
          portion: item.portion.trim() || "1 serving",
        })),
      });

      // 23505: an earlier try was saved, but its answer got lost.
      if (insertError && insertError.code !== "23505") {
        console.error("Meal could not be saved:", insertError);
        throw new Error("The meal could not be saved. Please try again.");
      }

      notifyDataUpdated();
      onSaved?.(review.name.trim(), totals.calories);
      onClose();
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  const buttonClass =
    "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#0c0f0d] px-4 text-sm font-semibold text-zinc-200 transition hover:border-lime-300/40 hover:text-lime-300 disabled:opacity-40";

  return (
    <Dialog
      labelledBy="meal-photo-title"
      // A stray tap or Escape must not throw the photo or the estimate away.
      locked={Boolean(photo)}
      onClose={onClose}
      startAtTop
      className="max-w-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="meal-photo-title" className="text-lg font-semibold">
            {review ? "Check your meal" : "Log a meal from a photo"}
          </h2>
          <p className="mt-1 text-xs leading-5 text-zinc-400">
            {review
              ? "Nothing is saved until you press Save meal."
              : "FitAI estimates the weight, calories and nutrition of your food."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy === "save"}
          aria-label="Close"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 text-zinc-400 hover:text-white disabled:opacity-50"
        >
          <X size={18} />
        </button>
      </div>

      {photo && (
        // A local preview, so there is nothing for next/image to optimize.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo.url}
          alt="Your meal"
          className={`mt-4 w-full rounded-xl bg-[#0c0f0d] object-contain ${
            review ? "max-h-40" : "max-h-72"
          }`}
        />
      )}

      {!review && (
        <div className="mt-4 space-y-4">
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={choose}
            className="hidden"
            data-testid="camera-input"
          />
          {/* Naming the types makes iPhones convert their own format. */}
          <input
            ref={galleryRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={choose}
            className="hidden"
            data-testid="gallery-input"
          />

          <div className="flex flex-col gap-2 sm:flex-row">
            {/* Only touch devices open a camera here. */}
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => cameraRef.current?.click()}
              className={`${buttonClass} hidden [@media(pointer:coarse)]:flex`}
            >
              <Camera size={18} /> {photo ? "Retake photo" : "Take a photo"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => galleryRef.current?.click()}
              className={buttonClass}
            >
              <ImagePlus size={18} />
              {photo ? "Choose another" : "Choose a photo"}
            </button>
          </div>

          {!photo && (
            <p className="text-xs leading-5 text-zinc-400">
              Best results: good light, the whole plate in view, and a spoon or
              fork beside it to show the size.
            </p>
          )}

          {photo && (
            <>
              <label className="block text-xs font-medium text-zinc-400">
                Anything the photo can&apos;t show? (optional)
                <textarea
                  value={note}
                  maxLength={MAX_NOTE_LENGTH}
                  rows={2}
                  disabled={busy !== null}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="e.g. the rice is 150 g, I ate half, plate is 20 cm"
                  className={`${inputClass} resize-y py-2 placeholder:text-zinc-600`}
                />
              </label>

              <PrimaryButton
                onClick={analyze}
                disabled={busy !== null}
                className="min-h-12 w-full"
              >
                {busy === "analyze" ? (
                  <>
                    <LoaderCircle size={17} className="animate-spin" />
                    Analyzing your meal…
                  </>
                ) : error ? (
                  "Try again"
                ) : (
                  "Analyze meal"
                )}
              </PrimaryButton>
            </>
          )}

          <p role="status" className="text-center text-xs text-zinc-400">
            {busy === "photo" && "Preparing your photo…"}
            {busy === "analyze" && "This can take up to a minute."}
          </p>

          <p className="text-xs leading-5 text-zinc-400">
            Your photo is sent to Google Gemini to be analyzed. FitAI does not
            store it. See the{" "}
            <a href="/privacy" target="_blank" className="underline underline-offset-2">
              Privacy Policy
            </a>
            .
          </p>
        </div>
      )}

      {review && (
        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-lime-300/15 bg-lime-300/[0.05] p-3">
            <p className="text-2xl font-bold text-lime-300">
              {totals.calories.toLocaleString()} kcal
            </p>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
              {[
                ...MAIN_NUTRIENTS.filter(
                  ({ field }) => field !== "calories",
                ).map((nutrient) => ({
                  ...nutrient,
                  value: totals[nutrient.field],
                })),
                ...sumExtras(items),
                {
                  field: "weight",
                  label: "Total weight",
                  unit: "g",
                  value: items.reduce((sum, item) => sum + (item.grams ?? 0), 0),
                },
              ].map(({ field, label, unit, value }) => (
                <div key={field}>
                  <dt className="text-zinc-400">{label}</dt>
                  <dd className="font-semibold text-white">
                    {value.toLocaleString()} {unit}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs leading-5 text-zinc-300">
              {CONFIDENCE[review.confidence]} {review.notes}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-zinc-400">
              Meal name
              <input
                value={review.name}
                maxLength={100}
                onChange={(event) =>
                  setReview({ ...review, name: event.target.value })
                }
                className={inputClass}
              />
            </label>
            <label className="text-xs text-zinc-400">
              Category
              <select
                value={review.category}
                onChange={(event) =>
                  setReview({
                    ...review,
                    category: event.target.value as MealCategory,
                  })
                }
                className={inputClass}
              >
                {CATEGORIES.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-xs text-zinc-400">
            Change a weight and its nutrition changes with it. If you have
            weighed the food, enter that weight.
          </p>

          <ul className="space-y-3">
            {review.rows.map(({ key, item, range }, index) => {
              const food = item.name || `Food ${index + 1}`;
              const amounts = (
                nutrients: readonly {
                  field: NutrientField;
                  label: string;
                  unit: string;
                  max: number;
                }[],
              ) => (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {nutrients.map(({ field, label, unit, max }) => (
                    <AmountInput
                      key={field}
                      label={label}
                      unit={unit}
                      food={food}
                      max={max}
                      value={item[field] ?? 0}
                      onChange={(value) => edit(key, { [field]: value })}
                    />
                  ))}
                </div>
              );

              return (
                <li
                  key={key}
                  className="rounded-xl border border-white/[0.07] bg-[#111512] p-3"
                >
                  <div className="flex items-end gap-2">
                    <label className="min-w-0 flex-1 text-xs text-zinc-400">
                      Food
                      <input
                        value={item.name}
                        maxLength={100}
                        onChange={(event) =>
                          edit(key, { name: event.target.value })
                        }
                        className={inputClass}
                      />
                    </label>
                    <button
                      type="button"
                      aria-label={`Remove ${food}`}
                      disabled={review.rows.length === 1}
                      onClick={() =>
                        setReview({
                          ...review,
                          rows: review.rows.filter((row) => row.key !== key),
                        })
                      }
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-white/10 text-zinc-400 hover:text-red-300 disabled:opacity-30"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <label className="text-xs text-zinc-400">
                      Quantity
                      <input
                        value={item.portion}
                        maxLength={100}
                        onChange={(event) => {
                          const portion = event.target.value;
                          // Kept apart from the numbers, so it does not move
                          // the starting point for weight changes.
                          updateRow(key, (row) => ({
                            ...row,
                            base: { ...row.base, portion },
                            item: { ...row.item, portion },
                          }));
                        }}
                        className={`${inputClass} min-h-[46px]`}
                      />
                    </label>
                    <div className="text-xs text-zinc-400">
                      <span className="mb-1 block">Weight (g)</span>
                      <NumberField
                        label={`${food} weight in grams`}
                        value={item.grams ?? 1}
                        min={1}
                        max={5000}
                        step={10}
                        integer
                        onChange={(grams) =>
                          updateRow(key, (row) => ({
                            ...row,
                            item: scaleToGrams(row.base, grams),
                          }))
                        }
                      />
                      {range && range[0] < range[1] && (
                        <span className="mt-1 block">
                          Likely {range[0]}–{range[1]} g
                        </span>
                      )}
                    </div>
                  </div>

                  {amounts(MAIN_NUTRIENTS)}

                  <details className="mt-2">
                    <summary className="cursor-pointer py-1 text-xs text-lime-300">
                      More nutrition
                    </summary>
                    {amounts(EXTRA_NUTRIENTS)}
                  </details>
                </li>
              );
            })}
          </ul>

          {review.rows.length < 20 && (
            <button
              type="button"
              onClick={() =>
                setReview({
                  ...review,
                  rows: [
                    ...review.rows,
                    toRow({
                      name: "",
                      portion: "",
                      grams: 100,
                      calories: 0,
                      protein: 0,
                      carbs: 0,
                      fat: 0,
                    }),
                  ],
                })
              }
              className={`${buttonClass} w-full`}
            >
              <Plus size={16} /> Add a missing food
            </button>
          )}

          <p className="text-xs leading-5 text-zinc-400">
            These are estimates from a photo. Check them before saving,
            especially for allergies or a medical diet.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      )}

      {review && (
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => {
              setReview(null);
              setError("");
            }}
            className={buttonClass}
          >
            Back to photo
          </button>
          <PrimaryButton
            onClick={save}
            disabled={busy !== null}
            className="min-h-12 flex-1"
          >
            {busy === "save" ? "Saving…" : "Save meal"}
          </PrimaryButton>
        </div>
      )}
    </Dialog>
  );
}
