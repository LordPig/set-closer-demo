import type { RawHit } from "@/lib/sources/normalize";
import type { ShippingKind } from "@/lib/types";

const EBAY_ITEM = /^https:\/\/(?:www\.)?ebay\.com\//i;

export function isRateLimit(status: number, body: string): boolean {
  if (status === 429) return true;
  return /rate limit|too many requests/i.test(body);
}

function amountOf(node: unknown): { value: number; currency: string } | null {
  if (!node || typeof node !== "object") return null;
  const record = node as { value?: unknown; currency?: unknown };
  const value = typeof record.value === "number" ? record.value : typeof record.value === "string" ? Number(record.value) : NaN;
  if (!Number.isFinite(value)) return null;
  const currency = typeof record.currency === "string" && record.currency ? record.currency : "USD";
  return { value, currency };
}

function readShipping(options: unknown): { shipping: number | null; shippingKind: ShippingKind } {
  if (!Array.isArray(options)) return { shipping: null, shippingKind: "unknown" };
  let calculated = false;
  for (const option of options) {
    if (!option || typeof option !== "object") continue;
    const record = option as { shippingCostType?: unknown; shippingCost?: unknown };
    const type = typeof record.shippingCostType === "string" ? record.shippingCostType.toUpperCase() : "";
    if (type === "CALCULATED") {
      calculated = true;
      continue;
    }
    const cost = amountOf(record.shippingCost);
    if (!cost) continue;
    if (type === "FREE" || cost.value === 0) return { shipping: 0, shippingKind: "free" };
    return { shipping: cost.value, shippingKind: "fixed" };
  }
  if (calculated) return { shipping: null, shippingKind: "calculated" };
  return { shipping: null, shippingKind: "unknown" };
}

function readOne(raw: unknown): RawHit | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as {
    title?: unknown;
    itemWebUrl?: unknown;
    price?: unknown;
    currentBidPrice?: unknown;
    buyingOptions?: unknown;
    shippingOptions?: unknown;
    itemEndDate?: unknown;
  };
  if (typeof item.title !== "string" || !item.title.trim()) return null;
  if (typeof item.itemWebUrl !== "string" || !EBAY_ITEM.test(item.itemWebUrl)) return null;

  const options = Array.isArray(item.buyingOptions)
    ? item.buyingOptions.filter((option): option is string => typeof option === "string")
    : [];
  const auctionOnly = options.includes("AUCTION") && !options.includes("FIXED_PRICE");
  const price = amountOf(item.price);
  const bid = amountOf(item.currentBidPrice);
  const chosen = auctionOnly ? (bid ?? price) : price ?? bid;
  if (!chosen) return null;

  const shipping = readShipping(item.shippingOptions);
  const endsAt = typeof item.itemEndDate === "string" && !Number.isNaN(Date.parse(item.itemEndDate)) ? item.itemEndDate : null;

  return {
    title: item.title.trim(),
    url: item.itemWebUrl,
    amount: chosen.value,
    currency: chosen.currency,
    amountKind: auctionOnly ? "bid" : "price",
    shipping: shipping.shipping,
    shippingKind: shipping.shippingKind,
    endsAt,
  };
}

/**
 * Copy only the fields the page is allowed to see.
 * Seller, location, images, and every other key are left behind in this function.
 */
export function readEbayItems(payload: unknown): RawHit[] {
  if (!payload || typeof payload !== "object") return [];
  const summaries = (payload as { itemSummaries?: unknown }).itemSummaries;
  if (!Array.isArray(summaries)) return [];
  return summaries.flatMap((item) => {
    const hit = readOne(item);
    return hit ? [hit] : [];
  });
}
