"use client";

import { NumberField } from "@/components/workout/number-field";
import { useUnits } from "@/lib/hooks/use-units";
import { round } from "@/lib/stats";

/** Edits a weight stored in kg, in the user's own unit. */
export function WeightField({
  label,
  kg,
  onChange,
  minKg = 0,
  maxKg = 1000,
  fine = false,
}: {
  label: string;
  kg: number;
  onChange: (kg: number) => void;
  minKg?: number;
  maxKg?: number;
  /** Small steps, for body weight. */
  fine?: boolean;
}) {
  const { imperial, fromKg, toKg } = useUnits();

  return (
    <NumberField
      label={label}
      value={imperial ? fromKg(kg) : round(kg, 2)}
      min={fromKg(minKg)}
      max={fromKg(maxKg)}
      step={fine ? 0.1 : imperial ? 5 : 2.5}
      onChange={(value) => onChange(toKg(value))}
    />
  );
}
