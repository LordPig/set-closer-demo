"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { LiveListing } from "@/lib/types";

type NoteCard = {
  id: string;
  player: string;
  number: number;
  year: number;
  brand: string;
};

type NoteResponse = {
  note?: string;
  mock?: boolean;
  fallback?: boolean;
  limitReached?: boolean;
  message?: string;
};

function toNoteListing(listing: LiveListing) {
  return {
    title: listing.title,
    url: listing.url,
    amount: listing.amount,
    currency: listing.currency,
    amountKind: listing.amountKind,
    shipping: listing.shipping,
    grade: listing.grade,
    flagged: listing.qualifier.flagged,
  };
}

export function GrokAsk({ card, listing, others }: { card: NoteCard; listing: LiveListing; others: LiveListing[] }) {
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [mock, setMock] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/grok-note", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          card,
          listing: toNoteListing(listing),
          others: others.map(toNoteListing),
        }),
        signal: AbortSignal.timeout(12_000),
      });
      const data = (await response.json()) as NoteResponse;
      if (!response.ok || typeof data.note !== "string") {
        setError(data.message || "Grok note did not load. The prices on the card are unchanged.");
        return;
      }
      setNote(data.note);
      setMock(data.mock === true);
      setFallback(data.fallback === true);
      setLimitReached(data.limitReached === true);
    } catch {
      setError("Grok note did not load. The prices on the card are unchanged.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-2">
      {note ? (
        <div className="rounded-md border border-border bg-background px-3 py-2">
          <p className="text-xs tracking-[0.16em] text-muted uppercase">
            {limitReached ? "Daily Grok limit reached" : mock ? "Mock Grok note" : fallback ? "Grok unavailable" : "Grok"}
          </p>
          <p className="mt-1 text-sm">{note}</p>
          {mock ? <p className="mt-1 text-xs text-[var(--flag)]">Example only. Grok was not called.</p> : null}
          {limitReached ? (
            <p className="mt-1 text-xs text-[var(--flag)]">Grok was not called. This server already used its notes for today.</p>
          ) : null}
        </div>
      ) : (
        <Button type="button" size="sm" variant="outline" disabled={loading} onClick={() => void ask()}>
          {loading ? "Asking Grok…" : "Ask Grok"}
        </Button>
      )}
      {error ? <p className="mt-1 text-sm text-[var(--red)]">{error}</p> : null}
      {fallback && note ? (
        <button type="button" className="mt-2 text-sm underline decoration-[#e0d0b4] underline-offset-4" onClick={() => void ask()}>
          Try again
        </button>
      ) : null}
    </div>
  );
}
