import type { SavedCard } from "@/lib/collections";
import { roundCents } from "@/lib/format";
import { sortByTotal, totalOf } from "@/lib/pricing";
import type { LiveListing, SetProfile } from "@/lib/types";

/** Unowned cards first, then owned cards, capped so one pull cannot search the whole set. */
export function cardsInPull(cards: SavedCard[], limit = 40): SavedCard[] {
  const unowned = cards.filter((card) => !card.owned);
  const owned = cards.filter((card) => card.owned);
  return [...unowned, ...owned].slice(0, limit);
}

export function wantCards(cards: SavedCard[]): SavedCard[] {
  return cards.filter((card) => !card.owned);
}

export type SearchCardBody = {
  id: string;
  minGrade: number;
  maxPrice: number | null;
  number: number;
  player: string;
  lastName: string;
  names: string[];
  mustInclude: string[];
  mustExclude: string[];
  year: number;
  brand: string;
  checklistMax: number;
};

/** Wishlist cards send their own year and brand. Set cards use the tab. */
export function searchFields(card: SavedCard, set: SetProfile, minGrade: number, maxPrice: number | null): SearchCardBody {
  return {
    id: card.id,
    minGrade,
    maxPrice,
    number: card.number,
    player: card.player,
    lastName: card.lastName,
    names: card.names,
    mustInclude: card.mustInclude,
    mustExclude: card.mustExclude,
    year: card.setYear ?? set.year,
    brand: card.setBrand ?? set.brand,
    checklistMax: set.checklistMax,
  };
}

export function cheapestAsk(listings: LiveListing[]): number | null {
  const priced = sortByTotal(listings.filter((listing) => !listing.qualifier.flagged && totalOf(listing) != null));
  const best = priced[0];
  return best ? totalOf(best) : null;
}

export type OwnedValue = {
  owned: number;
  manual: number;
  manualCount: number;
  live: number;
  liveCount: number;
};

/** Manual numbers are what the collector typed. Live numbers are eBay asks in this pull, not sold prices. */
export function ownedValue(cards: SavedCard[], liveAsks: Record<string, number | null>): OwnedValue {
  const owned = cards.filter((card) => card.owned);
  let manual = 0;
  let manualCount = 0;
  let live = 0;
  let liveCount = 0;
  for (const card of owned) {
    if (card.myValue != null) {
      manual += card.myValue;
      manualCount += 1;
    }
    const ask = liveAsks[card.id];
    if (ask != null) {
      live += ask;
      liveCount += 1;
    }
  }
  return {
    owned: owned.length,
    manual: roundCents(manual),
    manualCount,
    live: roundCents(live),
    liveCount,
  };
}
