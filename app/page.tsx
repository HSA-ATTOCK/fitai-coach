import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Dumbbell,
  MessageCircle,
  Sparkles,
  Target,
  Utensils,
} from "lucide-react";

import { LegalLinks } from "@/components/legal/legal-page";
import { InstallButton } from "@/components/pwa/install-app";
import { ExerciseFigure } from "@/components/workout/exercise-figure";
import { CATEGORIES, EXERCISES, inGroup } from "@/lib/workout/exercises";

const HOME = EXERCISES.filter((exercise) => inGroup(exercise, "home"));
const HOME_COUNT = HOME.length;
const HOME_PREVIEW = ["push-ups", "bodyweight-squat", "glute-bridge"].flatMap(
  (id) => HOME.find((exercise) => exercise.id === id) ?? [],
);

const features = [
  {
    icon: MessageCircle,
    title: "AI assistant",
    description:
      "Describe a meal or workout in your own words, check the estimate, then save it.",
    href: "/dashboard",
    label: "Ask the assistant",
  },
  {
    icon: Dumbbell,
    title: "Guided workouts",
    description: `${EXERCISES.length} illustrated exercises, your own plans, and a rest timer after every set.`,
    href: "/exercise",
    label: "Start training",
  },
  {
    icon: Utensils,
    title: "Nutrition tracking",
    description:
      "Review meals, calories and macronutrients, ingredient by ingredient.",
    href: "/food-history",
    label: "Open food history",
  },
  {
    icon: BarChart3,
    title: "Progress analytics",
    description:
      "See weight trends, training time and how consistent your nutrition is.",
    href: "/progress",
    label: "View progress",
  },
  {
    icon: Target,
    title: "Personal goals",
    description: "Set a target weight and daily calorie, macro and water goals.",
    href: "/profile",
    label: "Manage goals",
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-6xl space-y-12 py-2 sm:py-10">
      <section className="relative overflow-hidden rounded-3xl border border-lime-300/15 bg-gradient-to-br from-lime-300/10 via-[#151a15] to-[#101211] p-6 sm:p-12">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-lime-300/10 blur-3xl" />

        <div className="relative max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-lime-300/20 bg-lime-300/5 px-3 py-2 text-xs font-medium text-lime-300">
            <Sparkles size={15} aria-hidden="true" />
            Your personal fitness companion
          </div>

          <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
            Build better habits.
            <span className="block text-lime-300">Track your progress.</span>
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-7 text-zinc-400 sm:text-lg">
            Log food, train with guided workouts and watch your progress, all in
            one place.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-lime-300 px-5 py-3 font-semibold text-zinc-950 transition hover:bg-lime-200"
            >
              Get started <ArrowRight size={18} aria-hidden="true" />
            </Link>

            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-3 font-medium text-white transition hover:bg-white/10"
            >
              Open dashboard
            </Link>

            <InstallButton />
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold sm:text-3xl">
          Train any muscle group
        </h2>
        <div className="mt-5">
          <Link
            href="/exercise/build?category=home"
            className="group flex items-center gap-4 overflow-hidden rounded-2xl border border-lime-300/25 bg-gradient-to-r from-lime-300/[0.09] to-[#111512] p-4 transition hover:border-lime-300/50 sm:p-5"
          >
            <span className="flex shrink-0 -space-x-3">
              {HOME_PREVIEW.map((exercise) => (
                <span
                  key={exercise.id}
                  className="flex h-16 w-16 items-center overflow-hidden rounded-2xl border border-white/10 bg-[#151a16] sm:h-20 sm:w-20"
                >
                  <ExerciseFigure exercise={exercise} className="w-full" />
                </span>
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-bold text-white group-hover:text-lime-300">
                Home workouts
              </span>
              <span className="mt-1 block text-xs leading-5 text-zinc-400">
                {HOME_COUNT} exercises with no gym: your body, or dumbbells, a band
                or a kettlebell.
              </span>
            </span>
            <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-lime-300" />
          </Link>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3">
          {CATEGORIES.map((category) => {
            const exercise = EXERCISES.find(
              (item) => item.category === category.id,
            );

            return (
              <Link
                key={category.id}
                href={`/exercise/build?category=${category.id}`}
                className="rounded-2xl border border-white/[0.07] bg-[#111512] p-3 text-center sm:p-4 transition hover:border-lime-300/40"
              >
                {exercise && (
                  <ExerciseFigure
                    exercise={exercise}
                    className="mx-auto w-full max-w-[130px]"
                  />
                )}
                <span className="mt-2 block text-sm font-bold">
                  {category.name}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold sm:text-3xl">
          Everything you need to stay on track
        </h2>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;

            return (
              <article
                key={feature.href}
                className="flex flex-col rounded-2xl border border-white/10 bg-[#111412] p-6 transition hover:border-lime-300/30"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-lime-300/10 text-lime-300">
                  <Icon size={24} aria-hidden="true" />
                </div>

                <h3 className="mt-5 text-lg font-bold">{feature.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-6 text-zinc-400">
                  {feature.description}
                </p>

                <Link
                  href={feature.href}
                  className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-lime-300 hover:text-lime-200"
                >
                  {feature.label} <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-white/10 pt-4">
        <LegalLinks />
      </footer>
    </div>
  );
}
