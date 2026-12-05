"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

import { Dialog } from "@/components/ui/dialog";
import { setAfterSignOut } from "@/lib/after-sign-out";
import { useUserId } from "@/lib/hooks/use-user-id";
import { forgetUser, offlineState } from "@/lib/offline/offline";
import { unsubscribeHere } from "@/lib/push";
import { createClient } from "@/lib/supabase/client";

const WORD = "DELETE";

/** Removes the account and everything saved with it, for good. */
export function DeleteAccount() {
  const userId = useUserId();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!userId || typed.trim().toUpperCase() !== WORD) return;
    setBusy(true);
    setError("");

    try {
      if (!navigator.onLine) throw new Error("You're offline. Connect to the internet to delete your account.");

      const supabase = createClient();

      // Storage is not cleared by the database, so photos go first.
      const bucket = supabase.storage.from("progress-photos");
      const { data: folders } = await bucket.list(userId, { limit: 1000 });
      for (const folder of folders ?? []) {
        const { data: files } = await bucket.list(`${userId}/${folder.name}`, { limit: 100 });
        const paths = (files ?? []).map((file) => `${userId}/${folder.name}/${file.name}`);
        if (paths.length) await bucket.remove(paths);
      }

      await unsubscribeHere(supabase);
      const { error: deleteError } = await supabase.rpc("delete_my_account");
      if (deleteError) {
        throw new Error(
          /two-factor/i.test(deleteError.message)
            ? "Enter your two-factor code first: log out and log in again."
            : "Your account could not be deleted. Please try again.",
        );
      }

      // Nothing of the account stays on this device either.
      await forgetUser(userId);
      try {
        for (const key of Object.keys(localStorage)) if (key.startsWith("fitai:")) localStorage.removeItem(key);
        sessionStorage.clear();
      } catch {
        // Storage is blocked, so nothing was kept.
      }
      // Signing out also sends the app to a page: the same one.
      setAfterSignOut("/login?deleted=1");
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      window.location.replace("/login?deleted=1");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your account could not be deleted.");
      setBusy(false);
    }
  }

  const pending = offlineState().pending;

  return (
    <section className="rounded-2xl border border-red-400/20 bg-[#111512] p-5 sm:p-6">
      <h2 className="font-bold text-white">Delete account</h2>
      <p className="mt-1 text-xs leading-5 text-zinc-400">
        Removes your account and everything saved with it: profile, meals, water,
        weight, activities, workouts and plans. This cannot be undone.
      </p>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setTyped("");
          setError("");
        }}
        disabled={!userId}
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-red-400/40 px-4 text-sm font-semibold text-red-300 hover:bg-red-400/10 disabled:opacity-40"
      >
        <Trash2 size={16} aria-hidden="true" /> Delete my account
      </button>

      {open && (
        <Dialog labelledBy="delete-account-title" onClose={() => setOpen(false)} locked={busy} className="max-w-md">
          <h2 id="delete-account-title" className="text-lg font-bold text-white">
            Delete your account?
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-300">
            Everything you saved in FitAI Coach is removed for good. Download it
            first with <strong>Export my data</strong> if you want a copy.
          </p>
          {pending > 0 && (
            <p className="mt-2 text-sm leading-6 text-amber-200">
              {pending} {pending === 1 ? "entry is" : "entries are"} not sent yet
              and will be lost too.
            </p>
          )}
          <label className="mt-4 block text-sm font-semibold text-white">
            Type {WORD} to confirm
            <input
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              className="mt-2 min-h-11 w-full rounded-xl border border-white/10 bg-[#0c0f0d] px-3 text-base font-normal text-white outline-none focus:border-red-300"
            />
          </label>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={busy}
              className="min-h-12 rounded-xl border border-white/10 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-40"
            >
              Keep my account
            </button>
            <button
              type="button"
              onClick={remove}
              disabled={busy || typed.trim().toUpperCase() !== WORD}
              className="min-h-12 rounded-xl bg-red-400 text-sm font-bold text-zinc-950 hover:bg-red-300 disabled:opacity-40"
            >
              {busy ? "Deleting…" : "Delete forever"}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
