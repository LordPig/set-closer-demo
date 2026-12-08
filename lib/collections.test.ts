import { describe, expect, it } from "vitest";
import { buildCard, buildCollection, emptyCardDraft, parseCollections } from "@/lib/collections";

describe("parseCollections", () => {
  it("keeps a valid list and drops nothing the user saved", () => {
    const raw = JSON.stringify([
      {
        id: "custom-set",
        name: "1986 Fleer",
        year: 1986,
        brand: "Fleer",
        checklistMax: 132,
        tagline: "A set I am closing",
        cards: [
          {
            id: "jordan-57",
            number: 57,
            player: "Michael Jordan",
            lastName: "jordan",
            names: ["michael"],
            minGrade: 8,
            maxPrice: null,
            mustInclude: [],
            mustExclude: [],
            note: null,
            pop: null,
            cardfactsUrl: null,
          },
        ],
      },
    ]);
    const parsed = parseCollections(raw);
    expect(parsed).toHaveLength(1);
    expect(parsed?.[0]?.cards[0]?.player).toBe("Michael Jordan");
  });

  it("returns null for text that is not a collection list", () => {
    expect(parseCollections("nope")).toBeNull();
    expect(parseCollections("{\"id\":\"x\"}")).toBeNull();
  });

  it("builds a set and a card from the form fields", () => {
    const card = buildCard({ ...emptyCardDraft(), number: "57", player: "Michael Jordan", minGrade: "8" }, "jordan-57", 132);
    expect(typeof card).not.toBe("string");
    if (typeof card === "string") return;
    expect(card.lastName).toBe("jordan");
    expect(card.names).toEqual(["michael"]);
    const collection = buildCollection(
      { name: "1986 Fleer", year: "1986", brand: "Fleer", checklistMax: "132", tagline: "" },
      "fleer-1986",
      [card],
    );
    expect(typeof collection).not.toBe("string");
    if (typeof collection === "string") return;
    expect(collection.tagline).toBe("1986 Fleer");
    expect(buildCard({ ...emptyCardDraft(), number: "900", player: "Nobody", minGrade: "5" }, "nobody", 132)).toMatch(/1 to 132/);
  });
});
