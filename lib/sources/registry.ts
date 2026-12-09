import { formatEt } from "@/lib/format";
import { cleanSweepAdapter } from "@/lib/sources/clean-sweep";
import { collectorInvestorAdapter } from "@/lib/sources/collector-investor";
import { comcAdapter } from "@/lib/sources/comc";
import { createEbayAdapter } from "@/lib/sources/ebay";
import { fanaticsCollectAdapter } from "@/lib/sources/fanatics-collect";
import { goldinAdapter } from "@/lib/sources/goldin";
import { heritageAdapter } from "@/lib/sources/heritage";
import { hugginsScottAdapter } from "@/lib/sources/huggins-scott";
import { lelandsAdapter } from "@/lib/sources/lelands";
import { loveOfTheGameAdapter } from "@/lib/sources/love-of-the-game";
import { memoryLaneAdapter } from "@/lib/sources/memory-lane";
import { mileHighAdapter } from "@/lib/sources/mile-high";
import { reaAdapter } from "@/lib/sources/rea";
import { scpAdapter } from "@/lib/sources/scp";
import {
  isMockMode,
  RATE_LIMIT_MESSAGE,
  RateLimitError,
  SourceError,
  type SourceAdapter,
  type SourceContext,
} from "@/lib/sources/types";
import type { SearchPayload, SetProfile, SourceStatus, WatchCard } from "@/lib/types";

export type SearchableCard = WatchCard & { set?: SetProfile };

/**
 * Marketplaces this app knows about.
 * To add one, implement SourceAdapter (lib/sources/ebay.ts is the pattern),
 * append it here, and add its env names to .env.example.
 * Leave `implemented` false until an official documented API exists.
 * Do not scrape. The README has the full steps.
 */
export function buildAdapters(): SourceAdapter[] {
  return [
    createEbayAdapter({ pending: null }),
    goldinAdapter,
    heritageAdapter,
    reaAdapter,
    memoryLaneAdapter,
    lelandsAdapter,
    mileHighAdapter,
    cleanSweepAdapter,
    fanaticsCollectAdapter,
    scpAdapter,
    loveOfTheGameAdapter,
    hugginsScottAdapter,
    collectorInvestorAdapter,
    comcAdapter,
  ];
}

export function describeAdapters(adapters: SourceAdapter[], mock = isMockMode()): SourceStatus[] {
  return adapters.map((adapter) => {
    if (!adapter.implemented) {
      return {
        id: adapter.id,
        label: adapter.label,
        mode: "link-only",
        note: "No official API confirmed. Search link only.",
      };
    }
    if (adapter.id === "ebay" && mock) {
      return {
        id: adapter.id,
        label: adapter.label,
        mode: "example",
        note: "Example listings. eBay was not called.",
      };
    }
    if (adapter.isEnabled()) {
      return {
        id: adapter.id,
        label: adapter.label,
        mode: "live",
        note: "Searches when you load the page or press Refresh.",
      };
    }
    return {
      id: adapter.id,
      label: adapter.label,
      mode: "missing-keys",
      note: `Set ${adapter.envVars.join(" and ")}.`,
    };
  });
}

function credentialFailure(error: unknown): boolean {
  return error instanceof SourceError && /keys|login|unreadable/i.test(error.message);
}

/**
 * Ask every enabled source, one card at a time. Disabled stubs are not called.
 * A rate limit or a failed login stops the rest of the pull. Nothing is retried.
 */
export async function searchWatchlist(
  cards: SearchableCard[],
  options?: { fetchImpl?: typeof fetch; signal?: AbortSignal; adapters?: SourceAdapter[]; forceMock?: boolean },
): Promise<SearchPayload> {
  const adapters = options?.adapters ?? buildAdapters();
  const enabled = adapters.filter((adapter) => adapter.isEnabled());
  const mock = Boolean(options?.forceMock) || isMockMode();
  const pulledAt = new Date().toISOString();
  const payload: SearchPayload = {
    pulledAt,
    pulledAtEt: formatEt(pulledAt) ?? "",
    example: mock,
    rateLimited: false,
    message: null,
    sources: describeAdapters(adapters, mock),
    cards: cards.map((card) => ({ id: card.id, listings: [], skipped: false, error: null })),
  };

  if (enabled.length === 0) {
    payload.message =
      "No marketplace is turned on. Set USE_MOCK=1 for example listings, or set EBAY_CLIENT_ID and EBAY_CLIENT_SECRET for live eBay results. Nothing was sent.";
    return payload;
  }

  const ctx: SourceContext = {
    fetchImpl: options?.fetchImpl ?? fetch,
    signal: options?.signal,
    forceMock: options?.forceMock,
  };
  let halt: "rate" | "source" | null = null;
  let haltMessage: string | null = null;

  for (let index = 0; index < cards.length; index += 1) {
    if (halt) {
      payload.cards[index].skipped = halt === "rate";
      payload.cards[index].error = halt === "rate" ? null : haltMessage;
      continue;
    }

    for (const adapter of enabled) {
      try {
        const listings = await adapter.search(cards[index], ctx, cards[index].set);
        payload.cards[index].listings.push(...listings);
      } catch (error) {
        if (error instanceof RateLimitError) {
          payload.rateLimited = true;
          payload.message = RATE_LIMIT_MESSAGE;
          payload.cards[index].listings = [];
          payload.cards[index].skipped = true;
          halt = "rate";
          haltMessage = RATE_LIMIT_MESSAGE;
          console.error("[set-closer] ebay rate limit; stopped");
          break;
        }
        const message = error instanceof SourceError ? error.message : "This source could not be searched. Nothing was retried.";
        payload.cards[index].error = message;
        console.error(`[set-closer] ${adapter.id} card ${cards[index].number} failed`);
        if (credentialFailure(error)) {
          payload.message = message;
          halt = "source";
          haltMessage = message;
          break;
        }
      }
    }
  }

  return payload;
}
