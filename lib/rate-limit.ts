/**
 * Sliding-window limiter held in this server process. It stops one account
 * from running up AI costs, but each server instance counts separately and a
 * restart clears it. Use a shared store if a strict limit is needed.
 */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return function check(key: string, now = Date.now()) {
    const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);

    if (recent.length >= limit) {
      hits.set(key, recent);
      return { ok: false, retryAfterMs: recent[0] + windowMs - now };
    }

    hits.set(key, [...recent, now]);

    // Forget idle keys so the map cannot grow without bound.
    if (hits.size > 5000) {
      for (const [other, times] of hits) {
        if (times.every((time) => now - time >= windowMs)) hits.delete(other);
      }
    }

    return { ok: true, retryAfterMs: 0 };
  };
}
