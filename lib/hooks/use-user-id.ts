"use client";

import { useEffect, useState } from "react";

import { createClient } from "@/lib/supabase/client";

/** The signed-in user's id, null when signed out, undefined while loading. */
export function useUserId() {
  const [userId, setUserId] = useState<string | null>();

  useEffect(() => {
    const {
      data: { subscription },
    } = createClient().auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  return userId;
}
