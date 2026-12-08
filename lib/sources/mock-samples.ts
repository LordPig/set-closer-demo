import { collections, setForCard } from "@/config/watchlist";
import { ebaySearchUrl } from "@/lib/sources/query";
import { toLiveListing, type RawHit } from "@/lib/sources/normalize";
import type { LiveListing, SetProfile, WatchCard } from "@/lib/types";

type Sample = RawHit & { cardId: string };

const ENDS = "2026-12-18T23:00:00.000Z";

function sample(cardId: string, title: string, amount: number, shipping: number | null, extra: Partial<RawHit> = {}): Sample {
  return {
    cardId,
    title,
    url: "https://www.ebay.com/sch/i.html",
    amount,
    currency: "USD",
    amountKind: "price",
    shipping,
    shippingKind: shipping == null ? "calculated" : shipping === 0 ? "free" : "fixed",
    endsAt: null,
    ...extra,
  };
}

/**
 * Invented titles and prices for the sample collections.
 * They go through the same matcher as live rows, so other graders,
 * reprints, the wrong year, and grades under the minimum never reach the page.
 */
const SAMPLES: Sample[] = [
  sample("pafko-1", "1952 Topps #1 Andy Pafko PSA 6", 420, 5.5),
  sample("pafko-1", "1952 Topps #1 Andy Pafko PSA 5 OC", 180, 4.25),
  sample("pafko-1", "1952 Topps #1 Andy Pafko SGC 5", 90, 0),
  sample("mays-261", "1952 Topps #261 Willie Mays PSA 5", 1800, 0),
  sample("mays-261", "1952 Topps #261 Willie Mays PSA 4", 640, 8),
  sample("mantle-311", "1952 Topps #311 Mickey Mantle PSA 5", 42000, 0),
  sample("mantle-311", "1952 Topps #311 Mickey Mantle PSA 8+++", 250000, 12, {
    amountKind: "bid",
    endsAt: ENDS,
  }),
  sample("mantle-311", "1952 Topps #311 Mickey Mantle PSA 5 Reprint", 40, 0),
  sample("mantle-311", "1952 Topps #37 Mickey Mantle PSA 6", 900, 0),
  sample("robinson-312", "1952 Topps #312 Jackie Robinson PSA 6", 2400, 6.5),
  sample("robinson-312", "1952 Topps #312 Jackie Robinson BGS 9", 5000, 0),
  sample("robinson-312", "Lot of 1952 Topps #312 Jackie Robinson PSA 7", 3000, 0),
  sample("mathews-407", "1952 Topps #407 Eddie Mathews PSA 5", 900, 5),
  sample("mathews-407", "1952 Topps #407 Eddie Mathews PSA 5 MK", 310, 4),
  sample("mathews-407", "1953 Topps #407 Eddie Mathews PSA 6", 200, 0),
  sample("mathews-407", "1952 Topps #407 Eddie Mathews Raw", 80, 4),
  sample("koufax-123", "1955 Topps #123 Sandy Koufax PSA 6", 3200, 8),
  sample("koufax-123", "1955 Topps #123 Sandy Koufax PSA 5 OC", 900, 5),
  sample("koufax-123", "1955 Topps #123 Sandy Koufax SGC 6", 400, 0),
  sample("killebrew-124", "1955 Topps #124 Harmon Killebrew PSA 5", 740, 0),
  sample("killebrew-124", "1955 Topps #124 Harmon Killebrew PSA 4", 210, 4),
  sample("clemente-164", "1955 Topps #164 Roberto Clemente PSA 7", 8600, 0),
  sample("clemente-164", "1955 Topps #164 Roberto Clemente PSA 5 Reprint", 40, 0),
  sample("aaron-47", "1955 Topps #47 Hank Aaron PSA 5", 1100, 6),
  sample("snider-210", "1955 Topps #210 Duke Snider PSA 8", 2400, 0),
  sample("snider-210", "1954 Topps #210 Duke Snider PSA 8", 300, 0),
];

export function mockListingsFor(card: WatchCard, set?: SetProfile): LiveListing[] {
  const profile = set ?? setForCard(card.id) ?? collections[0].profile;
  const canned = SAMPLES.filter((sampleRow) => sampleRow.cardId === card.id);
  const rows = canned.length
    ? canned
    : [
        sample(card.id, `${profile.year} ${profile.brand} #${card.number} ${card.player} PSA ${card.minGrade}`, 100, 0),
      ];
  return rows.flatMap((sampleRow) => {
    const hit: RawHit = { ...sampleRow, url: ebaySearchUrl(card) };
    const listing = toLiveListing("ebay", hit, card, true, profile);
    return listing ? [listing] : [];
  });
}
