/**
 * Simple fixed-window rate limit per key (IP), in memory. On Vercel each function instance has
 * its own memory, so this limits per instance, not globally: enough to slow down casual abuse.
 */
export interface RateLimiter {
  /** True if the request is allowed. */
  check(key: string, now?: number): boolean;
}

export function createRateLimiter(limit: number, windowMs: number, maxKeys = 10_000): RateLimiter {
  const hits = new Map<string, { start: number; count: number }>();
  return {
    check(key: string, now = Date.now()): boolean {
      const entry = hits.get(key);
      if (!entry || now - entry.start >= windowMs) {
        if (hits.size >= maxKeys) {
          for (const [k, v] of hits) if (now - v.start >= windowMs) hits.delete(k);
          if (hits.size >= maxKeys) hits.clear();
        }
        hits.set(key, { start: now, count: 1 });
        return true;
      }
      entry.count++;
      return entry.count <= limit;
    },
  };
}

/** Client IP from proxy headers (Vercel sets x-forwarded-for). "unknown" when absent. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return headers.get("x-real-ip")?.trim() || "unknown";
}
