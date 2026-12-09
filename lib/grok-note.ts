import { decideAccess } from "@/lib/access";
import { formatMoney, roundCents } from "@/lib/format";
import { createRateLimiter, enforceSearchRateLimit, SEARCH_WINDOW_MS, type RateLimiter } from "@/lib/rate-limit";
import { isMockMode } from "@/lib/sources/types";

/**
 * Price notes use xAI's OpenAI-compatible chat completions API.
 * Model: grok-4.7, the current chat model.
 * https://docs.x.ai/docs/models
 * Base URL: https://api.x.ai/v1
 * https://docs.x.ai/docs/introduction
 * Path: POST /v1/chat/completions
 * https://api.x.ai/docs/
 */
export const XAI_CHAT_COMPLETIONS_URL = "https://api.x.ai/v1/chat/completions";
export const DEFAULT_XAI_MODEL = "grok-4.7";
export const GROK_NOTE_TIMEOUT_MS = 8_000;

const MODEL_PATTERN = /^grok-[a-z0-9][a-z0-9._-]{0,63}$/i;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CACHE_MAX = 200;
const NOTE_CLIENT_LIMIT = 8;
const NOTE_GLOBAL_LIMIT = 40;

export type NoteListing = {
  title: string;
  url: string;
  amount: number;
  currency: string;
  amountKind: "price" | "bid";
  shipping: number | null;
  grade: number;
  flagged: boolean;
};

export type NoteCard = {
  id: string;
  player: string;
  number: number;
  year: number;
  brand: string;
};

export type GrokNoteBody = {
  note: string;
  mock: boolean;
  fallback: boolean;
  limitReached?: boolean;
};

type CacheEntry = { at: number; body: GrokNoteBody };

const cache = new Map<string, CacheEntry>();
const noteClientLimiter = createRateLimiter({ limit: NOTE_CLIENT_LIMIT, windowMs: SEARCH_WINDOW_MS });
const noteGlobalLimiter = createRateLimiter({ limit: NOTE_GLOBAL_LIMIT, windowMs: SEARCH_WINDOW_MS });

/** In-memory count for this Node process. A restart clears it. UTC calendar day. */
let grokDay = "";
let grokCount = 0;

export function resetGrokNotesForTests(): void {
  cache.clear();
  noteClientLimiter.reset();
  noteGlobalLimiter.reset();
  grokDay = "";
  grokCount = 0;
}

export function grokDailyLimit(): number {
  const raw = process.env.GROK_DAILY_LIMIT?.trim() ?? "";
  if (!raw) return 25;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10_000) return 25;
  return parsed;
}

/** True when this process may spend one more live note today. */
export function takeGrokCredit(now: number): boolean {
  const day = new Date(now).toISOString().slice(0, 10);
  if (day !== grokDay) {
    grokDay = day;
    grokCount = 0;
  }
  if (grokCount >= grokDailyLimit()) return false;
  grokCount += 1;
  return true;
}

export function grokModel(): string {
  const configured = process.env.XAI_MODEL?.trim() ?? "";
  if (MODEL_PATTERN.test(configured)) return configured;
  return DEFAULT_XAI_MODEL;
}

function listingTotal(listing: Pick<NoteListing, "amount" | "shipping">): number | null {
  if (listing.shipping == null) return null;
  return roundCents(listing.amount + listing.shipping);
}

/** One or two sentences from the prices already on the card. No invented comps. */
export function priceComparison(card: NoteCard, listing: NoteListing, others: NoteListing[]): string {
  const label = `${card.year} ${card.brand} #${card.number} ${card.player}`;
  const currency = listing.currency || "USD";
  const mine = listingTotal(listing);
  const countedTotals = others
    .filter((item) => !item.flagged)
    .map((item) => listingTotal(item))
    .filter((value): value is number => value != null)
    .sort((left, right) => left - right);
  const kind = listing.amountKind === "bid" ? "current bid plus shipping" : "price plus shipping";

  if (listing.flagged) {
    if (countedTotals.length === 0) {
      return `This ${label} copy is flagged, so it is not counted. No other counted listing in this pull has a total to compare.`;
    }
    return `This ${label} copy is flagged, so it is not counted. The lowest counted total already on the card is ${formatMoney(countedTotals[0] ?? 0, currency)}.`;
  }

  if (mine == null) {
    return `Shipping is not listed on this ${label} copy, so its total cannot be compared with the other listings already on the card.`;
  }

  const cheapest = countedTotals[0];
  if (cheapest == null) {
    const flaggedCount = others.filter((item) => item.flagged).length;
    const extra =
      flaggedCount === 0
        ? "There is no other counted price here to compare it with."
        : flaggedCount === 1
          ? "One flagged copy is also on the card and is not counted."
          : `${flaggedCount} flagged copies are also on the card and are not counted.`;
    return `This is the only counted ${label} copy with a total in this pull, ${formatMoney(mine, currency)} (${kind}). ${extra}`;
  }

  if (mine <= cheapest + 0.001) {
    const next = countedTotals.find((value) => value > mine + 0.001);
    const second =
      next == null
        ? "No other counted copy is priced higher."
        : `The next counted total is ${formatMoney(next, currency)}.`;
    return `This ${label} copy is the lowest counted total already on the card, ${formatMoney(mine, currency)} (${kind}). ${second}`;
  }

  const gap = roundCents(mine - cheapest);
  return `This ${label} copy is ${formatMoney(gap, currency)} above the lowest counted total already on the card, ${formatMoney(cheapest, currency)}. It is not the best total in this pull.`;
}

export function mockGrokNote(card: NoteCard, listing: NoteListing, others: NoteListing[]): string {
  return `Mock Grok note. ${priceComparison(card, listing, others)}`;
}

function fallbackNote(card: NoteCard, listing: NoteListing, others: NoteListing[]): string {
  return `Grok was not reached. ${priceComparison(card, listing, others)}`;
}

function dailyLimitNote(card: NoteCard, listing: NoteListing, others: NoteListing[]): string {
  return `Daily Grok limit reached. ${priceComparison(card, listing, others)}`;
}

function shortText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function readListing(value: unknown): NoteListing | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const title = shortText(record.title, 200);
  const url = shortText(record.url, 300);
  const currency = shortText(record.currency, 8) ?? "USD";
  if (!title || !url || !/^https?:\/\//i.test(url)) return null;
  if (record.amountKind !== "price" && record.amountKind !== "bid") return null;
  if (typeof record.amount !== "number" || !Number.isFinite(record.amount) || record.amount < 0 || record.amount > 10_000_000) return null;
  if (record.shipping != null && (typeof record.shipping !== "number" || !Number.isFinite(record.shipping) || record.shipping < 0 || record.shipping > 100_000)) {
    return null;
  }
  if (typeof record.grade !== "number" || !Number.isFinite(record.grade) || record.grade < 1 || record.grade > 10) return null;
  if (typeof record.flagged !== "boolean") return null;
  return {
    title,
    url,
    amount: record.amount,
    currency,
    amountKind: record.amountKind,
    shipping: record.shipping == null ? null : record.shipping,
    grade: record.grade,
    flagged: record.flagged,
  };
}

function readCard(value: unknown): NoteCard | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const id = shortText(record.id, 64);
  const player = shortText(record.player, 80);
  const brand = shortText(record.brand, 40);
  if (!id || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(id) || !player || !brand) return null;
  if (typeof record.number !== "number" || !Number.isInteger(record.number) || record.number < 1 || record.number > 5000) return null;
  if (typeof record.year !== "number" || !Number.isInteger(record.year) || record.year < 1860 || record.year > 2100) return null;
  return { id, player, number: record.number, year: record.year, brand };
}

function cacheKey(card: NoteCard, listing: NoteListing, others: NoteListing[], mock: boolean): string {
  const pack = (item: NoteListing) =>
    [item.url, item.amount, item.shipping ?? "", item.grade, item.flagged ? 1 : 0, item.amountKind, item.title].join("|");
  const peerKey = others.map(pack).sort().join("~");
  return [mock ? "mock" : `live:${grokModel()}`, card.id, pack(listing), peerKey].join("§");
}

function readCache(key: string, now: number): GrokNoteBody | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (now - entry.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.body;
}

function writeCache(key: string, body: GrokNoteBody, now: number): void {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: now, body });
}

function userPrompt(card: NoteCard, listing: NoteListing, others: NoteListing[]): string {
  const line = (item: NoteListing) => {
    const total = listingTotal(item);
    const shipping = item.shipping == null ? "shipping not listed" : `shipping ${formatMoney(item.shipping, item.currency)}`;
    const totalText = total == null ? "no total" : `total ${formatMoney(total, item.currency)}`;
    const counted = item.flagged ? "flagged, not counted" : "counted";
    return `- ${item.title}; ${item.amountKind} ${formatMoney(item.amount, item.currency)}; ${shipping}; ${totalText}; PSA ${item.grade}; ${counted}`;
  };
  const peers = others.length ? others.map(line).join("\n") : "- none";
  return [
    `Card: ${card.year} ${card.brand} #${card.number} ${card.player}`,
    "This listing:",
    line(listing),
    "Other listings already on this card:",
    peers,
    "In one or two sentences, say whether this listing's total looks good next to those figures, and why. Use only these figures. Do not invent sold prices.",
  ].join("\n");
}

function noteFromCompletion(payload: unknown, apiKey: string): string | null {
  if (!payload || typeof payload !== "object") return null;
  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || !choices[0] || typeof choices[0] !== "object") return null;
  const message = (choices[0] as { message?: { content?: unknown } }).message;
  const content = message?.content;
  if (typeof content !== "string") return null;
  const text = content.replace(/\s+/g, " ").trim();
  if (!text || text.length > 500) return null;
  if (apiKey && text.includes(apiKey)) return null;
  return text;
}

async function liveNote(
  card: NoteCard,
  listing: NoteListing,
  others: NoteListing[],
  apiKey: string,
  fetchImpl: typeof fetch,
): Promise<string | null> {
  const response = await fetchImpl(XAI_CHAT_COMPLETIONS_URL, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(GROK_NOTE_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: grokModel(),
      temperature: 0.2,
      max_tokens: 120,
      messages: [
        {
          role: "system",
          content:
            "You write a one or two sentence price note for one sports-card listing. Compare it only with the other listings in the prompt. Do not invent market data, and do not mention sellers.",
        },
        { role: "user", content: userPrompt(card, listing, others) },
      ],
    }),
  });
  if (!response.ok) return null;
  return noteFromCompletion(await response.json(), apiKey);
}

export async function handleGrokNoteRequest(
  request: Request,
  options: {
    fetchImpl?: typeof fetch;
    now?: () => number;
    limiters?: { client: RateLimiter; global: RateLimiter };
    remoteAddress?: string | null;
  } = {},
): Promise<{ status: number; body: GrokNoteBody | { message: string }; headers?: Record<string, string> }> {
  const now = options.now ?? Date.now;
  let raw: unknown;
  try {
    const text = await request.text();
    if (text.length > 20_000) return { status: 400, body: { message: "That note request is too large." } };
    raw = JSON.parse(text);
  } catch {
    return { status: 400, body: { message: "That note request could not be read." } };
  }
  if (!raw || typeof raw !== "object") return { status: 400, body: { message: "That note request could not be read." } };
  const record = raw as Record<string, unknown>;
  const card = readCard(record.card);
  const listing = readListing(record.listing);
  const othersRaw = record.others;
  if (!card || !listing || !Array.isArray(othersRaw) || othersRaw.length > 15) {
    return { status: 400, body: { message: "That note request is missing the listing." } };
  }
  const others: NoteListing[] = [];
  for (const item of othersRaw) {
    const peer = readListing(item);
    if (!peer) return { status: 400, body: { message: "That note request is missing the listing." } };
    others.push(peer);
  }

  const remoteAddress = "remoteAddress" in options ? (options.remoteAddress ?? null) : undefined;
  const access = decideAccess(request, remoteAddress);
  if (access === "rejected") {
    return { status: 401, body: { message: "That password was not accepted." } };
  }

  const locked = access === "denied";
  const mock = locked || isMockMode() || !process.env.XAI_API_KEY?.trim();
  const key = cacheKey(card, listing, others, mock);
  const cached = readCache(key, now());
  if (cached) return { status: 200, body: cached };

  if (mock) {
    const body: GrokNoteBody = { note: mockGrokNote(card, listing, others), mock: true, fallback: false };
    writeCache(key, body, now());
    return { status: 200, body };
  }

  const limiters = options.limiters ?? { client: noteClientLimiter, global: noteGlobalLimiter };
  const decision = enforceSearchRateLimit(request.headers, limiters);
  if (!decision.allowed) {
    return {
      status: 429,
      body: { message: "Too many Grok notes from this network. Wait a minute, then try again." },
      headers: { "Retry-After": String(decision.retryAfterSeconds) },
    };
  }

  if (!takeGrokCredit(now())) {
    return {
      status: 200,
      body: { note: dailyLimitNote(card, listing, others), mock: false, fallback: true, limitReached: true },
    };
  }

  const apiKey = process.env.XAI_API_KEY?.trim() ?? "";
  const fetchImpl = options.fetchImpl ?? fetch;
  try {
    const text = await liveNote(card, listing, others, apiKey, fetchImpl);
    if (!text) {
      return { status: 200, body: { note: fallbackNote(card, listing, others), mock: false, fallback: true } };
    }
    const body: GrokNoteBody = { note: text, mock: false, fallback: false };
    writeCache(key, body, now());
    return { status: 200, body };
  } catch {
    return { status: 200, body: { note: fallbackNote(card, listing, others), mock: false, fallback: true } };
  }
}
