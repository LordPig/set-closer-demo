/**
 * In-memory limits for POST /api/search.
 * Counts live in this Node process only. A restart clears them, and two
 * processes do not share a counter. Listing titles and prices are not stored.
 */

export type RateLimitDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; retryAfterSeconds: number };

export type RateLimiter = {
  check(key: string): RateLimitDecision;
  reset(): void;
};

export function createRateLimiter(options: { limit: number; windowMs: number; now?: () => number }): RateLimiter {
  const hits = new Map<string, number[]>();
  const now = options.now ?? Date.now;
  let checks = 0;

  function freshHits(key: string, ts: number): number[] {
    return (hits.get(key) ?? []).filter((hit) => ts - hit < options.windowMs);
  }

  return {
    reset() {
      hits.clear();
      checks = 0;
    },
    check(key: string) {
      const ts = now();
      checks += 1;
      if (checks % 50 === 0) {
        for (const [id, stamps] of hits) {
          const fresh = stamps.filter((hit) => ts - hit < options.windowMs);
          if (fresh.length === 0) hits.delete(id);
          else hits.set(id, fresh);
        }
      }
      const fresh = freshHits(key, ts);
      if (fresh.length >= options.limit) {
        hits.set(key, fresh);
        const oldest = fresh[0] ?? ts;
        const retryAfterSeconds = Math.max(1, Math.ceil((options.windowMs - (ts - oldest)) / 1000));
        return { allowed: false, retryAfterSeconds };
      }
      fresh.push(ts);
      hits.set(key, fresh);
      return { allowed: true, remaining: options.limit - fresh.length };
    },
  };
}

/** Searches allowed from one address during the window. */
export const SEARCH_CLIENT_LIMIT = 4;
/** Searches allowed from the whole process during the window. */
export const SEARCH_GLOBAL_LIMIT = 30;
export const SEARCH_WINDOW_MS = 60_000;

export const SEARCH_RATE_LIMIT_MESSAGE =
  "Too many refreshes from this network. Wait a minute, then try again. Nothing new was searched.";

export const searchClientLimiter = createRateLimiter({ limit: SEARCH_CLIENT_LIMIT, windowMs: SEARCH_WINDOW_MS });
export const searchGlobalLimiter = createRateLimiter({ limit: SEARCH_GLOBAL_LIMIT, windowMs: SEARCH_WINDOW_MS });

export function resetSearchRateLimitsForTests(): void {
  searchClientLimiter.reset();
  searchGlobalLimiter.reset();
}

/** First forwarded address, or the local bucket when the header is missing or not an IP. */
export function clientAddress(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const candidate = forwarded || headers.get("x-real-ip")?.trim() || "";
  if (candidate && candidate.length <= 80 && /^[0-9a-fA-F:.]+$/.test(candidate)) return candidate;
  return "local";
}

export function enforceSearchRateLimit(
  headers: Headers,
  limiters: { client: RateLimiter; global: RateLimiter } = {
    client: searchClientLimiter,
    global: searchGlobalLimiter,
  },
): { allowed: true } | { allowed: false; retryAfterSeconds: number; message: string } {
  const client = limiters.client.check(clientAddress(headers));
  if (!client.allowed) {
    return { allowed: false, retryAfterSeconds: client.retryAfterSeconds, message: SEARCH_RATE_LIMIT_MESSAGE };
  }
  const overall = limiters.global.check("all");
  if (!overall.allowed) {
    return { allowed: false, retryAfterSeconds: overall.retryAfterSeconds, message: SEARCH_RATE_LIMIT_MESSAGE };
  }
  return { allowed: true };
}
