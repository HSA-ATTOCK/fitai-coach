"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";

import { onDataUpdated } from "@/lib/data-events";
import { useUserId } from "@/lib/hooks/use-user-id";
import { createClient } from "@/lib/supabase/client";

/** Offers a workout plan to people who have none yet. */
export function PlanPrompt() {
  const userId = useUserId();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;

    const check = async () => {
      const { data, error } = await createClient()
        .from("workout_plans")
        .select("id")
        .eq("user_id", userId)
        .limit(1);
      if (active && !error) setShow((data ?? []).length === 0);
    };

    void check();
    const unsubscribe = onDataUpdated(() => void check());
    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  if (!show) return null;

  return (
    <Link
      href="/exercise?plan=new"
      className="group flex items-center gap-3 rounded-2xl border border-lime-300/25 bg-gradient-to-r from-lime-300/[0.1] to-[#111512] p-4 transition hover:border-lime-300/50"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lime-300 text-zinc-950">
        <Sparkles size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-white group-hover:text-lime-300">
          Get your workout plan
        </span>
        <span className="mt-0.5 block text-xs leading-5 text-zinc-400">
          Made for your goal and your week, at home or in a gym.
        </span>
      </span>
      <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-lime-300" />
    </Link>
  );
}
