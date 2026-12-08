import { collections, setForCard } from "@/config/watchlist";
import type { SetProfile } from "@/lib/types";

export function cardQuery(card: { id?: string; number: number; player: string }, set?: SetProfile): string {
  const profile = set ?? (card.id ? setForCard(card.id) : undefined) ?? collections[0].profile;
  return `${profile.year} ${profile.brand} ${card.number} ${card.player} PSA`;
}

export function ebaySearchUrl(card: { id?: string; number: number; player: string }, set?: SetProfile): string {
  const params = new URLSearchParams({
    _nkw: cardQuery(card, set),
    _sacat: "261328",
  });
  return `https://www.ebay.com/sch/i.html?${params.toString()}`;
}
