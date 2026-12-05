import "server-only";

import webpush from "web-push";

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  kind: string;
}

let ready: boolean | null = null;

/** True when the VAPID keys are set, so that notifications can be sent. */
export function pushReady() {
  if (ready !== null) return ready;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return (ready = false);
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://fit.haidersajjad.com", publicKey, privateKey);
  return (ready = true);
}

/**
 * Sends one notification. Returns "gone" when the phone no longer accepts
 * them, so that its subscription can be forgotten.
 */
export async function sendPush(target: PushTarget, message: PushMessage): Promise<"sent" | "gone" | "failed"> {
  try {
    await webpush.sendNotification(
      { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
      JSON.stringify(message),
      // A reminder that arrives hours late is no help.
      { TTL: 3600, urgency: "normal", timeout: 10_000 },
    );
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("Notification not sent:", status ?? error);
    return "failed";
  }
}
