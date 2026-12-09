import { afterEach, describe, expect, it } from "vitest";
import { ACCESS_HEADER, accessCookie, decideAccess } from "@/lib/access";
import { handleGrokNoteRequest, resetGrokNotesForTests, XAI_CHAT_COMPLETIONS_URL } from "@/lib/grok-note";
import { resetSearchRateLimitsForTests } from "@/lib/rate-limit";
import { handleSearchRequest } from "@/lib/search-handler";

const envKeys = ["USE_MOCK", "EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET", "XAI_API_KEY", "ACCESS_PASSWORD", "GROK_DAILY_LIMIT"] as const;
const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  resetSearchRateLimitsForTests();
  resetGrokNotesForTests();
  for (const key of envKeys) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function searchRequest(address: string, headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "127.0.0.1", ...headers },
    body: JSON.stringify({ cards: [{ id: "pafko-1", minGrade: 5, maxPrice: null }] }),
  });
}

function noteRequest(headers: Record<string, string> = {}): Request {
  return new Request("http://localhost/api/grok-note", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "127.0.0.1", ...headers },
    body: JSON.stringify({
      card: { id: "pafko-1", player: "Andy Pafko", number: 1, year: 1952, brand: "Topps" },
      listing: {
        title: "1952 Topps #1 Andy Pafko PSA 6",
        url: "https://www.ebay.com/itm/111",
        amount: 420,
        currency: "USD",
        amountKind: "price",
        shipping: 5.5,
        grade: 6,
        flagged: false,
      },
      others: [],
    }),
  });
}

function ebayFetch(calls: { n: number }): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    calls.n += 1;
    const url = String(input);
    if (url.includes("oauth2/token")) {
      return new Response(JSON.stringify({ access_token: "token" }), { status: 200 });
    }
    return new Response(JSON.stringify({ itemSummaries: [] }), { status: 200 });
  }) as typeof fetch;
}

describe("key lock", () => {
  it("treats a spoofed forwarded header as remote", () => {
    const request = searchRequest("203.0.113.10");
    expect(decideAccess(request, "203.0.113.10")).toBe("denied");
    expect(decideAccess(request, "127.0.0.1")).toBe("local");
    expect(decideAccess(request, "::1")).toBe("local");
    expect(decideAccess(request, "::ffff:127.0.0.1")).toBe("local");
    const wildcard = new Request("http://0.0.0.0:3000/api/search", { method: "POST" });
    expect(decideAccess(wildcard, "::ffff:127.0.0.1")).toBe("local");
    expect(decideAccess(wildcard, "203.0.113.10")).toBe("denied");
  });

  it("gives a remote request without a password mock listings and does not call eBay", async () => {
    delete process.env.USE_MOCK;
    process.env.EBAY_CLIENT_ID = "client";
    process.env.EBAY_CLIENT_SECRET = "secret";
    delete process.env.ACCESS_PASSWORD;
    const calls = { n: 0 };
    const original = global.fetch;
    global.fetch = ebayFetch(calls);
    let result: Awaited<ReturnType<typeof handleSearchRequest>>;
    try {
      result = await handleSearchRequest(searchRequest("203.0.113.20"), {
        remoteAddress: "203.0.113.20",
      });
    } finally {
      global.fetch = original;
    }
    expect(result.status).toBe(200);
    const body = result.body as { example?: boolean; access?: string; message?: string; cards?: { listings: { example: boolean }[] }[] };
    expect(body.example).toBe(true);
    expect(body.access).toBe("locked");
    expect(body.message).toMatch(/not from this machine/i);
    expect(body.cards?.[0]?.listings[0]?.example).toBe(true);
    expect(calls.n).toBe(0);
  });

  it("rejects a remote request with the wrong password", async () => {
    delete process.env.USE_MOCK;
    process.env.EBAY_CLIENT_ID = "client";
    process.env.EBAY_CLIENT_SECRET = "secret";
    process.env.ACCESS_PASSWORD = "correct-horse";
    const calls = { n: 0 };
    const original = global.fetch;
    global.fetch = ebayFetch(calls);
    try {
      const result = await handleSearchRequest(
        searchRequest("203.0.113.21", { [ACCESS_HEADER]: "nope" }),
        { remoteAddress: "203.0.113.21" },
      );
      expect(result.status).toBe(401);
      expect(calls.n).toBe(0);
    } finally {
      global.fetch = original;
    }
  });

  it("allows a remote request with the right password, including the signed cookie", async () => {
    delete process.env.USE_MOCK;
    process.env.EBAY_CLIENT_ID = "client";
    process.env.EBAY_CLIENT_SECRET = "secret";
    process.env.ACCESS_PASSWORD = "correct-horse";
    const calls = { n: 0 };
    const original = global.fetch;
    global.fetch = ebayFetch(calls);
    try {
      const byHeader = await handleSearchRequest(
        searchRequest("203.0.113.22", { [ACCESS_HEADER]: "correct-horse" }),
        { remoteAddress: "203.0.113.22" },
      );
      expect(byHeader.status).toBe(200);
      expect((byHeader.body as { access?: string; example?: boolean }).access).toBe("password");
      expect((byHeader.body as { example?: boolean }).example).toBe(false);
      expect(calls.n).toBeGreaterThan(0);

      calls.n = 0;
      const byCookie = await handleSearchRequest(
        searchRequest("203.0.113.23", { cookie: `set-closer-access=${accessCookie("correct-horse")}` }),
        { remoteAddress: "203.0.113.23" },
      );
      expect(byCookie.status).toBe(200);
      expect((byCookie.body as { access?: string }).access).toBe("password");
      expect(calls.n).toBeGreaterThan(0);
    } finally {
      global.fetch = original;
    }
  });

  it("allows a local socket even when the forwarded header says otherwise", async () => {
    delete process.env.USE_MOCK;
    process.env.EBAY_CLIENT_ID = "client";
    process.env.EBAY_CLIENT_SECRET = "secret";
    delete process.env.ACCESS_PASSWORD;
    const calls = { n: 0 };
    const original = global.fetch;
    global.fetch = ebayFetch(calls);
    try {
      const result = await handleSearchRequest(searchRequest("203.0.113.24"), { remoteAddress: "127.0.0.1" });
      expect(result.status).toBe(200);
      expect((result.body as { access?: string; example?: boolean }).access).toBe("local");
      expect((result.body as { example?: boolean }).example).toBe(false);
      expect(calls.n).toBeGreaterThan(0);
    } finally {
      global.fetch = original;
    }
  });

  it("keeps a remote Grok note on the mock path, and allows the right password", async () => {
    delete process.env.USE_MOCK;
    process.env.XAI_API_KEY = "test-key";
    process.env.ACCESS_PASSWORD = "correct-horse";
    let calls = 0;
    const fetchImpl = async (input: RequestInfo | URL) => {
      calls += 1;
      expect(String(input)).toBe(XAI_CHAT_COMPLETIONS_URL);
      return new Response(JSON.stringify({ choices: [{ message: { content: "Fair against the other copy." } }] }), {
        status: 200,
      });
    };

    const locked = await handleGrokNoteRequest(noteRequest(), { fetchImpl, remoteAddress: "203.0.113.30" });
    expect(locked.status).toBe(200);
    expect(locked.body).toMatchObject({ mock: true, fallback: false });
    expect((locked.body as { note: string }).note.startsWith("Mock Grok note.")).toBe(true);
    expect(calls).toBe(0);

    const wrong = await handleGrokNoteRequest(noteRequest({ [ACCESS_HEADER]: "nope" }), {
      fetchImpl,
      remoteAddress: "203.0.113.31",
    });
    expect(wrong.status).toBe(401);
    expect(calls).toBe(0);

    const allowed = await handleGrokNoteRequest(noteRequest({ [ACCESS_HEADER]: "correct-horse" }), {
      fetchImpl,
      remoteAddress: "203.0.113.32",
    });
    expect(allowed.body).toEqual({ note: "Fair against the other copy.", mock: false, fallback: false });
    expect(calls).toBe(1);
  });

  it("stops live Grok notes after the daily cap and labels the fallback", async () => {
    delete process.env.USE_MOCK;
    delete process.env.ACCESS_PASSWORD;
    process.env.XAI_API_KEY = "test-key";
    process.env.GROK_DAILY_LIMIT = "1";
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return new Response(JSON.stringify({ choices: [{ message: { content: "The lower total." } }] }), { status: 200 });
    };
    const first = await handleGrokNoteRequest(noteRequest(), { fetchImpl, remoteAddress: "127.0.0.1" });
    const secondRequest = noteRequest();
    const secondBody = JSON.parse(await secondRequest.clone().text()) as { listing: { amount: number } };
    secondBody.listing.amount = 500;
    const second = await handleGrokNoteRequest(
      new Request(secondRequest.url, { method: "POST", headers: secondRequest.headers, body: JSON.stringify(secondBody) }),
      { fetchImpl, remoteAddress: "::1" },
    );
    expect(first.body).toMatchObject({ mock: false, fallback: false });
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ mock: false, fallback: true, limitReached: true });
    expect((second.body as { note: string }).note.startsWith("Daily Grok limit reached.")).toBe(true);
    expect(calls).toBe(1);
  });
});
