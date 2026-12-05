/** Sends a browser error to the owner. Each different error once per page load. */
const sent = new Set<string>();

// Not bugs in the app: lost connections, browser extensions, cancelled loads.
const IGNORE =
  /failed to fetch|load failed|networkerror|network request failed|aborterror|the user aborted|resizeobserver loop|^script error\.?$|extension:\/\/|chunkloaderror|loading chunk/i;

export function reportClientError(error: unknown, source: "browser" | "page" | "app" = "browser") {
  if (typeof window === "undefined" || !navigator.onLine) return;

  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : JSON.stringify(error)?.slice(0, 300) ?? "Unknown error";
  const stack = error instanceof Error ? (error.stack ?? null) : null;

  if (!message || IGNORE.test(message) || (stack && /extension:\/\//.test(stack))) return;
  if (sent.has(message) || sent.size >= 10) return;
  sent.add(message);

  void fetch("/api/errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      source,
      message: message.slice(0, 1000),
      stack: stack?.slice(0, 4000) ?? null,
      url: window.location.pathname,
    }),
    // Still sent when the page is closing.
    keepalive: true,
  }).catch(() => undefined);
}
