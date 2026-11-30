"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Check, Loader2, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type GoalType = "lose" | "maintain" | "gain";

type OnboardingAnswers = {
  age?: number;
  sexForCalorieEstimate?: string;
  heightCm?: number;
  weightKg?: number;
  goal?: GoalType;
  targetWeightKg?: number;
  activityLevel?: string;
  workoutDays?: number;
  dietaryPreference?: string;
};

type Message = {
  role: "assistant" | "user";
  content: string;
};

type FitnessTargets = {
  goalType: GoalType;
  targetWeightKg: number;
  dailyCalories: number;
  dailyProtein: number;
  dailyCarbs: number;
  dailyFat: number;
  dailyWaterMl: number;
  reasoning: string;
};

const steps = [
  { field: "age", label: "Age", type: "number" },
  {
    field: "sexForCalorieEstimate",
    label: "Sex used for calorie estimates (optional)",
    type: "select",
  },
  { field: "heightCm", label: "Height (cm)", type: "number" },
  { field: "weightKg", label: "Current weight (kg)", type: "number" },
  { field: "goal", label: "Fitness goal", type: "select" },
  { field: "targetWeightKg", label: "Desired target weight (kg)", type: "number" },
  { field: "activityLevel", label: "Daily activity", type: "select" },
  { field: "workoutDays", label: "Workout days per week", type: "number" },
  { field: "dietaryPreference", label: "Dietary preference", type: "text" },
] as const;

const goalOptions = [
  { value: "lose", label: "Lose fat gradually" },
  { value: "gain", label: "Build muscle" },
  { value: "maintain", label: "Maintain my weight" },
];

const sexOptions = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

const activityOptions = [
  { value: "Sedentary", label: "Sedentary — mostly sitting" },
  { value: "Lightly active", label: "Lightly active — some walking" },
  { value: "Moderately active", label: "Moderately active — regular movement" },
  { value: "Very active", label: "Very active — physically demanding days" },
];

const selectOptions: Record<string, { value: string; label: string }[]> = {
  goal: goalOptions,
  sexForCalorieEstimate: sexOptions,
  activityLevel: activityOptions,
};

export default function FitnessOnboarding({
  onComplete,
  onSkip,
}: {
  onComplete?: () => void;
  /** Lets the user reach the app when they, or the AI, are not ready. */
  onSkip?: () => void;
}) {
  const [supabase] = useState(() => createClient());

  const [userId, setUserId] = useState("");
  const [userName, setUserName] = useState("");

  const [answers, setAnswers] = useState<OnboardingAnswers>({});
  const [messages, setMessages] = useState<Message[]>([]);

  const [stepIndex, setStepIndex] = useState(0);
  const [inputValue, setInputValue] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [error, setError] = useState("");
  const [showReview, setShowReview] = useState(false);
  const [targets, setTargets] = useState<FitnessTargets | null>(null);

  const currentStep = steps[stepIndex];

  const saveProgress = useCallback(
    async (
      id: string,
      nextAnswers: OnboardingAnswers,
      nextMessages: Message[],
    ) => {
      const { error: saveError } = await supabase
        .from("fitness_onboarding")
        .upsert(
          {
            user_id: id,
            status: "in_progress",
            answers: nextAnswers,
            messages: nextMessages,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );

      if (saveError) {
        throw new Error(saveError.message);
      }
    },
    [supabase],
  );

  const askAI = useCallback(
    async (
      id: string,
      name: string,
      field: string,
      currentAnswers: OnboardingAnswers,
      currentMessages: Message[],
    ) => {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          field,
          answers: currentAnswers,
          name,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "The AI assistant could not respond.");
      }

      const nextMessages: Message[] = [
        ...currentMessages,
        { role: "assistant", content: data.question },
      ];

      setMessages(nextMessages);

      await saveProgress(id, currentAnswers, nextMessages);
    },
    [saveProgress],
  );

  const calculateFitnessTargets = useCallback(async () => {
    setCalculating(true);
    setError("");

    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "calculate" }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not calculate your fitness goals.",
        );
      }

      setTargets(data.targets);
    } finally {
      setCalculating(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error("Please log in to continue.");
        }

        if (!active) return;

        const name =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          user.email?.split("@")[0] ||
          "there";

        setUserId(user.id);
        setUserName(name);

        const { data, error: loadError } = await supabase
          .from("fitness_onboarding")
          .select("status, answers, messages")
          .eq("user_id", user.id)
          .maybeSingle();

        if (loadError) {
          throw new Error(loadError.message);
        }

        if (!active) return;

        if (data?.status === "completed") {
          onComplete?.();
          return;
        }

        const savedAnswers = (data?.answers || {}) as OnboardingAnswers;
        const savedMessages = (data?.messages || []) as Message[];

        setAnswers(savedAnswers);
        setMessages(savedMessages);

        const savedStep = steps.findIndex(
          (step) =>
            savedAnswers[step.field as keyof OnboardingAnswers] === undefined,
        );

        const nextStep =
          savedStep === -1 ? steps.length : savedStep;

        setStepIndex(nextStep);

        if (nextStep >= steps.length) {
          setShowReview(true);

          try {
            await calculateFitnessTargets();
          } catch (calculationError) {
            if (active) {
              setError(
                calculationError instanceof Error
                  ? calculationError.message
                  : "Could not calculate your fitness goals.",
              );
            }
          }

          return;
        }

        if (savedMessages.length === 0) {
          const welcomeResponse = await fetch("/api/onboarding", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              field: "welcome",
              answers: savedAnswers,
              name,
            }),
          });

          const welcomeData = await welcomeResponse.json();

          if (!welcomeResponse.ok) {
            throw new Error(
              welcomeData.error || "Could not start onboarding.",
            );
          }

          const firstMessages: Message[] = [
            {
              role: "assistant",
              content: welcomeData.question,
            },
          ];

          if (!active) return;

          setMessages(firstMessages);

          await saveProgress(
            user.id,
            savedAnswers,
            firstMessages,
          );
        } else if (
          savedMessages[savedMessages.length - 1]?.role === "user"
        ) {
          await askAI(
            user.id,
            name,
            steps[nextStep].field,
            savedAnswers,
            savedMessages,
          );
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong.",
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [
    supabase,
    saveProgress,
    askAI,
    calculateFitnessTargets,
    onComplete,
  ]);

  async function handleContinue() {
    if (!currentStep || saving) return;

    setError("");

    let value: string | number = inputValue.trim();

    if (!value) {
      setError("Please enter or select an answer.");
      return;
    }

    if (currentStep.type === "number") {
      const numberValue = Number(value);

      if (!Number.isFinite(numberValue)) {
        setError("Please enter a valid number.");
        return;
      }

      value = numberValue;
    }

    if (
      currentStep.field === "age" &&
      (Number(value) < 18 || Number(value) > 100)
    ) {
      setError("Please enter an age between 18 and 100.");
      return;
    }

    if (
      currentStep.field === "heightCm" &&
      (Number(value) < 100 || Number(value) > 250)
    ) {
      setError("Please enter a height between 100 and 250 cm.");
      return;
    }

    if (
      currentStep.field === "weightKg" &&
      (Number(value) < 30 || Number(value) > 300)
    ) {
      setError("Please enter a weight between 30 and 300 kg.");
      return;
    }

    if (
      currentStep.field === "targetWeightKg" &&
      (Number(value) < 30 || Number(value) > 300)
    ) {
      setError("Please enter a target weight between 30 and 300 kg.");
      return;
    }

    if (
      currentStep.field === "targetWeightKg" &&
      answers.goal === "lose" &&
      Number(value) >= Number(answers.weightKg)
    ) {
      setError(
        "For your weight-loss goal, your target weight must be lower than your current weight.",
      );
      return;
    }

    if (
      currentStep.field === "targetWeightKg" &&
      answers.goal === "lose" &&
      Number(value) / (Number(answers.heightCm) / 100) ** 2 < 18.5
    ) {
      setError(
        "That target weight is below the healthy range for your height. Please choose a higher one.",
      );
      return;
    }

    if (
      currentStep.field === "targetWeightKg" &&
      answers.goal === "gain" &&
      Number(value) <= Number(answers.weightKg)
    ) {
      setError(
        "For your muscle-gain goal, your target weight must be higher than your current weight.",
      );
      return;
    }

    if (
      currentStep.field === "workoutDays" &&
      (!Number.isInteger(Number(value)) ||
        Number(value) < 0 ||
        Number(value) > 7)
    ) {
      setError("Please enter a whole number between 0 and 7.");
      return;
    }

    setSaving(true);

    try {
      const nextAnswers = {
        ...answers,
        [currentStep.field]: value,
      } as OnboardingAnswers;

      const userMessage: Message = {
        role: "user",
        content:
          currentStep.field in selectOptions
            ? selectOptions[currentStep.field].find(
                (option) => option.value === value,
              )?.label || String(value)
            : String(value) +
                (currentStep.field === "age"
                  ? " years"
                  : currentStep.field === "heightCm"
                    ? " cm"
                    : currentStep.field === "weightKg" ||
                        currentStep.field === "targetWeightKg"
                      ? " kg"
                      : currentStep.field === "workoutDays"
                        ? " days per week"
                        : ""),
      };

      const nextMessages = [...messages, userMessage];

      setAnswers(nextAnswers);
      setMessages(nextMessages);
      setInputValue("");

      await saveProgress(userId, nextAnswers, nextMessages);

      const nextIndex = stepIndex + 1;

      if (nextIndex >= steps.length) {
        setStepIndex(steps.length);

        const finalMessages: Message[] = [
          ...nextMessages,
          {
            role: "assistant",
            content:
              "Great! I have collected your fitness information. I'm now calculating your personalized targets. You will be able to review everything before saving.",
          },
        ];

        setMessages(finalMessages);
        setShowReview(true);

        await saveProgress(
          userId,
          nextAnswers,
          finalMessages,
        );

        await calculateFitnessTargets();
      } else {
        setStepIndex(nextIndex);

        await askAI(
          userId,
          userName,
          steps[nextIndex].field,
          nextAnswers,
          nextMessages,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save your answer.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRetryCalculation() {
    try {
      await calculateFitnessTargets();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not calculate your fitness goals.",
      );
    }
  }

  async function handleConfirmGoals() {
    if (confirming || !targets) return;

    setError("");
    setConfirming(true);

    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          targets,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not save your fitness goals.",
        );
      }

      onComplete?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save your fitness goals.",
      );
    } finally {
      setConfirming(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-lime-400" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[80vh] w-full max-w-3xl items-center px-4 py-8">
      <section className="w-full overflow-hidden rounded-3xl border border-white/10 bg-[#111713] shadow-2xl">
        <div className="border-b border-white/10 p-5 sm:p-7">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lime-400/10 text-lime-400">
              <Sparkles className="h-6 w-6" />
            </div>

            <div>
              <h1 className="text-lg font-bold text-white">
                Your AI Fitness Setup
              </h1>
              <p className="text-sm text-gray-400">
                Let&apos;s build a plan around your goals.
              </p>
            </div>
          </div>

          <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-lime-400 transition-all"
              style={{
                width: `${
                  showReview
                    ? 100
                    : (stepIndex / steps.length) * 100
                }%`,
              }}
            />
          </div>

          <p className="mt-2 text-xs text-gray-400">
            {showReview
              ? "Information collected"
              : `Question ${Math.min(
                  stepIndex + 1,
                  steps.length,
                )} of ${steps.length}`}
          </p>
        </div>

        <div className="max-h-[48vh] space-y-5 overflow-y-auto p-5 sm:p-7">
          {messages.map((message, index) => (
            <div
              key={`${index}-${message.role}`}
              className={`flex ${
                message.role === "user"
                  ? "justify-end"
                  : "justify-start"
              }`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                  message.role === "user"
                    ? "bg-lime-400 font-medium text-black"
                    : "border border-white/10 bg-[#1b241d] text-gray-200"
                }`}
              >
                {message.content}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 p-5 sm:p-7">
          {showReview ? (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold text-white">
                Review your information
              </h2>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <ReviewItem
                  label="Age"
                  value={`${answers.age} years`}
                />

                <ReviewItem
                  label="Sex for calorie estimates"
                  value={
                    sexOptions.find(
                      (item) => item.value === answers.sexForCalorieEstimate,
                    )?.label || "Prefer not to say"
                  }
                />

                <ReviewItem
                  label="Height"
                  value={`${answers.heightCm} cm`}
                />

                <ReviewItem
                  label="Current weight"
                  value={`${answers.weightKg} kg`}
                />

                <ReviewItem
                  label="Fitness goal"
                  value={
                    goalOptions.find(
                      (item) => item.value === answers.goal,
                    )?.label || ""
                  }
                />

                <ReviewItem
                  label="Desired target weight"
                  value={`${answers.targetWeightKg} kg`}
                />

                <ReviewItem
                  label="Daily activity"
                  value={answers.activityLevel || ""}
                />

                <ReviewItem
                  label="Workout days"
                  value={`${answers.workoutDays} days per week`}
                />

                <ReviewItem
                  label="Dietary preference"
                  value={answers.dietaryPreference || ""}
                />
              </div>

              {calculating && (
                <div className="flex items-center gap-3 rounded-xl border border-lime-400/20 bg-lime-400/[0.05] p-4 text-sm text-lime-300">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Your AI Fitness Assistant is calculating your personalized targets...
                </div>
              )}

              {targets && (
                <div className="mt-6 space-y-4">
                  <div>
                    <h3 className="text-lg font-semibold text-lime-400">
                      Your AI-generated fitness targets
                    </h3>

                    <p className="mt-1 text-sm text-gray-400">
                      These recommendations were calculated using
                      your onboarding information.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <TargetCard
                      label="Daily calories"
                      value={`${targets.dailyCalories.toLocaleString()} kcal`}
                    />

                    <TargetCard
                      label="Target weight"
                      value={`${targets.targetWeightKg} kg`}
                    />

                    <TargetCard
                      label="Protein"
                      value={`${targets.dailyProtein} g`}
                    />

                    <TargetCard
                      label="Carbohydrates"
                      value={`${targets.dailyCarbs} g`}
                    />

                    <TargetCard
                      label="Fat"
                      value={`${targets.dailyFat} g`}
                    />

                    <TargetCard
                      label="Daily water"
                      value={`${targets.dailyWaterMl.toLocaleString()} ml`}
                    />
                  </div>

                  <div className="rounded-xl border border-lime-400/20 bg-lime-400/[0.05] p-4">
                    <h4 className="text-sm font-semibold text-lime-300">
                      Why AI recommended these targets
                    </h4>

                    <p className="mt-2 text-sm leading-6 text-gray-300">
                      {targets.reasoning}
                    </p>
                  </div>

                  <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-gray-400">
                    These are AI-generated estimates for general
                    fitness planning, not medical advice. Individual
                    needs can vary. You can adjust your goals later
                    from your Profile page.
                  </p>
                </div>
              )}

              {!targets && !calculating && (
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-sm text-gray-300">
                    Your information is saved. We could not finish
                    calculating your targets yet.
                  </p>

                  <button
                    type="button"
                    onClick={handleRetryCalculation}
                    className="mt-3 inline-flex items-center gap-2 rounded-lg bg-lime-400 px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-lime-300"
                  >
                    Retry AI calculation
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            currentStep && (
              <div className="space-y-4">
                <label
                  htmlFor="onboarding-answer"
                  className="block text-sm font-medium text-gray-300"
                >
                  {currentStep.label}
                </label>

                {currentStep.field in selectOptions ? (
                  <div className="grid gap-2">
                    {selectOptions[currentStep.field].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={inputValue === option.value}
                        onClick={() => setInputValue(option.value)}
                        className={`rounded-xl border p-3 text-left text-sm transition ${
                          inputValue === option.value
                            ? "border-lime-400 bg-lime-400/10 text-lime-300"
                            : "border-white/10 bg-white/[0.03] text-gray-300 hover:border-white/30"
                        }`}
                      >
                        {option.label}

                        {inputValue === option.value && (
                          <Check className="float-right h-4 w-4" />
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    id="onboarding-answer"
                    maxLength={150}
                    type={
                      currentStep.type === "number"
                        ? "number"
                        : "text"
                    }
                    min={
                      currentStep.type === "number" ? 0 : undefined
                    }
                    step={
                      currentStep.field === "heightCm" ||
                      currentStep.field === "weightKg" ||
                      currentStep.field === "targetWeightKg"
                        ? "0.1"
                        : "1"
                    }
                    value={inputValue}
                    onChange={(event) =>
                      setInputValue(event.target.value)
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        handleContinue();
                      }
                    }}
                    placeholder={
                      currentStep.field === "dietaryPreference"
                        ? "e.g. No specific preference"
                        : currentStep.field === "targetWeightKg"
                          ? "Enter your desired weight in kg"
                          : "Type your answer"
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#1b241d] px-4 py-3 text-white outline-none placeholder:text-gray-400 focus:border-lime-400"
                  />
                )}
              </div>
            )
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm text-red-400">
              {error}
            </p>
          )}

          {showReview ? (
            targets ? (
              <button
                type="button"
                onClick={handleConfirmGoals}
                disabled={confirming || calculating}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-5 py-3 font-semibold text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {confirming ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving your profile...
                  </>
                ) : (
                  <>
                    Confirm & Save Goals
                    <Check className="h-4 w-4" />
                  </>
                )}
              </button>
            ) : null
          ) : (
            <button
              type="button"
              onClick={handleContinue}
              disabled={saving || !inputValue.trim()}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-5 py-3 font-semibold text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          )}

          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              disabled={saving || confirming}
              className="mt-3 min-h-11 w-full rounded-xl text-sm text-gray-400 hover:text-white disabled:opacity-50"
            >
              Set up later
            </button>
          )}

          <p className="mt-3 text-center text-xs leading-5 text-gray-400">
            Your answers are sent to an AI service to create your suggestions.
          </p>
        </div>
      </section>
    </div>
  );
}

function ReviewItem({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="mt-1 text-sm font-medium text-white">{value}</p>
    </div>
  );
}

function TargetCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-lime-400/20 bg-lime-400/[0.05] p-3">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="mt-1 text-lg font-bold text-lime-400">
        {value}
      </p>
    </div>
  );
}