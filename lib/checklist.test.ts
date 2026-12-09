import { describe, expect, it } from "vitest";
import { builtSets } from "@/data/sets";
import { collections } from "@/config/watchlist";
import { evaluateTitle } from "@/lib/match";
import { cardsInPull, ownedValue, searchFields, wantCards } from "@/lib/inventory";
import { savedCardFromChecklist } from "@/data/sets";
import type { SavedCard } from "@/lib/collections";

describe("built-in checklists", () => {
  it("ships the three vintage sets with the compared card counts", () => {
    expect(builtSets.map((set) => set.id)).toEqual(["1952-topps", "1955-topps", "1933-goudey"]);
    const counts = Object.fromEntries(builtSets.map((set) => [set.id, set.cards.length]));
    expect(counts).toEqual({ "1952-topps": 407, "1955-topps": 206, "1933-goudey": 241 });
    const topps1955 = builtSets[1];
    expect(topps1955.checklistMax).toBe(210);
    expect(topps1955.cards.map((card) => card.number)).not.toEqual(expect.arrayContaining([175, 186, 203, 209]));
    for (const set of builtSets) {
      expect(set.sources.length).toBeGreaterThanOrEqual(2);
      expect(set.beckettUrl.startsWith("https://www.beckett.com/")).toBe(true);
      const ids = new Set(set.cards.map((card) => card.id));
      expect(ids.size).toBe(set.cards.length);
      for (const card of set.cards) {
        expect(card.player.length).toBeGreaterThan(0);
        expect(card.number).toBeGreaterThan(0);
        expect(card.number).toBeLessThanOrEqual(set.checklistMax);
      }
    }
    expect(collections[0]?.cards[0]?.id).toBe("pafko-1");
  });

  it("flags source disagreements instead of hiding them", () => {
    const hatton = builtSets[0].cards.find((card) => card.number === 6);
    const jablonowski = builtSets[2].cards.find((card) => card.number === 83);
    expect(hatton).toMatchObject({ player: "Grady Hatton", disputed: true });
    expect(hatton?.note).toMatch(/Joe Hatten/);
    expect(jablonowski).toMatchObject({ player: "Pete Jablonowski", disputed: true });
    expect(jablonowski?.note).toMatch(/Ray Jablonski/);
    const runnels = builtSets[0].cards.find((card) => card.number === 2);
    expect(runnels).toMatchObject({ player: "Pete Runnels", disputed: false });
  });
});

function ownedCard(partial: Partial<SavedCard> & Pick<SavedCard, "id" | "player">): SavedCard {
  return {
    id: partial.id,
    number: partial.number ?? 1,
    player: partial.player,
    lastName: partial.player.split(" ").at(-1)?.toLowerCase() ?? "player",
    names: ["test"],
    minGrade: 5,
    maxPrice: null,
    mustInclude: [],
    mustExclude: [],
    note: null,
    pop: null,
    cardfactsUrl: null,
    owned: partial.owned ?? false,
    myValue: partial.myValue ?? null,
    team: null,
    disputed: false,
    suffix: null,
    setYear: partial.setYear ?? null,
    setBrand: partial.setBrand ?? null,
  };
}

describe("inventory", () => {
  it("searches cards you still need before cards you have", () => {
    const cards = [
      ownedCard({ id: "a", player: "A", owned: true }),
      ownedCard({ id: "b", player: "B", owned: false }),
      ownedCard({ id: "c", player: "C", owned: false }),
    ];
    expect(wantCards(cards).map((card) => card.id)).toEqual(["b", "c"]);
    expect(cardsInPull(cards, 2).map((card) => card.id)).toEqual(["b", "c"]);
    expect(cardsInPull(cards, 3).map((card) => card.id)).toEqual(["b", "c", "a"]);
  });

  it("totals manual values and live asks separately", () => {
    const cards = [
      ownedCard({ id: "have", player: "Owned", owned: true, myValue: 10.5 }),
      ownedCard({ id: "have-2", player: "Owned Two", owned: true, myValue: null }),
      ownedCard({ id: "need", player: "Need", owned: false, myValue: 99 }),
    ];
    expect(ownedValue(cards, { have: 21.25, need: 500 })).toEqual({
      owned: 2,
      manual: 10.5,
      manualCount: 1,
      live: 21.25,
      liveCount: 1,
    });
  });
});

describe("wishlist matching", () => {
  it("uses the card's own set instead of the tab set", () => {
    const aaron = savedCardFromChecklist(builtSets[1].cards.find((card) => card.id === "aaron-47")!);
    const wish = { ...aaron, id: "wish-aaron", setYear: 1914, setBrand: "Cracker Jack" };
    const fields = searchFields(wish, builtSets[1] && {
      name: "Wishlist",
      year: 1955,
      brand: "Topps",
      checklistMax: 500,
      tagline: "",
    }, 5, null);
    expect(fields.year).toBe(1914);
    expect(fields.brand).toBe("Cracker Jack");
    const set = { name: "Wishlist", year: 1914, brand: "Cracker Jack", checklistMax: 500, tagline: "" };
    expect(evaluateTitle("1914 Cracker Jack #47 Hank Aaron PSA 5", wish, set).status).toBe("match");
    expect(evaluateTitle("1955 Topps #47 Hank Aaron PSA 5", wish, set)).toMatchObject({ status: "exclude", reason: "wrong-set" });
  });
});
