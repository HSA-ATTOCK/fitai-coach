/** Body measurements, kept in cm and kg, shown in cm or inches. */
export const LENGTHS = [
  { field: "waist_cm", label: "Waist", min: 30, max: 250 },
  { field: "chest_cm", label: "Chest", min: 30, max: 250 },
  { field: "hips_cm", label: "Hips", min: 30, max: 250 },
  { field: "arm_cm", label: "Arm", min: 10, max: 100 },
  { field: "thigh_cm", label: "Thigh", min: 20, max: 150 },
  { field: "neck_cm", label: "Neck", min: 15, max: 80 },
] as const;

export type LengthField = (typeof LENGTHS)[number]["field"];
export const POSES = ["front", "side", "back"] as const;
export type Pose = (typeof POSES)[number];

export interface Photo {
  pose: Pose;
  path: string;
}

export interface Measurement {
  id: string;
  measured_at: string;
  weight_kg: number | null;
  waist_cm: number | null;
  chest_cm: number | null;
  hips_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  neck_cm: number | null;
  body_fat_pct: number | null;
  notes: string | null;
  photos: Photo[];
}

const CM_PER_INCH = 2.54;
const round1 = (value: number) => Math.round(value * 10) / 10;

export const toCm = (value: number, inches: boolean) => round1(inches ? value * CM_PER_INCH : value);
export const fromCm = (cm: number, inches: boolean) => round1(inches ? cm / CM_PER_INCH : cm);

/** A typed number, or null when empty. Throws a message when it is not sensible. */
export function readLength(text: string, label: string, inches: boolean, min: number, max: number) {
  const clean = text.trim().replace(",", ".");
  if (!clean) return null;
  const value = Number(clean);
  if (!Number.isFinite(value)) throw new Error(`${label}: enter a number.`);
  const cm = toCm(value, inches);
  if (cm < min || cm > max) {
    const unit = inches ? "in" : "cm";
    throw new Error(`${label}: enter between ${fromCm(min, inches)} and ${fromCm(max, inches)} ${unit}.`);
  }
  return cm;
}

/** How each measurement changed from the first entry that has it to the latest. */
export function changes(entries: Measurement[]) {
  const sorted = [...entries].sort((a, b) => a.measured_at.localeCompare(b.measured_at));
  const fields = ["weight_kg", ...LENGTHS.map(({ field }) => field), "body_fat_pct"] as const;

  return fields.flatMap((field) => {
    const withValue = sorted.filter((entry) => entry[field] !== null && entry[field] !== undefined);
    if (withValue.length === 0) return [];
    const first = withValue[0];
    const last = withValue[withValue.length - 1];
    return [
      {
        field,
        latest: Number(last[field]),
        change: withValue.length > 1 ? round1(Number(last[field]) - Number(first[field])) : null,
        since: first.measured_at,
      },
    ];
  });
}

/** The entries that have a photo of this pose, oldest first. */
export const photosOf = (entries: Measurement[], pose: Pose) =>
  [...entries]
    .sort((a, b) => a.measured_at.localeCompare(b.measured_at))
    .flatMap((entry) => {
      const photo = entry.photos.find((item) => item.pose === pose);
      return photo ? [{ entry, photo }] : [];
    });
