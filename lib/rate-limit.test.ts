import { afterEach, describe, expect, it } from "vitest";
import { handleSearchRequest } from "@/lib/search-handler";
import {
  clientAddress,
  createRateLimiter,
  enforceSearchRateLimit,
  resetSearchRateLimitsForTests,
  SEARCH_CLIENT_LIMIT,
  SEARCH_RATE_LIMIT_MESSAGE,
} from "@/lib/rate-limit";

const envKeys = ["USE_MOCK", "EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET"] as const;
const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  resetSearchRateLimitsForTests();
  for (const key of envKeys) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function post(body: unknown, address = "203.0.113.10"): Request {
  return new Request("http://localhost/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": address },
    body: JSON.stringify(body),
  });
}

const oneCard = { cards: [{ id: "pafko-1", minGrade: 5, maxPrice: null }] };

describe("sliding window", () => {
  it("allows a burst, then waits out the window, and keeps keys separate", () => {
    let now = 1_000_000;
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000, now: () => now });
    expect(limiter.check("a")).toEqual({ allowed: true, remaining: 1 });
    expect(limiter.check("a")).toEqual({ allowed: true, remaining: 0 });
    expect(limiter.check("a")).toEqual({ allowed: false, retryAfterSeconds: 60 });
    expect(limiter.check("b").allowed).toBe(true);
    now += 30_000;
    expect(limiter.check("a")).toEqual({ allowed: false, retryAfterSeconds: 30 });
    now += 30_000;
    expect(limiter.check("a")).toEqual({ allowed: true, remaining: 1 });
  });

  it("rejects a non-ip forwarded header so it shares the local bucket", () => {
    expect(clientAddress(new Headers({ "x-forwarded-for": "203.0.113.8, 10.0.0.1" }))).toBe("203.0.113.8");
    expect(clientAddress(new Headers({ "x-real-ip": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(clientAddress(new Headers({ "x-forwarded-for": "not-an-ip" }))).toBe("local");
    expect(clientAddress(new Headers())).toBe("local");
  });

  it("stops on the process-wide limit even when each address is new", () => {
    const client = createRateLimiter({ limit: 5, windowMs: 60_000 });
    const global = createRateLimiter({ limit: 2, windowMs: 60_000 });
    const first = enforceSearchRateLimit(new Headers({ "x-forwarded-for": "203.0.113.1" }), { client, global });
    const second = enforceSearchRateLimit(new Headers({ "x-forwarded-for": "203.0.113.2" }), { client, global });
    const third = enforceSearchRateLimit(new Headers({ "x-forwarded-for": "203.0.113.3" }), { client, global });
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    if (!third.allowed) expect(third.message).toBe(SEARCH_RATE_LIMIT_MESSAGE);
  });
});

describe("POST /api/search rate limit", () => {
  it("serves mock searches up to the limit, then rejects that address only", async () => {
    process.env.USE_MOCK = "1";
    delete process.env.EBAY_CLIENT_ID;
    delete process.env.EBAY_CLIENT_SECRET;

    for (let i = 0; i < SEARCH_CLIENT_LIMIT; i += 1) {
      const result = await handleSearchRequest(post(oneCard));
      expect(result.status).toBe(200);
      expect(JSON.stringify(result.body)).toContain("Andy Pafko");
      expect(JSON.stringify(result.body)).not.toContain("secret-seller");
    }

    const blocked = await handleSearchRequest(post(oneCard));
    expect(blocked.status).toBe(429);
    expect(blocked.headers?.["Retry-After"]).toMatch(/^[1-9]\d*$/);
    expect(blocked.body).toMatchObject({ rateLimited: true, message: SEARCH_RATE_LIMIT_MESSAGE });
    expect(JSON.stringify(blocked.body)).not.toContain("itemSummaries");

    const other = await handleSearchRequest(post(oneCard, "203.0.113.11"));
    expect(other.status).toBe(200);
  });

  it("searches a set that is only described in the request", async () => {
    process.env.USE_MOCK = "1";
    delete process.env.EBAY_CLIENT_ID;
    delete process.env.EBAY_CLIENT_SECRET;
    const result = await handleSearchRequest(
      post(
        {
          cards: [
            {
              id: "jordan-57",
              minGrade: 8,
              maxPrice: null,
              number: 57,
              player: "Michael Jordan",
              lastName: "jordan",
              names: ["michael"],
              year: 1986,
              brand: "Fleer",
              checklistMax: 132,
            },
          ],
        },
        "203.0.113.90",
      ),
    );
    expect(result.status).toBe(200);
    const body = result.body as { cards?: { listings: { title: string; example: boolean }[] }[]; example?: boolean };
    expect(body.example).toBe(true);
    expect(body.cards?.[0]?.listings.some((listing) => listing.example && listing.title.includes("1986 Fleer #57 Michael Jordan"))).toBe(true);
  });

  it("does not count a rejected body toward the limit", async () => {
    process.env.USE_MOCK = "1";
    for (let i = 0; i < SEARCH_CLIENT_LIMIT; i += 1) {
      const bad = await handleSearchRequest(post({ cards: "nope" }));
      expect(bad.status).toBe(400);
      expect(bad.body).toMatchObject({ rateLimited: false });
    }
    const ok = await handleSearchRequest(post(oneCard));
    expect(ok.status).toBe(200);
  });
});
