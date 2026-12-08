import { formatGradeNumber, formatMoney, roundCents } from "@/lib/format";
import type { LiveListing } from "@/lib/types";

export function totalOf(listing: Pick<LiveListing, "amount" | "shipping">): number | null {
  if (listing.shipping == null) return null;
  return roundCents(listing.amount + listing.shipping);
}

export function sortByTotal<T extends Pick<LiveListing, "amount" | "shipping" | "title">>(listings: T[]): T[] {
  return [...listings].sort((a, b) => {
    const left = totalOf(a);
    const right = totalOf(b);
    if (left == null && right == null) return a.title.localeCompare(b.title);
    if (left == null) return 1;
    if (right == null) return -1;
    if (left !== right) return left - right;
    return a.title.localeCompare(b.title);
  });
}

export function cheapestSummary(listings: LiveListing[], minGrade: number, maxPrice: number | null): string {
  const label = `PSA ${formatGradeNumber(minGrade)}+`;
  const cap = maxPrice == null ? "" : ` at or under ${formatMoney(maxPrice)}`;
  const clean = listings.filter((listing) => !listing.qualifier.flagged);
  const priced = sortByTotal(clean.filter((listing) => totalOf(listing) != null));
  if (priced.length === 0) {
    if (clean.length === 0) return `No live ${label} copies${cap} in this pull.`;
    const noun = clean.length === 1 ? "copy" : "copies";
    return `${clean.length} live ${label} ${noun}, shipping not listed, so there is no total to compare.`;
  }
  const best = priced[0];
  const total = totalOf(best);
  if (total == null) return `No live ${label} copies${cap} in this pull.`;
  const kind = best.amountKind === "bid" ? "current bid + shipping" : "price + shipping";
  return `Cheapest of ${priced.length} live ${label}: ${formatMoney(total, best.currency)} (${kind}).`;
}
