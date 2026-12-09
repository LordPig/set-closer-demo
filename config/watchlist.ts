import type { SetProfile, WatchCard } from "@/lib/types";

/**
 * SAMPLE COLLECTIONS. These are not a personal want list.
 *
 * Each object in `collections` is one set and becomes its own tab.
 * Add another object to track another year or set. Card ids must be unique
 * across every collection.
 *
 * `profile.year` and `profile.brand` are the words a listing title must contain.
 * `profile.name` is the tab label. `profile.tagline` is the line under the title.
 * `profile.checklistMax` is the highest card number. A larger number in a title is ignored.
 *
 * Each card needs an id, a checklist number, the player, a last name,
 * the first names or nicknames that count, and a minimum PSA grade.
 * `maxPrice` is optional. Leave it null for no cap.
 * `mustInclude` requires one of those phrases (a color, a variation).
 * `mustExclude` drops a title that contains any of those phrases.
 * `pop` and `cardfactsUrl` are optional and only affect the card header.
 *
 * A title matches when it names this set, this player, and this number,
 * and the PSA grade is at least the minimum. Any other checklist number
 * in the title is dropped. SGC, BGS, raw cards, reprints, and lots are dropped.
 * OC, MK, ST, PD, and OF are shown as flagged and are not counted as the cheapest copy.
 */
export type Collection = {
  id: string;
  profile: SetProfile;
  cards: WatchCard[];
};

export const collections: Collection[] = [
  {
    id: "1952-topps",
    profile: {
      name: "1952 Topps",
      year: 1952,
      brand: "Topps",
      checklistMax: 407,
      tagline: "Five iconic 1952 Topps cards. Add, edit, or delete sets and cards on the Collections tab. Those changes stay in this browser.",
    },
    cards: [
      {
        id: "pafko-1",
        number: 1,
        player: "Andy Pafko",
        lastName: "pafko",
        names: ["andy", "andrew"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "mays-261",
        number: 261,
        player: "Willie Mays",
        lastName: "mays",
        names: ["willie"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "mantle-311",
        number: 311,
        player: "Mickey Mantle",
        lastName: "mantle",
        names: ["mickey"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "robinson-312",
        number: 312,
        player: "Jackie Robinson",
        lastName: "robinson",
        names: ["jackie"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "mathews-407",
        number: 407,
        player: "Eddie Mathews",
        lastName: "mathews",
        names: ["eddie", "edward"],
        minGrade: 5,
        maxPrice: null,
      },
    ],
  },
  {
    id: "1955-topps",
    profile: {
      name: "1955 Topps",
      year: 1955,
      brand: "Topps",
      checklistMax: 210,
      tagline: "A second sample set: five iconic 1955 Topps cards, including the Koufax, Killebrew, and Clemente rookies.",
    },
    cards: [
      {
        id: "koufax-123",
        number: 123,
        player: "Sandy Koufax",
        lastName: "koufax",
        names: ["sandy", "sanford"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "killebrew-124",
        number: 124,
        player: "Harmon Killebrew",
        lastName: "killebrew",
        names: ["harmon"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "clemente-164",
        number: 164,
        player: "Roberto Clemente",
        lastName: "clemente",
        names: ["roberto"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "aaron-47",
        number: 47,
        player: "Hank Aaron",
        lastName: "aaron",
        names: ["hank", "henry"],
        minGrade: 5,
        maxPrice: null,
      },
      {
        id: "snider-210",
        number: 210,
        player: "Duke Snider",
        lastName: "snider",
        names: ["duke", "edwin"],
        minGrade: 5,
        maxPrice: null,
      },
    ],
  },
];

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
