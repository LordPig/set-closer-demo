import goudey1933 from "@/data/checklists/1933-goudey.json";
import topps1952 from "@/data/checklists/1952-topps.json";
import topps1955 from "@/data/checklists/1955-topps.json";
import type { SavedCard, SavedCollection } from "@/lib/collections";
import type { SetProfile, WatchCard } from "@/lib/types";

export type ChecklistCard = {
  id: string;
  number: number;
  suffix: string | null;
  player: string;
  lastName: string;
  names: string[];
  team: string | null;
  note: string | null;
  disputed: boolean;
};

export type ChecklistSource = { name: string; url: string };

export type BuiltSet = {
  id: string;
  name: string;
  year: number;
  brand: string;
  checklistMax: number;
  tagline: string;
  about: string;
  sources: ChecklistSource[];
  beckettUrl: string;
  cards: ChecklistCard[];
};

const beckett = (query: string) => `https://www.beckett.com/searchresult/?q=${encodeURIComponent(query)}`;

export const builtSets: BuiltSet[] = [
  {
    id: "1952-topps",
    name: "1952 Topps",
    year: 1952,
    brand: "Topps",
    checklistMax: 407,
    tagline: "All 407 cards. Check a card when you have it. The pull searches the cards you still need.",
    about: "407 cards, numbered 1 through 407. Cards 1-80 were printed with red backs and with black backs.",
    sources: [
      { name: "T206Cards", url: "https://t206cards.com/checklists/1952-topps/" },
      { name: "Baseball Almanac", url: "https://www.baseball-almanac.com/baseball_cards/baseball_cards_oneset.php?s=1952top01" },
      { name: "Baseball Cardpedia", url: "https://baseballcardpedia.com/index.php/1952_Topps" },
      { name: "Cardsmiths Breaks", url: "https://cardsmithsbreaks.com/full-checklist/1952-topps-baseball/" },
      { name: "Trading Card Database", url: "https://www.tcdb.com/Checklist.cfm/sid/26/1952-Topps" },
    ],
    beckettUrl: beckett("1952 Topps"),
    cards: topps1952 as ChecklistCard[],
  },
  {
    id: "1955-topps",
    name: "1955 Topps",
    year: 1955,
    brand: "Topps",
    checklistMax: 210,
    tagline: "206 cards. Numbers 175, 186, 203, and 209 were not issued.",
    about: "206 cards. The numbers run through 210. 175, 186, 203, and 209 were not issued.",
    sources: [
      { name: "T206Cards", url: "https://t206cards.com/checklists/1955-topps/" },
      { name: "Baseball Almanac", url: "https://www.baseball-almanac.com/baseball_cards/baseball_cards_oneset.php?s=1955top01" },
      { name: "Baseball Cardpedia", url: "https://baseballcardpedia.com/index.php/1955_Topps" },
      { name: "Cardsmiths Breaks", url: "https://cardsmithsbreaks.com/full-checklist/1955-topps-baseball/" },
      { name: "Trading Card Database", url: "https://www.tcdb.com/Checklist.cfm/sid/36/1955-Topps" },
    ],
    beckettUrl: beckett("1955 Topps"),
    cards: topps1955 as ChecklistCard[],
  },
  {
    id: "1933-goudey",
    name: "1933 Goudey",
    year: 1933,
    brand: "Goudey",
    checklistMax: 240,
    tagline: "240 numbers. Card 6 has two backs, and card 106 is the Lajoie mail-in.",
    about: "240 numbers. Card 6 was printed with Jimmy Dykes's age as 26 and again as 36. Card 106, Nap Lajoie, was a 1934 mail-in.",
    sources: [
      { name: "T206Cards", url: "https://t206cards.com/checklists/1933-goudey/" },
      { name: "Baseball Almanac", url: "https://www.baseball-almanac.com/baseball_cards/baseball_cards_oneset.php?s=1933gou01" },
      { name: "Baseball Cardpedia", url: "https://baseballcardpedia.com/index.php/1933_Goudey" },
      { name: "Trading Card Database", url: "https://www.tcdb.com/Checklist.cfm/sid/7/1933-Goudey-R319" },
    ],
    beckettUrl: beckett("1933 Goudey"),
    cards: goudey1933 as ChecklistCard[],
  },
];

export function watchCardFromChecklist(card: ChecklistCard): WatchCard {
  return {
    id: card.id,
    number: card.number,
    player: card.player,
    lastName: card.lastName,
    names: card.names,
    minGrade: 5,
    maxPrice: null,
    note: card.note,
  };
}

export function savedCardFromChecklist(card: ChecklistCard): SavedCard {
  return {
    id: card.id,
    number: card.number,
    player: card.player,
    lastName: card.lastName,
    names: card.names,
    minGrade: 5,
    maxPrice: null,
    mustInclude: [],
    mustExclude: [],
    note: card.note,
    pop: null,
    cardfactsUrl: null,
    owned: false,
    myValue: null,
    team: card.team,
    disputed: card.disputed,
    suffix: card.suffix,
    setYear: null,
    setBrand: null,
  };
}

export function savedFromBuiltSet(set: BuiltSet): SavedCollection {
  return {
    id: set.id,
    name: set.name,
    year: set.year,
    brand: set.brand,
    checklistMax: set.checklistMax,
    tagline: set.tagline,
    cards: set.cards.map(savedCardFromChecklist),
  };
}

export function profileFor(set: BuiltSet): SetProfile {
  return {
    name: set.name,
    year: set.year,
    brand: set.brand,
    checklistMax: set.checklistMax,
    tagline: set.tagline,
  };
}

export function builtSetById(id: string): BuiltSet | undefined {
  return builtSets.find((set) => set.id === id);
}
