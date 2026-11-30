"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, Sparkles } from "lucide-react";
import { AiText } from "@/components/ui/ai-text";
import { Dialog } from "@/components/ui/dialog";
import { targetWeightProblem } from "@/lib/onboarding";
import { createClient } from "@/lib/supabase/client";
import { getSignedInUser } from "@/lib/supabase/user";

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
  field?: string;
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

// Used when the AI cannot answer, so setup never stops on a question.
const fallbackQuestions: Record<string, string> = {
  welcome:
    "Welcome to FitAI Coach! A few quick questions will help personalize your plan. How old are you?",
  age: "How old are you?",
  sexForCalorieEstimate:
    "Which option should be used for calorie estimates? This is optional.",
  heightCm: "How tall are you, in centimeters?",
  weightKg: "What is your current weight, in kilograms?",
  goal: "What is your main fitness goal?",
  targetWeightKg: "What weight would you like to reach, in kilograms?",
  activityLevel: "How active are you on a typical day, outside workouts?",
  workoutDays: "How many days per week do you expect to exercise, from 0 to 7?",
  dietaryPreference:
    "Do you have any dietary preferences? You can say no specific preference.",
};

// After this the prepared question is used instead.
const QUESTION_WAIT_MS = 6000;

async function fetchQuestion(
  field: string,
  answers: OnboardingAnswers,
  name: string,
) {
  try {
    const response = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ field, answers, name }),
      signal: AbortSignal.timeout(QUESTION_WAIT_MS),
    });
    const data: { question?: string } = await response.json();

    if (response.ok && data.question) return data.question;
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "TimeoutError")) {
      console.error("Onboarding question failed:", error);
    }
  }

  return fallbackQuestions[field];
}

export default function FitnessOnboarding({
  onComplete,
}: {
  onComplete?: () => void;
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
  // True from sending an answer until the next question is ready.
  const [waiting, setWaiting] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  // Questions requested early, so they are ready when they are needed.
  const upcoming = useRef(new Map<string, Promise<string>>());
  const [calculating, setCalculating] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [error, setError] = useState("");
  const [showReview, setShowReview] = useState(false);
  const [targets, setTargets] = useState<FitnessTargets | null>(null);

  // The answer being corrected, if any.
  const [editing, setEditing] = useState<string | null>(null);

  const currentStep = editing
    ? steps.find((step) => step.field === editing)
    : steps[stepIndex];

  // Setup is required, so the app menus stay hidden until it is done.
  useLayoutEffect(() => {
    document.body.dataset.setup = "true";
    return () => {
      delete document.body.dataset.setup;
    };
  }, []);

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
      nextStep: number,
      currentAnswers: OnboardingAnswers,
      currentMessages: Message[],
    ) => {
      const { field } = steps[nextStep];
      const question = await (upcoming.current.get(field) ??
        fetchQuestion(field, currentAnswers, name));
      upcoming.current.delete(field);

      const nextMessages: Message[] = [
        ...currentMessages,
        { role: "assistant", content: question },
      ];

      // Set together, so the question and its input appear at the same time.
      setMessages(nextMessages);
      setStepIndex(nextStep);
      setWaiting(false);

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
        const user = await getSignedInUser(supabase);
        if (!user) return; // Signing out: the login page is opening.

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
          const question = await fetchQuestion("welcome", savedAnswers, name);

          const firstMessages: Message[] = [
            {
              role: "assistant",
              content: question,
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
            nextStep,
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

  // Ask for the next question while the current one is being answered.
  useEffect(() => {
    if (loading || waiting || editing) return;

    const next = steps.find(
      (step, index) => index > stepIndex && answers[step.field] === undefined,
    );

    if (next && !upcoming.current.has(next.field)) {
      upcoming.current.set(
        next.field,
        fetchQuestion(next.field, answers, userName),
      );
    }
  }, [loading, waiting, editing, stepIndex, answers, userName]);

  const firstUnanswered = (value: OnboardingAnswers) =>
    steps.findIndex((step) => value[step.field] === undefined);

  function startEdit(field: string) {
    const value = answers[field as keyof OnboardingAnswers];
    setError("");
    setShowReview(false);
    setEditing(field);
    setInputValue(value === undefined ? "" : String(value));
  }

  function cancelEdit() {
    setError("");
    setEditing(null);
    setInputValue("");
    if (firstUnanswered(answers) === -1) setShowReview(true);
  }

  // Saves a corrected answer, then returns to the open question or the review.
  async function saveEdit(nextAnswers: OnboardingAnswers, userMessage: Message) {
    const problem =
      nextAnswers.targetWeightKg === undefined
        ? null
        : targetWeightProblem(nextAnswers);

    // Changing the goal, weight or height can make the old target wrong.
    if (problem) delete nextAnswers.targetWeightKg;

    const next = firstUnanswered(nextAnswers);
    const nextMessages: Message[] = [
      ...messages,
      { role: "assistant", content: fallbackQuestions[userMessage.field ?? ""] },
      { role: "user", content: userMessage.content },
    ];

    if (next !== -1) {
      nextMessages.push({
        role: "assistant",
        content: problem
          ? `${problem} ${fallbackQuestions.targetWeightKg}`
          : fallbackQuestions[steps[next].field],
      });
    }

    await saveProgress(userId, nextAnswers, nextMessages);

    setAnswers(nextAnswers);
    setMessages(nextMessages);
    setEditing(null);
    setInputValue("");
    setTargets(null);
    setWaiting(false);

    if (next === -1) {
      setStepIndex(steps.length);
      setShowReview(true);
      await calculateFitnessTargets();
    } else {
      setStepIndex(next);
    }
  }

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

    if (currentStep.field === "targetWeightKg") {
      const problem = targetWeightProblem({
        ...answers,
        targetWeightKg: Number(value),
      });

      if (problem) {
        setError(problem);
        return;
      }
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
    setWaiting(true);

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

      if (editing) {
        await saveEdit(nextAnswers, { ...userMessage, field: editing });
        return;
      }

      const nextMessages = [...messages, userMessage];

      setAnswers(nextAnswers);
      setMessages(nextMessages);
      setInputValue("");

      try {
        await saveProgress(userId, nextAnswers, nextMessages);
      } catch (saveError) {
        // Put the answer back so it can be sent again.
        setAnswers(answers);
        setMessages(messages);
        setInputValue(inputValue);
        throw saveError;
      }

      // Skips questions that already have an answer after a correction.
      const nextIndex = firstUnanswered(nextAnswers);

      if (nextIndex === -1) {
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
        setWaiting(false);

        await saveProgress(
          userId,
          nextAnswers,
          finalMessages,
        );

        await calculateFitnessTargets();
      } else {
        await askAI(
          userId,
          userName,
          nextIndex,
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
      setWaiting(false);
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

  // Keep the newest message in view without moving the page.
  useEffect(() => {
    const list = listRef.current;
    list?.scrollTo({ top: list.scrollHeight, behavior: "smooth" });
  }, [messages.length, waiting, loading, editing]);

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-lime-400" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-[80vh] w-full max-w-3xl items-center py-2 sm:px-4 sm:py-8">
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
              : editing
                ? "Changing your answer"
                : `Question ${Math.min(
                  stepIndex + 1,
                  steps.length,
                )} of ${steps.length}`}
          </p>
        </div>

        <div
          ref={listRef}
          aria-live="polite"
          className="max-h-[48vh] space-y-5 overflow-y-auto p-5 sm:p-7"
        >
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
                {message.role === "assistant" ? (
                  <AiText>{message.content}</AiText>
                ) : (
                  message.content
                )}
              </div>
            </div>
          ))}

          {editing && !waiting && (
            <div className="w-fit max-w-[90%] rounded-2xl border border-white/10 bg-[#1b241d] px-4 py-3 text-sm leading-6 text-gray-200">
              {fallbackQuestions[editing]}
            </div>
          )}

          {waiting && (
            <p className="flex w-fit items-center gap-2 rounded-2xl border border-white/10 bg-[#1b241d] px-4 py-3 text-sm text-gray-300">
              <Loader2 className="h-4 w-4 animate-spin text-lime-400" />
              FitAI is typing...
            </p>
          )}
        </div>

        <div
          className={`border-t border-white/10 p-5 sm:p-7 ${waiting || showReview ? "hidden" : ""}`}
        >
          {currentStep && (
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
                    key={currentStep.field}
                    id="onboarding-answer"
                    autoFocus={stepIndex > 0}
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
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm text-red-400">
              {error}
            </p>
          )}

            <button
              type="button"
              onClick={handleContinue}
              disabled={saving || !inputValue.trim()}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-5 py-3 font-semibold text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>

          {(editing || stepIndex > 0) && (
            <button
              type="button"
              onClick={() =>
                editing ? cancelEdit() : startEdit(steps[stepIndex - 1].field)
              }
              disabled={saving}
              className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm text-gray-300 hover:text-white disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
              {editing ? "Cancel change" : "Back"}
            </button>
          )}

          <p className="mt-3 text-center text-xs leading-5 text-gray-400">
            Your answers are sent to an AI service to create your suggestions.
          </p>
        </div>
      </section>

      {showReview && (
        <Dialog
          labelledBy="review-title"
          locked
          startAtTop
          onClose={() => {}}
          className="max-w-2xl backdrop:bg-black/35! backdrop:backdrop-blur-md"
        >
          <div className="space-y-4">
            <h2
              id="review-title"
              className="text-lg font-semibold text-white"
            >
              Review your information
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <ReviewItem
                label="Age"
                disabled={calculating || confirming}
                onEdit={() => startEdit("age")}
                value={`${answers.age} years`}
              />

              <ReviewItem
                label="Sex for calorie estimates"
                disabled={calculating || confirming}
                onEdit={() => startEdit("sexForCalorieEstimate")}
                value={
                  sexOptions.find(
                    (item) => item.value === answers.sexForCalorieEstimate,
                  )?.label || "Prefer not to say"
                }
              />

              <ReviewItem
                label="Height"
                disabled={calculating || confirming}
                onEdit={() => startEdit("heightCm")}
                value={`${answers.heightCm} cm`}
              />

              <ReviewItem
                label="Current weight"
                disabled={calculating || confirming}
                onEdit={() => startEdit("weightKg")}
                value={`${answers.weightKg} kg`}
              />

              <ReviewItem
                label="Fitness goal"
                disabled={calculating || confirming}
                onEdit={() => startEdit("goal")}
                value={
                  goalOptions.find(
                    (item) => item.value === answers.goal,
                  )?.label || ""
                }
              />

              <ReviewItem
                label="Desired target weight"
                disabled={calculating || confirming}
                onEdit={() => startEdit("targetWeightKg")}
                value={`${answers.targetWeightKg} kg`}
              />

              <ReviewItem
                label="Daily activity"
                disabled={calculating || confirming}
                onEdit={() => startEdit("activityLevel")}
                value={answers.activityLevel || ""}
              />

              <ReviewItem
                label="Workout days"
                disabled={calculating || confirming}
                onEdit={() => startEdit("workoutDays")}
                value={`${answers.workoutDays} days per week`}
              />

              <ReviewItem
                label="Dietary preference"
                disabled={calculating || confirming}
                onEdit={() => startEdit("dietaryPreference")}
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
                    Your suggested fitness targets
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
                    Why these targets
                  </h4>

                  <p className="mt-2 text-sm leading-6 text-gray-300">
                    <AiText>{targets.reasoning}</AiText>
                  </p>
                </div>

                <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs leading-5 text-gray-400">
                  These are estimates for general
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
                  Retry calculation
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <div className="sticky bottom-0 -mx-5 -mb-5 mt-5 space-y-2 border-t border-white/10 bg-[#171b18] p-5 sm:-mx-6 sm:-mb-6 sm:px-6">
            {error && (
              <p role="alert" className="text-sm text-red-400">
                {error}
              </p>
            )}

            {targets && (
              <button
                type="button"
                onClick={handleConfirmGoals}
                disabled={confirming || calculating}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-5 py-3 font-semibold text-black transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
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
            )}

            <button
              type="button"
              onClick={() => startEdit(steps[steps.length - 1].field)}
              disabled={calculating || confirming}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl text-sm text-gray-300 hover:text-white disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to questions
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function ReviewItem({
  label,
  value,
  disabled,
  onEdit,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onEdit: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="min-w-0">
        <p className="text-xs text-gray-400">{label}</p>
        <p className="mt-1 break-words text-sm font-medium text-white">
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        disabled={disabled}
        aria-label={`Edit ${label}`}
        className="min-h-11 shrink-0 rounded-lg px-3 text-xs font-bold text-lime-300 hover:bg-lime-300/10 disabled:opacity-40"
      >
        Edit
      </button>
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