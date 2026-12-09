import { builtSets, profileFor, watchCardFromChecklist } from "@/data/sets";
import type { SetProfile, WatchCard } from "@/lib/types";

/**
 * Built-in set checklists. Card facts live in data/checklists.
 * A browser copy can add, edit, and delete cards. Owned cards are inventory.
 * Unowned cards are the want list.
 */
export type Collection = {
  id: string;
  profile: SetProfile;
  cards: WatchCard[];
};

export const collections: Collection[] = builtSets.map((set) => ({
  id: set.id,
  profile: profileFor(set),
  cards: set.cards.map(watchCardFromChecklist),
}));


/** The first sample set. Prefer `collections` when you are adding a set. */
export const setProfile: SetProfile = collections[0].profile;

/** Cards on the first sample set. `findCard` still searches every collection. */
export const watchlist: WatchCard[] = collections[0].cards;

export function collectionForCard(id: string): Collection | undefined {
  return collections.find((collection) => collection.cards.some((card) => card.id === id));
}

export function setForCard(id: string): SetProfile | undefined {
  return collectionForCard(id)?.profile;
}

export function findCard(id: string): WatchCard | undefined {
  return collectionForCard(id)?.cards.find((card) => card.id === id);
}
