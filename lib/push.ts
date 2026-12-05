import type { SupabaseClient } from "@supabase/supabase-js";

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/** What this phone or browser can do with notifications. */
export type PushSupport = "ready" | "not-set-up" | "install-first" | "unsupported";

export function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function pushSupport(): PushSupport {
  if (!VAPID_PUBLIC_KEY) return "not-set-up";
  // On iPhone and iPad, notifications work only for apps added to the home screen.
  if (isIos() && !isInstalled()) return "install-first";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return "ready";
}

/** The VAPID key as the push service wants it. */
export function keyBytes(base64url: string) {
  const padded = (base64url + "=".repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function registration() {
  const ready = navigator.serviceWorker.ready;
  // The service worker starts with the app; do not wait forever for it.
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("The app is still starting. Please try again.")), 8000));
  return Promise.race([ready, timeout]);
}

export async function currentSubscription() {
  if (pushSupport() !== "ready") return null;
  return (await registration()).pushManager.getSubscription();
}

/** Asks for permission and saves this phone for reminders. */
export async function subscribeHere(supabase: SupabaseClient) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked for FitAI. Allow them in your phone's settings, then try again."
        : "Please allow notifications to get reminders.",
    );
  }

  const reg = await registration();
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const json = subscription.toJSON();

  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  if (error) throw new Error("This phone could not be saved for reminders. Please try again.");
  return subscription;
}

/** Stops reminders on this phone. Used on sign-out too, so the next person does not get them. */
export async function unsubscribeHere(supabase: SupabaseClient) {
  try {
    if (!("serviceWorker" in navigator)) return;
    const reg = await Promise.race([
      navigator.serviceWorker.getRegistration(),
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 2000)),
    ]);
    const subscription = await reg?.pushManager?.getSubscription();
    if (!subscription) return;
    await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
    await subscription.unsubscribe();
  } catch (error) {
    console.error("Reminders could not be stopped on this phone:", error);
  }
}
