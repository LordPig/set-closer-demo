import { afterEach, describe, expect, it } from "vitest";
import { collections, setProfile, watchlist } from "@/config/watchlist";
import { readEbayItems } from "@/lib/sources/ebay-parse";
import { goldinAdapter } from "@/lib/sources/goldin";
import { buildAdapters, searchWatchlist } from "@/lib/sources/registry";
import { enabledWhenConfigured, type SourceAdapter } from "@/lib/sources/types";
import type { LiveListing } from "@/lib/types";

const envKeys = [
  "USE_MOCK",
  "EBAY_CLIENT_ID",
  "EBAY_CLIENT_SECRET",
  "GOLDIN_API_KEY",
] as const;

const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of envKeys) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("source adapters", () => {
  it("keeps every house stub disabled even when its key is set", () => {
    process.env.GOLDIN_API_KEY = "present";
    expect(goldinAdapter.implemented).toBe(false);
    expect(goldinAdapter.isEnabled()).toBe(false);
    expect(enabledWhenConfigured({ implemented: false, envVars: ["GOLDIN_API_KEY"] })).toBe(false);
    expect(enabledWhenConfigured({ implemented: true, envVars: ["GOLDIN_API_KEY"] })).toBe(true);
    const adapters = buildAdapters();
    expect(adapters).toHaveLength(14);
    expect(adapters.map((adapter) => adapter.id)).toContain("collector-investor");
    expect(adapters.map((adapter) => adapter.id)).toContain("comc");
    expect(adapters.filter((adapter) => adapter.implemented).map((adapter) => adapter.id)).toEqual(["ebay"]);
    for (const adapter of adapters.filter((item) => item.id !== "ebay")) {
      expect(adapter.isEnabled()).toBe(false);
    }
  });

  it("strips seller and location before a listing can leave the parser", () => {
    const hits = readEbayItems({
      itemSummaries: [
        {
          title: "1952 Topps #311 Mickey Mantle PSA 5",
          itemWebUrl: "https://www.ebay.com/itm/123",
          price: { value: "100.00", currency: "USD" },
          buyingOptions: ["FIXED_PRICE"],
          shippingOptions: [{ shippingCostType: "FIXED", shippingCost: { value: "5.00", currency: "USD" } }],
          seller: { username: "secret-seller", feedbackScore: 100 },
          itemLocation: { city: "Hidden City", country: "US" },
          image: { imageUrl: "https://i.ebayimg.com/secret.jpg" },
        },
      ],
    });
    const encoded = JSON.stringify(hits);
    expect(encoded).not.toContain("secret-seller");
    expect(encoded).not.toContain("Hidden City");
    expect(encoded).not.toContain("ebayimg");
    expect(encoded).not.toContain("seller");
    expect(hits[0]?.amount).toBe(100);
    expect(hits[0]?.shipping).toBe(5);
  });

  it("does not call eBay in mock mode", async () => {
    process.env.USE_MOCK = "1";
    delete process.env.EBAY_CLIENT_ID;
    delete process.env.EBAY_CLIENT_SECRET;
    const fetchImpl = () => {
      throw new Error("network should not be used");
    };
    const payload = await searchWatchlist(watchlist, { fetchImpl: fetchImpl as typeof fetch });
    expect(payload.example).toBe(true);
    expect(payload.rateLimited).toBe(false);
    const mantle = payload.cards.find((card) => card.id === "mantle-311");
    expect(mantle?.listings.some((listing) => listing.grade === 8 && listing.title.includes("8+++"))).toBe(true);
    expect(mantle?.listings.some((listing) => /reprint|#37/i.test(listing.title))).toBe(false);
    const pafko = payload.cards.find((card) => card.id === "pafko-1");
    expect(pafko?.listings.find((listing) => listing.qualifier.flagged)?.qualifier.codes).toContain("OC");
    expect(pafko?.listings.some((listing) => /sgc/i.test(listing.title))).toBe(false);
    const mays = payload.cards.find((card) => card.id === "mays-261");
    expect(mays?.listings.every((listing) => listing.grade >= 5)).toBe(true);
    expect(mays?.listings.some((listing) => listing.title.includes("PSA 4"))).toBe(false);
    expect(JSON.stringify(payload)).not.toContain("secret-seller");
  });

  it("returns 1955 sample rows for the second collection", async () => {
    process.env.USE_MOCK = "1";
    delete process.env.EBAY_CLIENT_ID;
    delete process.env.EBAY_CLIENT_SECRET;
    const fetchImpl = () => {
      throw new Error("network should not be used");
    };
    const second = collections[1];
    if (!second) throw new Error("missing 1955 collection");
    const payload = await searchWatchlist(second.cards, { fetchImpl: fetchImpl as typeof fetch });
    const clemente = payload.cards.find((card) => card.id === "clemente-164");
    expect(clemente?.listings.some((listing) => listing.grade === 7 && listing.title.includes("1955"))).toBe(true);
    expect(clemente?.listings.some((listing) => /reprint|1952/i.test(listing.title))).toBe(false);
    const koufax = payload.cards.find((card) => card.id === "koufax-123");
    expect(koufax?.listings.find((listing) => listing.qualifier.flagged)?.qualifier.codes).toContain("OC");
    const snider = payload.cards.find((card) => card.id === "snider-210");
    expect(snider?.listings.every((listing) => listing.title.includes("1955"))).toBe(true);
  });

  it("stops on an eBay 429 and does not search the remaining cards", async () => {
    delete process.env.USE_MOCK;
    process.env.EBAY_CLIENT_ID = "client";
    process.env.EBAY_CLIENT_SECRET = "secret";
    let searches = 0;
    const fetchImpl = async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes("oauth2/token")) return jsonResponse({ access_token: "token" });
      searches += 1;
      if (searches === 1) {
        return jsonResponse({
          itemSummaries: [
            {
              title: "1952 Topps #1 Andy Pafko PSA 6",
              itemWebUrl: "https://www.ebay.com/itm/111",
              price: { value: "200", currency: "USD" },
              buyingOptions: ["FIXED_PRICE"],
              shippingOptions: [{ shippingCostType: "FIXED", shippingCost: { value: "0", currency: "USD" } }],
              seller: { username: "secret-seller" },
              itemLocation: { city: "Hidden City" },
            },
          ],
        });
      }
      return jsonResponse({ errors: [{ errorId: 2001, message: "Rate limit exceeded" }] }, 429);
    };

    const payload = await searchWatchlist(watchlist.slice(0, 3), { fetchImpl: fetchImpl as typeof fetch });
    expect(searches).toBe(2);
    expect(payload.rateLimited).toBe(true);
    expect(payload.message).toMatch(/rate limit/i);
    expect(payload.cards[0]?.listings).toHaveLength(1);
    expect(payload.cards[0]?.listings[0]?.title).toMatch(/Pafko/);
    expect(payload.cards[1]?.skipped).toBe(true);
    expect(payload.cards[2]?.skipped).toBe(true);
    expect(JSON.stringify(payload)).not.toContain("secret-seller");
    expect(JSON.stringify(payload)).not.toContain("Hidden City");
  });
});

describe("watchlist", () => {
  it("ships a 1952 tab and a 1955 tab", () => {
    expect(collections.map((collection) => collection.id)).toEqual(["1952-topps", "1955-topps", "1933-goudey"]);
    expect(setProfile).toMatchObject({ name: "1952 Topps", year: 1952, brand: "Topps", checklistMax: 407 });
    expect(watchlist.map((card) => card.id)).toEqual(expect.arrayContaining(["pafko-1", "mays-261", "mantle-311", "robinson-312", "mathews-407"]));
    expect(watchlist).toHaveLength(407);
    expect(collections[1]?.profile).toMatchObject({ name: "1955 Topps", year: 1955, checklistMax: 210 });
    expect(collections[1]?.cards.map((card) => card.id)).toEqual(expect.arrayContaining(["koufax-123", "killebrew-124", "clemente-164", "aaron-47", "snider-210"]));
    expect(collections[1]?.cards).toHaveLength(206);
    const ids = collections.flatMap((collection) => collection.cards.map((card) => card.id));
    expect(new Set(ids).size).toBe(ids.length);
    const players = collections.flatMap((collection) => collection.cards.map((card) => card.player));
    expect(players).toEqual(expect.arrayContaining(["Andy Pafko", "Willie Mays", "Mickey Mantle", "Duke Snider", "Benny Bengough"]));
  });
});

describe("source plug-in", () => {
  it("runs an adapter the caller passes in", async () => {
    process.env.USE_MOCK = "1";
    const listing: LiveListing = {
      source: "example-house",
      title: "1952 Topps #1 Andy Pafko PSA 6",
      url: "https://example.com/listing",
      amount: 10,
      currency: "USD",
      amountKind: "price",
      shipping: 0,
      shippingKind: "free",
      grade: 6,
      endsAt: null,
      endsAtEt: null,
      qualifier: { flagged: false, codes: [] },
      example: true,
    };
    const extra: SourceAdapter = {
      id: "example-house",
      label: "Example House",
      envVars: ["EXAMPLE_HOUSE_API_KEY"],
      implemented: true,
      isEnabled: () => true,
      search: async () => [listing],
      searchUrl: () => "https://example.com/search",
    };
    const payload = await searchWatchlist(watchlist.slice(0, 1), {
      fetchImpl: (() => {
        throw new Error("network should not be used");
      }) as typeof fetch,
      adapters: [extra],
    });
    expect(payload.cards[0]?.listings).toEqual([listing]);
    expect(payload.sources[0]?.mode).toBe("live");
  });
});
