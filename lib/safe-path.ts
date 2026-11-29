const ORIGIN = "https://internal.invalid";

/**
 * Returns an internal path, or the fallback if the value could leave the site.
 * Parsing matters: browsers read "/\evil.com" and "/<tab>/evil.com" as another
 * host, so checking the first characters is not enough.
 */
export function safePath(value: string | null | undefined, fallback: string) {
  if (!value?.startsWith("/")) return fallback;

  try {
    const url = new URL(value, ORIGIN);
    const path = `${url.pathname}${url.search}${url.hash}`;

    return url.origin === ORIGIN && !path.startsWith("//") ? path : fallback;
  } catch {
    return fallback;
  }
}
