import { readEbayItems, isRateLimit } from "@/lib/sources/ebay-parse";
import { mockListingsFor } from "@/lib/sources/mock-samples";
import { toLiveListing } from "@/lib/sources/normalize";
import { cardQuery, ebaySearchUrl } from "@/lib/sources/query";
import {
  enabledWhenConfigured,
  isMockMode,
  RateLimitError,
  SourceError,
  type SourceAdapter,
  type SourceContext,
} from "@/lib/sources/types";
import type { SetProfile, WatchCard } from "@/lib/types";

const TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token";
const SEARCH_URL = "https://api.ebay.com/buy/browse/v1/item_summary/search";
const SCOPE = "https://api.ebay.com/oauth/api_scope";

type TokenState = { pending: Promise<string> | null };

async function requestToken(ctx: SourceContext): Promise<string> {
  const id = process.env.EBAY_CLIENT_ID?.trim();
  const secret = process.env.EBAY_CLIENT_SECRET?.trim();
  if (!id || !secret) throw new SourceError("eBay keys are missing.");

  const response = await ctx.fetchImpl(TOKEN_URL, {
    method: "POST",
    cache: "no-store",
    signal: ctx.signal,
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: SCOPE,
    }),
  });

  const text = await response.text();
  if (isRateLimit(response.status, text)) throw new RateLimitError();
  if (!response.ok) {
    throw new SourceError(
      response.status === 400 || response.status === 401
        ? "eBay rejected the application keys."
        : `eBay login returned HTTP ${response.status}. Nothing was retried.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SourceError("eBay login returned an unreadable response.");
  }
  const token = parsed && typeof parsed === "object" ? (parsed as { access_token?: unknown }).access_token : null;
  if (typeof token !== "string" || !token) throw new SourceError("eBay login did not return a token.");
  return token;
}

function tokenFor(state: TokenState, ctx: SourceContext): Promise<string> {
  // One login attempt for this refresh. A rejection is reused so later cards do not call again.
  if (!state.pending) state.pending = requestToken(ctx);
  return state.pending;
}

/**
 * Production eBay Browse API, one search per card, only while a refresh is in flight.
 * The OAuth token lives in `state` for that single request and is then discarded.
 * Listing payloads are not logged, cached, or written anywhere.
 * Seller and location never leave `readEbayItems`.
 * HTTP 429 stops the caller. This function does not retry.
 */
export function createEbayAdapter(state: TokenState): SourceAdapter {
  return {
    id: "ebay",
    label: "eBay",
    envVars: ["EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"],
    implemented: true,
    isEnabled() {
      if (isMockMode()) return true;
      return enabledWhenConfigured({
        implemented: true,
        envVars: ["EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"],
      });
    },
    searchUrl: ebaySearchUrl,
    async search(card: WatchCard, ctx: SourceContext, set?: SetProfile) {
      if (ctx.forceMock || isMockMode()) return mockListingsFor(card, set);

      const token = await tokenFor(state, ctx);
      const url = new URL(SEARCH_URL);
      url.searchParams.set("q", cardQuery(card, set));
      url.searchParams.set("category_ids", "261328");
      url.searchParams.set("limit", "200");
      url.searchParams.set("sort", "price");

      const response = await ctx.fetchImpl(url, {
        method: "GET",
        cache: "no-store",
        signal: ctx.signal,
        headers: {
          Authorization: `Bearer ${token}`,
          "X-EBAY-C-MARKETPLACE-ID": "EBAY_US",
          Accept: "application/json",
        },
      });

      const text = await response.text();
      if (isRateLimit(response.status, text)) throw new RateLimitError();
      if (!response.ok) {
        console.error(`[set-closer] ebay http ${response.status} for card ${card.number}`);
        throw new SourceError(`eBay returned HTTP ${response.status}. Nothing was retried.`);
      }

      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new SourceError("eBay returned an unreadable response. Nothing was retried.");
      }

      return readEbayItems(payload).flatMap((hit) => {
        const listing = toLiveListing("ebay", hit, card, false, set);
        return listing ? [listing] : [];
      });
    },
  };
}
