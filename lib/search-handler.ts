import { findCard } from "@/config/watchlist";
import { decideAccess } from "@/lib/access";
import { enforceSearchRateLimit } from "@/lib/rate-limit";
import type { SearchableCard } from "@/lib/sources/registry";
import { searchWatchlist } from "@/lib/sources/registry";
import { isMockMode } from "@/lib/sources/types";
import type { SetProfile, WatchCard } from "@/lib/types";

const MAX_CARDS = 40;

type RequestedCard = {
  id: string;
  minGrade: number;
  maxPrice: number | null;
  inline: (WatchCard & { set: SetProfile }) | null;
};

export type SearchHttpResult = {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
};

function shortText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function wordList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) return null;
  const words: string[] = [];
  for (const item of value) {
    const word = shortText(item, 40)?.toLowerCase();
    if (!word) return null;
    words.push(word);
  }
  return words;
}

function phraseList(value: unknown): string[] | null {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 6) return null;
  const phrases: string[] = [];
  for (const item of value) {
    const phrase = shortText(item, 40);
    if (!phrase) return null;
    phrases.push(phrase);
  }
  return phrases;
}

function inlineCard(record: Record<string, unknown>, id: string, minGrade: number, maxPrice: number | null): (WatchCard & { set: SetProfile }) | null {
  const player = shortText(record.player, 80);
  const lastName = shortText(record.lastName, 40)?.toLowerCase();
  const names = wordList(record.names);
  const brand = shortText(record.brand, 40);
  const number = record.number;
  const year = record.year;
  const checklistMax = record.checklistMax;
  if (!player || !lastName || !names || !brand) return null;
  if (typeof number !== "number" || !Number.isInteger(number) || number < 1) return null;
  if (typeof year !== "number" || !Number.isInteger(year) || year < 1860 || year > 2100) return null;
  if (typeof checklistMax !== "number" || !Number.isInteger(checklistMax) || checklistMax < number || checklistMax > 5000) return null;
  const mustInclude = phraseList(record.mustInclude);
  const mustExclude = phraseList(record.mustExclude);
  if (!mustInclude || !mustExclude) return null;
  if (typeof record.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/i.test(record.id)) return null;
  return {
    id,
    number,
    player,
    lastName,
    names,
    minGrade,
    maxPrice,
    mustInclude,
    mustExclude,
    note: null,
    pop: null,
    cardfactsUrl: null,
    set: { name: `${year} ${brand}`, year, brand, checklistMax, tagline: "" },
  };
}

function requestedCards(body: unknown): RequestedCard[] | null {
  if (!body || typeof body !== "object") return null;
  const cards = (body as { cards?: unknown }).cards;
  if (!Array.isArray(cards) || cards.length > MAX_CARDS) return null;
  const parsed: RequestedCard[] = [];
  for (const item of cards) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    if (typeof record.id !== "string" || !record.id || record.id.length > 64) return null;
    if (typeof record.minGrade !== "number" || !Number.isFinite(record.minGrade) || record.minGrade < 1 || record.minGrade > 10) {
      return null;
    }
    if (record.maxPrice !== null && (typeof record.maxPrice !== "number" || !Number.isFinite(record.maxPrice) || record.maxPrice < 0)) {
      return null;
    }
    const describesCard = "player" in record || "year" in record || "number" in record;
    const inline = describesCard ? inlineCard(record, record.id, record.minGrade, record.maxPrice as number | null) : null;
    if (describesCard && !inline) return null;
    parsed.push({ id: record.id, minGrade: record.minGrade, maxPrice: record.maxPrice as number | null, inline });
  }
  return parsed;
}

/**
 * The work behind POST /api/search. The route calls this after `connection()`
 * so marketplace keys are read at request time. Rate limiting happens here,
 * before any marketplace is called.
 */
const LOCKED_MESSAGE =
  "This request is not from this machine, so these are example listings. No marketplace was called.";

export async function handleSearchRequest(
  request: Request,
  options: { remoteAddress?: string | null } = {},
): Promise<SearchHttpResult> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { status: 400, body: { message: "The refresh body was not valid JSON.", rateLimited: false } };
  }

  const requested = requestedCards(body);
  if (!requested) {
    return {
      status: 400,
      body: {
        message: "Each card needs an id, a minimum grade from 1 to 10, and an optional max price.",
        rateLimited: false,
      },
    };
  }

  const cards: SearchableCard[] = [];
  for (const item of requested) {
    if (item.inline) {
      cards.push(item.inline);
      continue;
    }
    const base = findCard(item.id);
    if (!base) continue;
    cards.push({ ...base, minGrade: item.minGrade, maxPrice: item.maxPrice });
  }
  if (cards.length === 0) {
    return { status: 400, body: { message: "None of those cards could be searched.", rateLimited: false } };
  }

  const decision = enforceSearchRateLimit(request.headers);
  if (!decision.allowed) {
    return {
      status: 429,
      headers: { "Retry-After": String(decision.retryAfterSeconds) },
      body: { message: decision.message, rateLimited: true },
    };
  }

  const remoteAddress = "remoteAddress" in options ? (options.remoteAddress ?? null) : undefined;
  const access = decideAccess(request, remoteAddress);
  if (access === "rejected") {
    return { status: 401, body: { message: "That password was not accepted.", rateLimited: false } };
  }

  try {
    const payload = await searchWatchlist(cards, { signal: request.signal, forceMock: access === "denied" });
    if (access === "denied") {
      payload.access = "locked";
      payload.example = true;
      if (!isMockMode()) payload.message = LOCKED_MESSAGE;
    } else {
      payload.access = access === "local" ? "local" : "password";
    }
    return { status: payload.rateLimited ? 429 : 200, body: payload };
  } catch {
    console.error("[set-closer] search failed");
    return { status: 500, body: { message: "The pull did not finish. Nothing was retried.", rateLimited: false } };
  }
}
