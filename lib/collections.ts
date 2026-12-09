import type { PopReport, SetProfile, WatchCard } from "@/lib/types";

/** A set saved in this browser. The sample sets in config/watchlist.ts are the starting point. */
export type SavedCard = {
  id: string;
  number: number;
  player: string;
  lastName: string;
  names: string[];
  minGrade: number;
  maxPrice: number | null;
  mustInclude: string[];
  mustExclude: string[];
  note: string | null;
  pop: PopReport | null;
  cardfactsUrl: string | null;
  /** True when this card is in the inventory. Unowned cards are the want list. */
  owned: boolean;
  /** A number the collector typed. Not a sold price and not an eBay ask. */
  myValue: number | null;
  team: string | null;
  disputed: boolean;
  suffix: string | null;
  /** Wishlist cards carry their own set. Null on a set checklist. */
  setYear: number | null;
  setBrand: string | null;
};

export type SavedCollection = {
  id: string;
  name: string;
  year: number;
  brand: string;
  checklistMax: number;
  tagline: string;
  cards: SavedCard[];
};

export const COLLECTIONS_KEY = "set-closer-collections";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function newId(prefix: string): string {
  const suffix = Math.random().toString(36).slice(2, 8);
  const base = prefix.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "set";
  return `${base.slice(0, 40)}-${suffix}`.replace(/--+/g, "-");
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function phrases(value: unknown): string[] | null {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 6) return null;
  const list: string[] = [];
  for (const item of value) {
    const phrase = text(item, 40);
    if (!phrase) return null;
    list.push(phrase);
  }
  return list;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function parseCard(value: unknown, checklistMax: number): SavedCard | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const id = text(record.id, 64);
  const player = text(record.player, 80);
  const lastName = text(record.lastName, 40)?.toLowerCase() ?? null;
  if (!id || !ID_PATTERN.test(id) || !player || !lastName) return null;
  if (!Array.isArray(record.names) || record.names.length < 1 || record.names.length > 8) return null;
  const names: string[] = [];
  for (const name of record.names) {
    const cleaned = text(name, 40)?.toLowerCase();
    if (!cleaned) return null;
    names.push(cleaned);
  }
  const number = finite(record.number);
  const minGrade = finite(record.minGrade);
  if (number == null || !Number.isInteger(number) || number < 1 || number > checklistMax) return null;
  if (minGrade == null || minGrade < 1 || minGrade > 10) return null;
  let maxPrice: number | null = null;
  if (record.maxPrice != null) {
    maxPrice = finite(record.maxPrice);
    if (maxPrice == null || maxPrice < 0) return null;
  }
  const mustInclude = phrases(record.mustInclude);
  const mustExclude = phrases(record.mustExclude);
  if (!mustInclude || !mustExclude) return null;
  const note = record.note == null ? null : text(record.note, 240);
  if (record.note != null && !note) return null;
  const cardfactsUrl = record.cardfactsUrl == null ? null : text(record.cardfactsUrl, 300);
  if (record.cardfactsUrl != null && !cardfactsUrl) return null;
  const team = record.team == null ? null : text(record.team, 80);
  if (record.team != null && !team) return null;
  let myValue: number | null = null;
  if (record.myValue != null) {
    myValue = finite(record.myValue);
    if (myValue == null || myValue < 0) return null;
  }
  let setYear: number | null = null;
  if (record.setYear != null) {
    setYear = finite(record.setYear);
    if (setYear == null || !Number.isInteger(setYear) || setYear < 1860 || setYear > 2100) return null;
  }
  const setBrand = record.setBrand == null ? null : text(record.setBrand, 40);
  if (record.setBrand != null && !setBrand) return null;
  const suffix = record.suffix == null ? null : text(record.suffix, 4);
  let pop: PopReport | null = null;
  if (record.pop != null) {
    if (typeof record.pop !== "object") return null;
    const report = record.pop as Record<string, unknown>;
    const total = finite(report.total);
    const psa5 = finite(report.psa5);
    const psa8 = finite(report.psa8);
    if (total == null || psa5 == null || psa8 == null || total < 0 || psa5 < 0 || psa8 < 0) return null;
    pop = { total, psa5, psa8 };
  }
  return {
    id,
    number,
    player,
    lastName,
    names,
    minGrade,
    maxPrice,
    mustInclude,
    mustExclude,
    note,
    pop,
    cardfactsUrl,
    owned: record.owned === true,
    myValue,
    team,
    disputed: record.disputed === true,
    suffix,
    setYear,
    setBrand,
  };
}

export function parseCollection(value: unknown): SavedCollection | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const id = text(record.id, 64);
  const name = text(record.name, 80);
  const brand = text(record.brand, 40);
  const tagline = text(record.tagline, 240) ?? "";
  const year = finite(record.year);
  const checklistMax = finite(record.checklistMax);
  if (!id || !ID_PATTERN.test(id) || !name || !brand) return null;
  if (year == null || !Number.isInteger(year) || year < 1860 || year > 2100) return null;
  if (checklistMax == null || !Number.isInteger(checklistMax) || checklistMax < 1 || checklistMax > 5000) return null;
  if (!Array.isArray(record.cards) || record.cards.length > 500) return null;
  const cards: SavedCard[] = [];
  for (const item of record.cards) {
    const card = parseCard(item, checklistMax);
    if (!card) return null;
    cards.push(card);
  }
  return { id, name, year, brand, checklistMax, tagline, cards };
}

/** Returns the saved list, an empty list, or null when the text is not a collection list. */
export function parseCollections(raw: string): SavedCollection[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length > 24) return null;
  const collections: SavedCollection[] = [];
  const ids = new Set<string>();
  for (const item of parsed) {
    const collection = parseCollection(item);
    if (!collection || ids.has(collection.id)) return null;
    ids.add(collection.id);
    for (const card of collection.cards) {
      if (ids.has(card.id)) return null;
      ids.add(card.id);
    }
    collections.push(collection);
  }
  return collections;
}

export type SetDraft = {
  name: string;
  year: string;
  brand: string;
  checklistMax: string;
  tagline: string;
};

export type CardDraft = {
  number: string;
  player: string;
  lastName: string;
  names: string;
  minGrade: string;
  maxPrice: string;
  year: string;
  brand: string;
};

export function draftFromCollection(collection: SavedCollection): SetDraft {
  return {
    name: collection.name,
    year: String(collection.year),
    brand: collection.brand,
    checklistMax: String(collection.checklistMax),
    tagline: collection.tagline,
  };
}

export function buildCollection(draft: SetDraft, id: string, cards: SavedCard[]): SavedCollection | string {
  const name = draft.name.trim();
  const brand = draft.brand.trim();
  const year = Number(draft.year);
  const checklistMax = Number(draft.checklistMax);
  if (!name) return "The set needs a name.";
  if (!brand) return "The set needs a brand, such as Topps.";
  if (!Number.isInteger(year) || year < 1860 || year > 2100) return "Year has to be a four-digit year.";
  if (!Number.isInteger(checklistMax) || checklistMax < 1 || checklistMax > 5000) return "Highest card number has to be from 1 to 5000.";
  if (cards.some((card) => card.number > checklistMax)) return "A card number is higher than the checklist maximum.";
  const collection = parseCollection({
    id,
    name,
    year,
    brand,
    checklistMax,
    tagline: draft.tagline.trim() || `${year} ${brand}`,
    cards,
  });
  return collection ?? "That set could not be saved.";
}

export function emptyCardDraft(): CardDraft {
  return { number: "", player: "", lastName: "", names: "", minGrade: "5", maxPrice: "", year: "", brand: "" };
}

export function draftFromCard(card: SavedCard): CardDraft {
  return {
    number: String(card.number),
    player: card.player,
    lastName: card.lastName,
    names: card.names.join(", "),
    minGrade: String(card.minGrade),
    maxPrice: card.maxPrice == null ? "" : String(card.maxPrice),
    year: card.setYear == null ? "" : String(card.setYear),
    brand: card.setBrand ?? "",
  };
}

export function buildCard(draft: CardDraft, id: string, checklistMax: number): SavedCard | string {
  const player = draft.player.trim();
  const number = Number(draft.number);
  const minGrade = Number(draft.minGrade);
  const maxRaw = draft.maxPrice.trim();
  const lastName = (draft.lastName.trim() || player.split(/\s+/).at(-1) || "").toLowerCase();
  const names = (draft.names.trim() || player.split(/\s+/)[0] || "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  if (!player) return "The card needs a player.";
  if (!Number.isInteger(number) || number < 1 || number > checklistMax) return `Card number has to be from 1 to ${checklistMax}.`;
  if (!Number.isFinite(minGrade) || minGrade < 1 || minGrade > 10) return "Minimum grade has to be from 1 to 10.";
  let maxPrice: number | null = null;
  if (maxRaw !== "") {
    maxPrice = Number(maxRaw);
    if (!Number.isFinite(maxPrice) || maxPrice < 0) return "Max price has to be a number, or left blank.";
  }
  const card = parseCard(
    {
      id,
      number,
      player,
      lastName,
      names,
      minGrade,
      maxPrice,
      mustInclude: [],
      mustExclude: [],
      note: null,
      pop: null,
      cardfactsUrl: null,
    },
    checklistMax,
  );
  return card ?? "That card could not be saved.";
}

export function toWatchCard(card: SavedCard): WatchCard {
  return {
    id: card.id,
    number: card.number,
    player: card.player,
    lastName: card.lastName,
    names: card.names,
    minGrade: card.minGrade,
    maxPrice: card.maxPrice,
    mustInclude: card.mustInclude,
    mustExclude: card.mustExclude,
    note: card.note,
    pop: card.pop,
    cardfactsUrl: card.cardfactsUrl,
  };
}

export function toSetProfile(collection: SavedCollection): SetProfile {
  return {
    name: collection.name,
    year: collection.year,
    brand: collection.brand,
    checklistMax: collection.checklistMax,
    tagline: collection.tagline,
  };
}
