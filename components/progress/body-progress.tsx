"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Camera, ImagePlus, Lock, Plus, Ruler, Trash2, X } from "lucide-react";

import { Dialog } from "@/components/ui/dialog";
import { notifyDataUpdated, onDataUpdated } from "@/lib/data-events";
import { useUnits } from "@/lib/hooks/use-units";
import { useUserId } from "@/lib/hooks/use-user-id";
import {
  changes,
  fromCm,
  LENGTHS,
  photosOf,
  POSES,
  readLength,
  type Measurement,
  type Photo,
  type Pose,
} from "@/lib/measurements";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { createClient } from "@/lib/supabase/client";

const BUCKET = "progress-photos";
const day = (value: string) => new Date(value).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });

function useMeasurements() {
  const userId = useUserId();
  const [entries, setEntries] = useState<Measurement[] | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await createClient()
      .from("body_measurements")
      .select("id, measured_at, weight_kg, waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm, neck_cm, body_fat_pct, notes, photos")
      .eq("user_id", userId)
      .order("measured_at", { ascending: false });
    if (error) {
      console.error("Measurements could not be loaded:", error.message);
      setEntries([]);
      return;
    }
    setEntries(
      (data ?? []).map((row) => ({
        ...row,
        photos: Array.isArray(row.photos) ? (row.photos as Photo[]) : [],
      })) as Measurement[],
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

  return { entries, userId };
}

/** Short-lived links to private photos. */
function usePhotoUrls(paths: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const key = paths.join("|");

  useEffect(() => {
    const wanted = key ? key.split("|") : [];
    if (wanted.length === 0) return;
    let active = true;
    createClient()
      .storage.from(BUCKET)
      .createSignedUrls(wanted, 3600)
      .then(({ data }) => {
        if (!active || !data) return;
        setUrls((current) => ({
          ...current,
          ...Object.fromEntries(data.flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl]] : []))),
        }));
      });
    return () => {
      active = false;
    };
  }, [key]);

  return urls;
}

function AddMeasurement({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { imperial, label: weightUnit, toKg } = useUnits();
  const unit = imperial ? "in" : "cm";
  const [values, setValues] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Partial<Record<Pose, { blob: Blob; url: string }>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(
    () => () => Object.values(photos).forEach((photo) => photo && URL.revokeObjectURL(photo.url)),
    [photos],
  );

  async function pick(pose: Pose, file: File | undefined) {
    if (!file) return;
    try {
      // Smaller, and without the place it was taken.
      const blob = await shrinkPhoto(file);
      setPhotos((current) => ({ ...current, [pose]: { blob, url: URL.createObjectURL(blob) } }));
    } catch {
      setError("That photo could not be opened. Please choose a JPEG, PNG or WebP photo.");
    }
  }

  async function save() {
    setError("");
    let row: Record<string, unknown>;
    try {
      const weightText = values.weight?.trim().replace(",", ".");
      const weight = weightText ? toKg(Number(weightText)) : null;
      if (weight !== null && !(weight >= 20 && weight <= 350)) throw new Error("Weight: enter a realistic weight.");
      const fatText = values.body_fat_pct?.trim().replace(",", ".");
      const fat = fatText ? Number(fatText) : null;
      if (fat !== null && !(fat >= 2 && fat <= 70)) throw new Error("Body fat: enter between 2 and 70 %.");

      row = {
        weight_kg: weight,
        body_fat_pct: fat,
        notes: values.notes?.trim().slice(0, 500) || null,
        ...Object.fromEntries(LENGTHS.map(({ field, label, min, max }) => [field, readLength(values[field] ?? "", label, imperial, min, max)])),
      };
    } catch (err) {
      setError((err as Error).message);
      return;
    }

    const filled = Object.values(row).some((value) => value !== null) || Object.keys(photos).length > 0;
    if (!filled) {
      setError("Enter at least one measurement or add a photo.");
      return;
    }
    if (Object.keys(photos).length > 0 && !navigator.onLine) {
      setError("Photos need the internet. Save the numbers now, and add photos when you're back online.");
      return;
    }

    setBusy(true);
    const supabase = createClient();
    const id = crypto.randomUUID();
    const uploaded: Photo[] = [];

    try {
      for (const pose of POSES) {
        const photo = photos[pose];
        if (!photo) continue;
        const path = `${userId}/${id}/${pose}.jpg`;
        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, photo.blob, { contentType: "image/jpeg", upsert: true });
        if (uploadError) throw new Error("A photo could not be uploaded. Please try again.");
        uploaded.push({ pose, path });
      }

      const { error: saveError } = await supabase.from("body_measurements").insert({ id, user_id: userId, measured_at: new Date().toISOString(), ...row, photos: uploaded });
      if (saveError) throw new Error("The measurements could not be saved. Please try again.");
      notifyDataUpdated();
      onClose();
    } catch (err) {
      if (uploaded.length) await supabase.storage.from(BUCKET).remove(uploaded.map((photo) => photo.path));
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const input = "mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base text-white outline-none focus:border-lime-300";
  const field = (key: string, label: string, suffix: string) => (
    <label key={key} className="text-xs font-semibold text-zinc-300">
      {label} ({suffix})
      <input
        inputMode="decimal"
        value={values[key] ?? ""}
        onChange={(event) => setValues({ ...values, [key]: event.target.value })}
        className={input}
      />
    </label>
  );

  return (
    <Dialog labelledBy="measure-title" onClose={onClose} locked={busy} startAtTop className="max-w-lg">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 id="measure-title" className="text-lg font-bold text-white">New measurements</h2>
          <p className="mt-1 text-xs leading-5 text-zinc-400">Fill in what you measured. Measure at the same time of day, relaxed, with a soft tape.</p>
        </div>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Close" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 text-zinc-400 hover:text-white">
          <X size={18} />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {field("weight", "Weight", weightUnit)}
        {LENGTHS.map(({ field: key, label }) => field(key, label, unit))}
        {field("body_fat_pct", "Body fat", "%")}
      </div>

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-white">Progress photos (optional)</legend>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
          <Lock size={13} aria-hidden="true" /> Private: only you can see them.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {POSES.map((pose) => (
            <label key={pose} className="relative flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed border-white/15 bg-[#0c0f0d] text-xs font-semibold capitalize text-zinc-300 hover:border-lime-300/40">
              {photos[pose] ? (
                // A local preview, so there is nothing for next/image to optimize.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photos[pose]!.url} alt={`${pose} photo`} className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <>
                  <ImagePlus size={20} aria-hidden="true" className="text-lime-300" />
                  {pose}
                </>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                aria-label={`${pose} photo`}
                onChange={(event) => {
                  void pick(pose, event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
          ))}
        </div>
      </fieldset>

      <label className="mt-4 block text-xs font-semibold text-zinc-300">
        Notes (optional)
        <input value={values.notes ?? ""} maxLength={500} onChange={(event) => setValues({ ...values, notes: event.target.value })} className={input} />
      </label>

      {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}

      <button type="button" onClick={save} disabled={busy} className="mt-5 flex min-h-12 w-full items-center justify-center rounded-xl bg-lime-300 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-50">
        {busy ? "Saving…" : "Save measurements"}
      </button>
    </Dialog>
  );
}

/** Before and after, side by side. */
function Compare({ entries }: { entries: Measurement[] }) {
  const [pose, setPose] = useState<Pose>("front");
  const list = photosOf(entries, pose);
  const [pick, setPick] = useState<{ before: string; after: string } | null>(null);
  const before = list.find(({ entry }) => entry.id === pick?.before) ?? list[0];
  const after = list.find(({ entry }) => entry.id === pick?.after) ?? list[list.length - 1];
  const urls = usePhotoUrls([before?.photo.path, after?.photo.path].filter(Boolean) as string[]);
  const poses = POSES.filter((item) => photosOf(entries, item).length > 0);

  if (poses.length === 0) return null;

  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-white">Before and after</h3>
        <div className="flex gap-1" role="group" aria-label="Pose">
          {poses.map((item) => (
            <button key={item} type="button" aria-pressed={pose === item} onClick={() => setPose(item)} className={`min-h-11 rounded-lg px-3 text-xs font-bold capitalize ${pose === item ? "bg-lime-300 text-zinc-950" : "border border-white/10 text-zinc-300"}`}>
              {item}
            </button>
          ))}
        </div>
      </div>
      {list.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(["before", "after"] as const).map((side) => {
            const shown = side === "before" ? before : after;
            return (
              <figure key={side} className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0c0f0d]">
                <div className="aspect-[3/4] bg-black/40">
                  {shown && urls[shown.photo.path] && (
                    // Signed, private links cannot go through the image optimizer.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={urls[shown.photo.path]} alt={`${pose}, ${day(shown.entry.measured_at)}`} className="h-full w-full object-cover" />
                  )}
                </div>
                <figcaption className="p-2">
                  <label className="block text-xs text-zinc-400">
                    <span className="capitalize">{side}</span>
                    <select
                      value={shown?.entry.id}
                      onChange={(event) => setPick({ before: before?.entry.id ?? "", after: after?.entry.id ?? "", [side]: event.target.value })}
                      className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-[#111512] px-2 text-base text-white"
                    >
                      {list.map(({ entry }) => (
                        <option key={entry.id} value={entry.id}>{day(entry.measured_at)}</option>
                      ))}
                    </select>
                  </label>
                </figcaption>
              </figure>
            );
          })}
        </div>
      )}
    </div>
  );
}

const NAMES: Record<string, string> = Object.fromEntries([
  ["weight_kg", "Weight"],
  ["body_fat_pct", "Body fat"],
  ...LENGTHS.map(({ field, label }) => [field, label]),
]);

/** Measurements and progress photos, for the Progress page. */
export function BodyProgress() {
  const { entries, userId } = useMeasurements();
  const { imperial, fromKg, label: weightUnit } = useUnits();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Measurement | null>(null);
  const summary = useMemo(() => (entries ? changes(entries) : []), [entries]);

  const show = (field: string, value: number) =>
    field === "weight_kg" ? `${fromKg(value)} ${weightUnit}` : field === "body_fat_pct" ? `${value} %` : `${fromCm(value, imperial)} ${imperial ? "in" : "cm"}`;

  async function remove() {
    if (!removing || !userId) return;
    const supabase = createClient();
    if (removing.photos.length) await supabase.storage.from(BUCKET).remove(removing.photos.map((photo) => photo.path));
    await supabase.from("body_measurements").delete().eq("id", removing.id).eq("user_id", userId);
    setRemoving(null);
    notifyDataUpdated();
  }

  return (
    <section aria-labelledby="body-title" className="rounded-2xl border border-white/5 bg-[#111512] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="body-title" className="flex items-center gap-2 text-lg font-bold text-white">
            <Ruler size={18} className="text-lime-300" aria-hidden="true" /> Body measurements and photos
          </h2>
          <p className="mt-1 text-xs text-zinc-400">Progress shows here even when the scale does not move.</p>
        </div>
        <button type="button" onClick={() => setAdding(true)} disabled={!userId} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-lime-300 px-4 text-sm font-bold text-zinc-950 hover:bg-lime-200 disabled:opacity-40">
          <Plus size={16} aria-hidden="true" /> Add measurements
        </button>
      </div>

      {entries === null ? (
        <div className="mt-4 h-20 animate-pulse rounded-xl bg-white/[0.04]" />
      ) : entries.length === 0 ? (
        <p className="mt-4 flex items-center gap-3 rounded-xl border border-dashed border-white/10 p-5 text-sm text-zinc-400">
          <Camera size={20} className="shrink-0 text-lime-300" aria-hidden="true" />
          Measure your waist, chest, arms and more, and add photos. Do it every two to four weeks to see your progress.
        </p>
      ) : (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {summary.map(({ field, latest, change, since }) => (
              <div key={field} className="rounded-xl border border-white/[0.06] bg-[#0c0f0d] p-3">
                <dt className="text-xs text-zinc-400">{NAMES[field]}</dt>
                <dd className="mt-1 text-lg font-bold text-white">{show(field, latest)}</dd>
                {change !== null && (
                  <dd className={`text-xs ${change === 0 ? "text-zinc-400" : "text-lime-300"}`}>
                    {change > 0 ? "+" : change < 0 ? "−" : "±"}
                    {show(field, Math.abs(change))} since {new Date(since).toLocaleDateString([], { day: "numeric", month: "short" })}
                  </dd>
                )}
              </div>
            ))}
          </dl>

          <Compare entries={entries} />

          <h3 className="mt-5 text-sm font-bold text-white">History</h3>
          <ul className="mt-2 divide-y divide-white/[0.06]">
            {entries.slice(0, 8).map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-white">{day(entry.measured_at)}</p>
                  <p className="truncate text-xs text-zinc-400">
                    {[
                      entry.weight_kg !== null && show("weight_kg", Number(entry.weight_kg)),
                      ...LENGTHS.flatMap(({ field, label }) => (entry[field] !== null ? [`${label} ${show(field, Number(entry[field]))}`] : [])),
                      entry.photos.length > 0 && `${entry.photos.length} ${entry.photos.length === 1 ? "photo" : "photos"}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <button type="button" aria-label={`Delete measurements of ${day(entry.measured_at)}`} onClick={() => setRemoving(entry)} className="flex h-11 w-11 shrink-0 items-center justify-center text-zinc-400 hover:text-red-300">
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {adding && userId && <AddMeasurement userId={userId} onClose={() => setAdding(false)} />}
      {removing && (
        <Dialog labelledBy="remove-measure-title" onClose={() => setRemoving(null)} className="max-w-sm">
          <h2 id="remove-measure-title" className="text-lg font-semibold">Delete the measurements of {day(removing.measured_at)}?</h2>
          <p className="mt-2 text-sm text-zinc-400">Their photos are deleted too.</p>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setRemoving(null)} className="min-h-11 rounded-xl border border-white/10 text-sm">Cancel</button>
            <button type="button" onClick={remove} className="min-h-11 rounded-xl bg-red-400 text-sm font-semibold text-zinc-950">Delete</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
