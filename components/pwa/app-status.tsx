"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { CloudUpload, TriangleAlert, WifiOff, X } from "lucide-react";

import { notifyDataUpdated } from "@/lib/data-events";
import { useUserId } from "@/lib/hooks/use-user-id";
import {
  dismissRefused,
  downloadCopy,
  flushOutbox,
  loadOfflineState,
  offlineState,
  onOfflineState,
} from "@/lib/offline/offline";
import { isInstalled } from "@/lib/pwa";
import { isPublicPath } from "@/lib/public-paths";
import { reportClientError } from "@/lib/report-client";

const NOTHING = { pending: 0, refused: 0, syncing: false };

function subscribe(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);

  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

const entries = (count: number) =>
  `${count} ${count === 1 ? "entry" : "entries"}`;

/** Keeps the app usable offline, and says what is waiting to be saved. */
export function AppStatus() {
  const pathname = usePathname();
  const userId = useUserId();
  const inApp = !isPublicPath(pathname);

  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const { pending, refused, syncing } = useSyncExternalStore(
    onOfflineState,
    offlineState,
    () => NOTHING,
  );

  useEffect(() => {
    // A cache would hide changes while developing.
    if (process.env.NODE_ENV !== "production") return;

    navigator.serviceWorker
      ?.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((error) => console.error("Offline support failed:", error));

    // Asks phones not to clear the installed app's data.
    if (isInstalled()) void navigator.storage?.persist?.();
  }, []);

  useEffect(() => {
    if (!userId || !inApp) return;
    void loadOfflineState(userId);
    if (!online) return;

    // First what is waiting, then, once the page is calm, a fresh copy.
    void flushOutbox();
    const copy = window.setTimeout(() => {
      void downloadCopy(process.env.NEXT_PUBLIC_SUPABASE_URL!);

      if (process.env.NODE_ENV === "production") {
        void navigator.serviceWorker?.ready.then((registration) =>
          registration.active?.postMessage("keep-pages"),
        );
      }
    }, 2500);

    return () => window.clearTimeout(copy);
  }, [userId, inApp, online]);

  // Errors nothing else caught are reported to the owner.
  useEffect(() => {
    // Only errors from FitAI's own code. Browsers and extensions add scripts
    // of their own, which have another address or none at all.
    const ours = (where: string | undefined) => Boolean(where?.includes(window.location.origin));
    const onError = (event: ErrorEvent) => {
      const stack = event.error instanceof Error ? event.error.stack : undefined;
      if (!ours(event.filename) && !ours(stack)) return;
      reportClientError(event.error ?? event.message);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const stack = event.reason instanceof Error ? event.reason.stack : undefined;
      if (stack && !ours(stack)) return;
      reportClientError(event.reason);
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    // Pages that were opened offline show the latest records again.
    const refresh = () => void flushOutbox().then(notifyDataUpdated);
    const visible = () => {
      if (document.visibilityState === "visible") void flushOutbox();
    };

    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", visible);

    return () => {
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);

  // A connection can be there without working, so it is tried again.
  useEffect(() => {
    if (pending === 0 || !online) return;
    const timer = window.setInterval(() => void flushOutbox(), 30000);
    return () => window.clearInterval(timer);
  }, [pending, online]);

  const bar =
    "flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-semibold text-zinc-950";

  return (
    <div role="status">
      {!online ? (
        <p className={`${bar} bg-amber-200`}>
          <WifiOff size={15} aria-hidden="true" className="shrink-0" />
          {pending > 0
            ? `Offline. ${entries(pending)} saved on this device, sent later.`
            : "You're offline. You can still use the app and log."}
        </p>
      ) : (
        pending > 0 && (
          <p className={`${bar} bg-lime-200`}>
            <CloudUpload size={15} aria-hidden="true" className="shrink-0" />
            {syncing
              ? `Sending ${entries(pending)}…`
              : `${entries(pending)} waiting to be sent.`}
          </p>
        )
      )}

      {refused > 0 && (
        <p className={`${bar} bg-red-200`}>
          <TriangleAlert size={15} aria-hidden="true" className="shrink-0" />
          {entries(refused)} could not be saved. Please add{" "}
          {refused === 1 ? "it" : "them"} again.
          <button
            type="button"
            aria-label="Hide this message"
            onClick={dismissRefused}
            className="-my-2 flex h-11 w-11 shrink-0 items-center justify-center"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </p>
      )}
    </div>
  );
}
