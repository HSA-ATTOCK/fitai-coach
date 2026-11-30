export interface SetupProfile {
  age: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  daily_calories: number | null;
}

/**
 * Whether the user may use the app. Accounts from before setup existed have no
 * setup record, so a filled-in profile counts for them.
 */
export function isSetupComplete(
  profile: SetupProfile | null,
  status: string | null | undefined,
) {
  if (status === "completed") return true;
  if (status === "in_progress") return false;

  return (
    profile !== null &&
    Number(profile.age) >= 18 &&
    Number(profile.height_cm) >= 100 &&
    Number(profile.weight_kg) >= 30 &&
    Number(profile.daily_calories) > 0
  );
}

export const MIN_HEALTHY_BMI = 18.5;

/** Explains why a target weight does not fit the goal, or returns null. */
export function targetWeightProblem(answers: {
  goal?: string;
  weightKg?: number;
  heightCm?: number;
  targetWeightKg?: number;
}) {
  const { goal, weightKg = 0, heightCm = 0, targetWeightKg = 0 } = answers;

  if (goal === "lose" && targetWeightKg >= weightKg) {
    return "For weight loss, your target weight must be lower than your current weight.";
  }
  if (
    goal === "lose" &&
    targetWeightKg / (heightCm / 100) ** 2 < MIN_HEALTHY_BMI
  ) {
    return "That target weight is below the healthy range for your height. Please choose a higher one.";
  }
  if (goal === "gain" && targetWeightKg <= weightKg) {
    return "For building muscle, your target weight must be higher than your current weight.";
  }

  return null;
}
