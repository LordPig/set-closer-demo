import { describe, expect, it } from "vitest";
import { cheapestSummary, sortByTotal, totalOf } from "@/lib/pricing";
import type { LiveListing } from "@/lib/types";

function listing(patch: Partial<LiveListing> & Pick<LiveListing, "amount" | "shipping" | "title">): LiveListing {
  return {
    source: "ebay",
    url: "https://www.ebay.com/itm/example",
    currency: "USD",
    amountKind: "price",
    shippingKind: patch.shipping == null ? "unknown" : patch.shipping === 0 ? "free" : "fixed",
    grade: 5,
    endsAt: null,
    endsAtEt: null,
    qualifier: { flagged: false, codes: [] },
    example: false,
    ...patch,
  };
}

describe("cheapest live copy", () => {
  it("uses price plus shipping and ignores flagged rows and unknown shipping", () => {
    const rows = [
      listing({ title: "higher", amount: 90, shipping: 30 }),
      listing({ title: "lower", amount: 100, shipping: 10 }),
      listing({
        title: "flagged cheap",
        amount: 10,
        shipping: 0,
        qualifier: { flagged: true, codes: ["OC"] },
      }),
      listing({ title: "no shipping", amount: 50, shipping: null }),
    ];
    expect(totalOf(rows[1])).toBe(110);
    const counted = sortByTotal(rows.filter((row) => !row.qualifier.flagged));
    expect(counted.map((row) => row.title)).toEqual(["lower", "higher", "no shipping"]);
    expect(cheapestSummary(rows, 5, null)).toBe("Cheapest of 2 live PSA 5+: $110.00 (price + shipping).");
  });
});
