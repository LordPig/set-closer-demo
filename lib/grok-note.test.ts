import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_XAI_MODEL,
  handleGrokNoteRequest,
  mockGrokNote,
  resetGrokNotesForTests,
  XAI_CHAT_COMPLETIONS_URL,
  type NoteCard,
  type NoteListing,
} from "@/lib/grok-note";

const envKeys = ["USE_MOCK", "XAI_API_KEY", "XAI_MODEL", "ACCESS_PASSWORD", "GROK_DAILY_LIMIT"] as const;
const saved = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));

afterEach(() => {
  resetGrokNotesForTests();
  for (const key of envKeys) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const card: NoteCard = { id: "pafko-1", player: "Andy Pafko", number: 1, year: 1952, brand: "Topps" };

const listing: NoteListing = {
  title: "1952 Topps #1 Andy Pafko PSA 6",
  url: "https://www.ebay.com/itm/111",
  amount: 420,
  currency: "USD",
  amountKind: "price",
  shipping: 5.5,
  grade: 6,
  flagged: false,
};

const cheaper: NoteListing = {
  title: "1952 Topps #1 Andy Pafko PSA 5",
  url: "https://www.ebay.com/itm/222",
  amount: 180,
  currency: "USD",
  amountKind: "price",
  shipping: 4.25,
  grade: 5,
  flagged: false,
};

function post(body: unknown): Request {
  return new Request("http://localhost/api/grok-note", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify(body),
  });
}

const payload = { card, listing, others: [cheaper] };

describe("POST /api/grok-note", () => {
  it("returns a deterministic mock note in mock mode and does not call the network", async () => {
    process.env.USE_MOCK = "1";
    process.env.XAI_API_KEY = "test-key";
    let calls = 0;
    const fetchImpl = () => {
      calls += 1;
      throw new Error("network should not be used");
    };
    const first = await handleGrokNoteRequest(post(payload), { fetchImpl });
    const second = await handleGrokNoteRequest(post(payload), { fetchImpl });
    expect(calls).toBe(0);
    expect(first.status).toBe(200);
    expect(first.body).toEqual({
      note: mockGrokNote(card, listing, [cheaper]),
      mock: true,
      fallback: false,
    });
    expect(second.body).toEqual(first.body);
    expect((first.body as { note: string }).note).toContain("Mock Grok note.");
    expect((first.body as { note: string }).note).toContain("$241.25 above");
  });

  it("returns the same mock note when no key is set", async () => {
    delete process.env.USE_MOCK;
    delete process.env.XAI_API_KEY;
    let calls = 0;
    const result = await handleGrokNoteRequest(post(payload), {
      fetchImpl: () => {
        calls += 1;
        throw new Error("network should not be used");
      },
    });
    expect(calls).toBe(0);
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ mock: true, fallback: false });
    expect((result.body as { note: string }).note.startsWith("Mock Grok note.")).toBe(true);
  });

  it("falls back when the Grok call fails and does not cache the failure", async () => {
    delete process.env.USE_MOCK;
    process.env.XAI_API_KEY = "test-key";
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      return new Response("nope", { status: 503 });
    };
    const failed = await handleGrokNoteRequest(post(payload), { fetchImpl, remoteAddress: "127.0.0.1" });
    expect(failed.status).toBe(200);
    expect(failed.body).toMatchObject({ mock: false, fallback: true });
    expect((failed.body as { note: string }).note.startsWith("Grok was not reached.")).toBe(true);

    const fetchImplOk = async (input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      expect(String(input)).toBe(XAI_CHAT_COMPLETIONS_URL);
      const sent = JSON.parse(String(init?.body)) as { model: string };
      expect(sent.model).toBe(DEFAULT_XAI_MODEL);
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBe("Bearer test-key");
      return new Response(JSON.stringify({ choices: [{ message: { content: "This total is the one to beat." } }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };
    const recovered = await handleGrokNoteRequest(post(payload), { fetchImpl: fetchImplOk, remoteAddress: "127.0.0.1" });
    expect(recovered.body).toEqual({ note: "This total is the one to beat.", mock: false, fallback: false });
    expect(calls).toBe(2);
  });

  it("caches a live note so the next ask does not call the network", async () => {
    delete process.env.USE_MOCK;
    process.env.XAI_API_KEY = "test-key";
    let calls = 0;
    const fetchImpl = async () => {
      calls += 1;
      if (calls === 1) throw new Error("timeout");
      return new Response(JSON.stringify({ choices: [{ message: { content: "Looks fair against the other copy." } }] }), {
        status: 200,
      });
    };
    const local = { fetchImpl, remoteAddress: "127.0.0.1" as const };
    const fallback = await handleGrokNoteRequest(post(payload), local);
    expect(fallback.body).toMatchObject({ fallback: true, mock: false });
    const live = await handleGrokNoteRequest(post(payload), local);
    const again = await handleGrokNoteRequest(post(payload), local);
    expect(live.body).toEqual({ note: "Looks fair against the other copy.", mock: false, fallback: false });
    expect(again.body).toEqual(live.body);
    expect(calls).toBe(2);
  });
});
