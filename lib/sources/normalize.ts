import { formatEt } from "@/lib/format";
import { evaluateTitle } from "@/lib/match";
import type { LiveListing, SetProfile, ShippingKind, WatchCard } from "@/lib/types";

export type RawHit = {
  title: string;
  url: string;
  amount: number;
  currency: string;
  amountKind: "price" | "bid";
  shipping: number | null;
  shippingKind: ShippingKind;
  endsAt: string | null;
};

export function toLiveListing(
  source: string,
  hit: RawHit,
  card: WatchCard,
  example: boolean,
  set?: SetProfile,
): LiveListing | null {
  const evaluation = evaluateTitle(hit.title, card, set);
  if (evaluation.status === "exclude") return null;
  if (card.maxPrice != null) {
    const comparable = hit.shipping == null ? hit.amount : hit.amount + hit.shipping;
    if (comparable > card.maxPrice) return null;
  }
  return {
    source,
    title: hit.title,
    url: hit.url,
    amount: hit.amount,
    currency: hit.currency,
    amountKind: hit.amountKind,
    shipping: hit.shipping,
    shippingKind: hit.shippingKind,
    grade: evaluation.grade,
    endsAt: hit.endsAt,
    endsAtEt: formatEt(hit.endsAt),
    qualifier: {
      flagged: evaluation.status === "flagged",
      codes: evaluation.status === "flagged" ? evaluation.qualifiers : [],
    },
    example,
  };
}
