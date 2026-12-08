import { describe, expect, it } from "vitest";
import { findCard, setProfile } from "@/config/watchlist";
import { evaluateTitle } from "@/lib/match";
import type { SetProfile, WatchCard } from "@/lib/types";

function card(id: string, patch: Partial<WatchCard> = {}): WatchCard {
  const found = findCard(id);
  if (!found) throw new Error(id);
  return { ...found, ...patch };
}

describe("evaluateTitle", () => {
  it("flags PSA 5 OC and still reads the grade", () => {
    const result = evaluateTitle("1952 Topps #1 Andy Pafko PSA 5 OC", card("pafko-1"));
    expect(result).toEqual({ status: "flagged", grade: 5, qualifiers: ["OC"] });
  });

  it("flags parenthetical and hyphenated qualifiers", () => {
    expect(evaluateTitle("1952 Topps #1 Andy Pafko PSA 6 (OC)", card("pafko-1")).status).toBe("flagged");
    expect(evaluateTitle("1952 Topps #1 Andy Pafko PSA 5 MK", card("pafko-1"))).toMatchObject({
      status: "flagged",
      qualifiers: ["MK"],
    });
    expect(evaluateTitle("1952 Topps #1 Andy Pafko PSA 5-ST", card("pafko-1"))).toMatchObject({
      qualifiers: ["ST"],
    });
    expect(evaluateTitle("1952 Topps #1 Andy Pafko PSA 5 PD", card("pafko-1"))).toMatchObject({
      qualifiers: ["PD"],
    });
    expect(evaluateTitle("1952 Topps #1 Andy Pafko PSA 5 OF", card("pafko-1"))).toMatchObject({
      status: "flagged",
      qualifiers: ["OF"],
    });
  });

  it("does not treat the word of as the OF qualifier", () => {
    const result = evaluateTitle("1952 Topps #312 Jackie Robinson of the Dodgers PSA 5", card("robinson-312"));
    expect(result).toEqual({ status: "match", grade: 5 });
  });

  it("excludes SGC, BGS, and CGC", () => {
    expect(evaluateTitle("1952 Topps #1 Andy Pafko SGC 5", card("pafko-1"))).toMatchObject({
      reason: "other-grader",
    });
    expect(evaluateTitle("1952 Topps #312 Jackie Robinson BGS 9", card("robinson-312"))).toMatchObject({
      reason: "other-grader",
    });
    expect(evaluateTitle("1952 Topps #407 Eddie Mathews CGC 8.5", card("mathews-407"))).toMatchObject({
      reason: "other-grader",
    });
  });

  it("reads PSA EX 5 as 5 and PSA 8+++ as 8", () => {
    expect(evaluateTitle("1952 Topps #1 Andy Pafko PSA EX 5", card("pafko-1"))).toEqual({
      status: "match",
      grade: 5,
    });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA 8+++", card("mantle-311"))).toEqual({
      status: "match",
      grade: 8,
    });
    expect(evaluateTitle("1952 Topps #261 Willie Mays PSA NM-MT 8", card("mays-261"))).toEqual({
      status: "match",
      grade: 8,
    });
  });

  it("excludes reprints, customs, raw cards, and lots", () => {
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA 5 Reprint", card("mantle-311"))).toMatchObject({
      reason: "reprint-or-custom",
    });
    expect(evaluateTitle("1952 Topps #1 Andy Pafko Custom PSA 6", card("pafko-1"))).toMatchObject({
      reason: "reprint-or-custom",
    });
    expect(evaluateTitle("1952 Topps #407 Eddie Mathews Raw", card("mathews-407"))).toMatchObject({ reason: "raw" });
    expect(evaluateTitle("Lot of 1952 Topps #312 Jackie Robinson PSA 7", card("robinson-312"))).toMatchObject({
      reason: "lot",
    });
  });

  it("keeps a card that says it is not a reprint", () => {
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA 5 not a reprint", card("mantle-311"))).toEqual({
      status: "match",
      grade: 5,
    });
  });

  it("applies optional include and exclude phrases from the card", () => {
    const yellow = card("mantle-311", { mustInclude: ["yellow"], mustExclude: ["gray"] });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle Yellow PSA 7", yellow)).toEqual({
      status: "match",
      grade: 7,
    });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA 6", yellow)).toMatchObject({
      reason: "missing-phrase",
    });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle Yellow Gray PSA 6", yellow)).toMatchObject({
      reason: "excluded-phrase",
    });
  });

  it("drops a different checklist number and a different player", () => {
    expect(evaluateTitle("1952 Topps #37 Mickey Mantle PSA 6", card("mantle-311"))).toMatchObject({
      reason: "wrong-number",
    });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle #37 PSA 6", card("mantle-311"))).toMatchObject({
      reason: "wrong-number",
    });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA 5", card("mantle-311"))).toEqual({
      status: "match",
      grade: 5,
    });
    expect(evaluateTitle("1952 Topps #312 Frank Robinson PSA 5", card("robinson-312"))).toMatchObject({
      reason: "wrong-player",
    });
    expect(evaluateTitle("1952 Topps #261 Willie Mays PSA 5", card("mantle-311"))).toMatchObject({
      reason: "wrong-player",
    });
  });

  it("drops grades under the minimum and other years or brands", () => {
    expect(evaluateTitle("1952 Topps #261 Willie Mays PSA 4", card("mays-261"))).toMatchObject({
      reason: "below-minimum",
    });
    expect(evaluateTitle("1953 Topps #407 Eddie Mathews PSA 6", card("mathews-407"))).toMatchObject({
      reason: "wrong-set",
    });
    expect(evaluateTitle("1952 Bowman #311 Mickey Mantle PSA 8", card("mantle-311"))).toMatchObject({
      reason: "wrong-set",
    });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA 5.5", card("mantle-311"))).toEqual({
      status: "match",
      grade: 5.5,
    });
    expect(setProfile.year).toBe(1952);
    expect(setProfile.brand).toBe("Topps");
  });

  it("matches a 1955 card against that collection and drops the 1952 title", () => {
    expect(evaluateTitle("1955 Topps #164 Roberto Clemente PSA 6", card("clemente-164"))).toEqual({
      status: "match",
      grade: 6,
    });
    expect(evaluateTitle("1952 Topps #164 Roberto Clemente PSA 6", card("clemente-164"))).toMatchObject({
      reason: "wrong-set",
    });
    expect(evaluateTitle("1955 Topps #123 Sandy Koufax PSA 5 OC", card("koufax-123"))).toMatchObject({
      status: "flagged",
      qualifiers: ["OC"],
    });
  });

  it("matches a different set when that profile is passed in", () => {
    const griffey: WatchCard = {
      id: "griffey-1",
      number: 1,
      player: "Ken Griffey Jr",
      lastName: "griffey",
      names: ["ken"],
      minGrade: 8,
      maxPrice: null,
    };
    const upperDeck: SetProfile = {
      name: "1989 Upper Deck",
      year: 1989,
      brand: "Upper Deck",
      checklistMax: 800,
      tagline: "test",
    };
    expect(evaluateTitle("1989 Upper Deck #1 Ken Griffey Jr PSA 9", griffey, upperDeck)).toEqual({
      status: "match",
      grade: 9,
    });
    expect(evaluateTitle("1952 Topps #1 Ken Griffey Jr PSA 9", griffey, upperDeck)).toMatchObject({
      reason: "wrong-set",
    });
  });

  it("does not count a PSA/DNA auto grade as the card grade", () => {
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA/DNA GEM MT 10", card("mantle-311"))).toMatchObject({
      reason: "no-psa-grade",
    });
    expect(evaluateTitle("1952 Topps #311 Mickey Mantle PSA 5 PSA/DNA 10", card("mantle-311"))).toEqual({
      status: "match",
      grade: 5,
    });
  });
});
