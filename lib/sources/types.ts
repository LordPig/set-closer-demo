import type { LiveListing, SetProfile, WatchCard } from "@/lib/types";

export type SourceContext = {
  fetchImpl: typeof fetch;
  signal?: AbortSignal;
  /** Set when this HTTP request is not allowed to spend marketplace keys. */
  forceMock?: boolean;
};

/**
 * One marketplace. Search runs only when the owner loads the page or presses Refresh.
 * Adapters must not store listings, poll in the background, or retry a rate limit.
 * A stub stays disabled until an official API or feed is confirmed, and even then
 * it turns on only when its env vars are present.
 */
export type SourceAdapter = {
  id: string;
  label: string;
  envVars: readonly string[];
  /** False until an official API or feed is implemented. Stubs must stay false. */
  implemented: boolean;
  isEnabled(): boolean;
  search(card: WatchCard, ctx: SourceContext, set?: SetProfile): Promise<LiveListing[]>;
  /** Public search page for a person to open. Not a scrape. */
  searchUrl(card: WatchCard, set?: SetProfile): string;
};

export class RateLimitError extends Error {
  constructor() {
    super("rate_limit");
    this.name = "RateLimitError";
  }
}

export class SourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SourceError";
  }
}

export const RATE_LIMIT_MESSAGE =
  "eBay rate limit reached. This pull stopped and nothing was retried. Wait, then press Refresh.";

/** Real adapters use this. Stubs stay off because `implemented` is false. */
export function enabledWhenConfigured(adapter: { implemented: boolean; envVars: readonly string[] }): boolean {
  if (!adapter.implemented) return false;
  return adapter.envVars.every((name) => Boolean(process.env[name]?.trim()));
}

export function isMockMode(): boolean {
  const value = process.env.USE_MOCK?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "yes";
}
