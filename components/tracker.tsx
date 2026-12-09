"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CollectionSummary } from "@/components/collection-summary";
import { GrokAsk } from "@/components/grok-ask";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buildCard,
  buildCollection,
  COLLECTIONS_KEY,
  draftFromCard,
  draftFromCollection,
  emptyCardDraft,
  newId,
  parseCollections,
  toSetProfile,
  toWatchCard,
  type CardDraft,
  type SavedCard,
  type SavedCollection,
  type SetDraft,
} from "@/lib/collections";
import { formatGradeNumber, formatMoney } from "@/lib/format";
import { cardsInPull, cheapestAsk, searchFields } from "@/lib/inventory";
import { cheapestSummary, sortByTotal, totalOf } from "@/lib/pricing";
import { auctionLinks, ebayHref } from "@/lib/sources/links";
import { QUALIFIER_LABELS, type LiveListing, type PopReport, type SearchPayload, type SourceStatus } from "@/lib/types";

const actionClass =
  "text-sm font-medium underline decoration-[#e0d0b4] underline-offset-4 hover:decoration-[var(--red)]";

const COOLDOWN_MS = 60_000;

type PullBody = Partial<SearchPayload> & { message?: string | null };

let sharedPull: { key: string; settled: boolean; promise: Promise<{ ok: boolean; data: PullBody }> } | null = null;

function requestPull(body: string, fresh: boolean): Promise<{ ok: boolean; data: PullBody }> {
  if (!fresh && sharedPull?.key === body && !sharedPull.settled) return sharedPull.promise;
  const entry: { key: string; settled: boolean; promise: Promise<{ ok: boolean; data: PullBody }> } = {
    key: body,
    settled: false,
    promise: Promise.resolve({ ok: false, data: {} }),
  };
  entry.promise = fetch("/api/search", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(20000),
  })
    .then(async (response) => {
      const data = (await response.json()) as PullBody;
      return { ok: response.ok, data };
    })
    .finally(() => {
      entry.settled = true;
    });
  sharedPull = entry;
  return entry.promise;
}

function shippingText(listing: LiveListing): string {
  if (listing.shippingKind === "free" || listing.shipping === 0) return "Free shipping";
  if (listing.shippingKind === "fixed" && listing.shipping != null) {
    return `${formatMoney(listing.shipping, listing.currency)} shipping`;
  }
  if (listing.shippingKind === "calculated") return "Shipping calculated at checkout";
  return "Shipping not listed";
}

function popText(pop: PopReport): string {
  return `${pop.total.toLocaleString("en-US")} graded · ${pop.psa5.toLocaleString("en-US")} PSA 5+ · ${pop.psa8.toLocaleString("en-US")} PSA 8+`;
}

function ListingRow({
  listing,
  card,
  others,
}: {
  listing: LiveListing;
  card: { id: string; player: string; number: number; year: number; brand: string };
  others: LiveListing[];
}) {
  const total = totalOf(listing);
  return (
    <li className="grid gap-2 border-t border-border py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline">
      <div className="min-w-0">
        <a
          href={listing.url}
          target="_blank"
          rel="noreferrer noopener"
          className="font-medium underline decoration-[#e0d0b4] underline-offset-4 hover:decoration-[var(--red)]"
        >
          {listing.title}
        </a>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
          <span>{listing.source === "ebay" ? "eBay" : listing.source}</span>
          <span>PSA {formatGradeNumber(listing.grade)}</span>
          {listing.qualifier.codes.map((code) => (
            <span key={code} className="text-[var(--flag)]" title={QUALIFIER_LABELS[code]}>
              {code} · {QUALIFIER_LABELS[code]}
            </span>
          ))}
          {listing.example ? <span>Example</span> : null}
          {listing.endsAtEt ? <span>Ends {listing.endsAtEt}</span> : null}
        </p>
      </div>
      <p className="text-sm tabular-nums sm:text-right">
        <span className="font-medium">
          {listing.amountKind === "bid" ? "Bid" : "Price"} {formatMoney(listing.amount, listing.currency)}
        </span>
        <span className="mt-0.5 block text-muted">{shippingText(listing)}</span>
        {total != null ? <span className="mt-0.5 block">Total {formatMoney(total, listing.currency)}</span> : null}
      </p>
      <div className="sm:col-span-2">
        <GrokAsk card={card} listing={listing} others={others} />
      </div>
    </li>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-xs tracking-wide text-muted uppercase">
      {label}
      {children}
    </label>
  );
}

function CardForm({
  draft,
  error,
  onChange,
  onSave,
  onCancel,
  showSet = false,
}: {
  draft: CardDraft;
  error: string | null;
  onChange: (draft: CardDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  showSet?: boolean;
}) {
  return (
    <form
      className="mt-4 grid gap-3 rounded-md border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {showSet ? (
          <>
            <Field label="Year">
              <Input value={draft.year} inputMode="numeric" onChange={(event) => onChange({ ...draft, year: event.target.value })} />
            </Field>
            <Field label="Set">
              <Input value={draft.brand} placeholder="Goudey" onChange={(event) => onChange({ ...draft, brand: event.target.value })} />
            </Field>
          </>
        ) : null}
        <Field label="Card number">
          <Input value={draft.number} inputMode="numeric" onChange={(event) => onChange({ ...draft, number: event.target.value })} />
        </Field>
        <Field label="Player">
          <Input value={draft.player} onChange={(event) => onChange({ ...draft, player: event.target.value })} />
        </Field>
        <Field label="Last name">
          <Input value={draft.lastName} placeholder="Filled from the player name" onChange={(event) => onChange({ ...draft, lastName: event.target.value })} />
        </Field>
        <Field label="Other names">
          <Input value={draft.names} placeholder="sandy, sanford" onChange={(event) => onChange({ ...draft, names: event.target.value })} />
        </Field>
        <Field label="Minimum grade">
          <Input value={draft.minGrade} inputMode="decimal" onChange={(event) => onChange({ ...draft, minGrade: event.target.value })} />
        </Field>
        <Field label="Max price">
          <Input value={draft.maxPrice} inputMode="decimal" placeholder="No cap" onChange={(event) => onChange({ ...draft, maxPrice: event.target.value })} />
        </Field>
      </div>
      {error ? <p className="text-sm text-[var(--red)]">{error}</p> : null}
      <div className="flex gap-4">
        <Button type="submit">Save card</Button>
        <button type="button" className={actionClass} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function CollectionForm({
  draft,
  error,
  onChange,
  onSave,
  onCancel,
}: {
  draft: SetDraft;
  error: string | null;
  onChange: (draft: SetDraft) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      className="grid gap-3 rounded-md border border-border bg-card p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <h2 className="font-serif text-2xl">Set</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name">
          <Input value={draft.name} placeholder="1956 Topps" onChange={(event) => onChange({ ...draft, name: event.target.value })} />
        </Field>
        <Field label="Year">
          <Input value={draft.year} inputMode="numeric" onChange={(event) => onChange({ ...draft, year: event.target.value })} />
        </Field>
        <Field label="Brand">
          <Input value={draft.brand} placeholder="Topps" onChange={(event) => onChange({ ...draft, brand: event.target.value })} />
        </Field>
        <Field label="Highest card number">
          <Input value={draft.checklistMax} inputMode="numeric" onChange={(event) => onChange({ ...draft, checklistMax: event.target.value })} />
        </Field>
      </div>
      <Field label="Note">
        <Input value={draft.tagline} onChange={(event) => onChange({ ...draft, tagline: event.target.value })} />
      </Field>
      {error ? <p className="text-sm text-[var(--red)]">{error}</p> : null}
      <div className="flex gap-4">
        <Button type="submit">Save set</Button>
        <button type="button" className={actionClass} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function AccessPrompt({ onUnlocked }: { onUnlocked: () => void }) {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch("/api/access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        setMessage(data.message || "That password was not accepted.");
        return;
      }
      setPassword("");
      setMessage(null);
      onUnlocked();
    } catch {
      setMessage("The password could not be checked.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => void submit(event)}>
      <label className="grid gap-1 text-xs tracking-wide uppercase">
        Access password
        <Input
          type="password"
          value={password}
          autoComplete="current-password"
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <Button type="submit" size="sm" variant="outline" disabled={pending || password.length === 0}>
        {pending ? "Checking…" : "Unlock"}
      </Button>
      {message ? <p className="text-sm text-[var(--red)]">{message}</p> : null}
    </form>
  );
}

function SetBoard({
  collection,
  initialSources,
  toolbar,
  showToolbar,
  onPulled,
  onChange,
}: {
  collection: SavedCollection;
  initialSources: SourceStatus[];
  toolbar: HTMLDivElement | null;
  showToolbar: boolean;
  onPulled: (when: string) => void;
  onChange: (next: SavedCollection) => void;
}) {
  const { cards } = collection;
  const [grades, setGrades] = useState<Record<string, string>>(() =>
    Object.fromEntries(cards.map((card) => [card.id, String(card.minGrade)])),
  );
  const [caps, setCaps] = useState<Record<string, string>>(() =>
    Object.fromEntries(cards.map((card) => [card.id, card.maxPrice == null ? "" : String(card.maxPrice)])),
  );
  const [result, setResult] = useState<SearchPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hold, setHold] = useState<string | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const inFlight = useRef(false);
  const [cardForm, setCardForm] = useState<{ id: string; draft: CardDraft } | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const cooldownKey = `set-closer-cooldown-until:${collection.id}`;
  const profile = toSetProfile(collection);

  async function run() {
    if (inFlight.current) return;
    if (cards.length === 0) {
      setError("Add a card before pulling listings.");
      setLoading(false);
      return;
    }
    const requested = cardsInPull(cards).map((card) => {
      const minGrade = Number(grades[card.id] ?? card.minGrade);
      const rawCap = (caps[card.id] ?? (card.maxPrice == null ? "" : String(card.maxPrice))).trim();
      const maxPrice = rawCap === "" ? null : Number(rawCap);
      return searchFields(card, profile, minGrade, maxPrice);
    });
    if (requested.some((item) => !Number.isFinite(item.minGrade) || item.minGrade < 1 || item.minGrade > 10)) {
      setError("Minimum grade has to be a number from 1 to 10.");
      setLoading(false);
      return;
    }
    if (requested.some((item) => item.maxPrice != null && (!Number.isFinite(item.maxPrice) || item.maxPrice < 0))) {
      setError("Max price has to be a number, or left blank.");
      setLoading(false);
      return;
    }

    const body = JSON.stringify({ cards: requested });
    const until = Number(sessionStorage.getItem(cooldownKey) || 0);
    const cooling = Date.now() < until;
    const samePullInFlight = sharedPull?.key === body && !sharedPull.settled;
    if (cooling && !samePullInFlight) {
      setCooldownUntil(until);
      setHold("A pull just ran for this set. Refresh stays off until the cooldown ends. Nothing is searched on a timer.");
      setLoading(false);
      return;
    }

    if (!cooling) {
      const started = Date.now();
      const next = started + COOLDOWN_MS;
      sessionStorage.setItem(cooldownKey, String(next));
      setCooldownUntil(next);
      setNow(started);
    }
    setHold(null);
    setError(null);
    setLoading(true);
    inFlight.current = true;
    try {
      const { ok, data } = await requestPull(body, !cooling);
      if (!ok && !data.rateLimited) {
        setError(data.message || "The pull did not finish. Nothing was retried.");
        return;
      }
      if (!data.cards || !data.sources) {
        setError(data.message || "The pull did not finish. Nothing was retried.");
        return;
      }
      setResult(data as SearchPayload);
      if (data.pulledAtEt) onPulled(data.pulledAtEt);
    } catch {
      setError("The pull did not finish. Nothing was retried.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    // Opening the set is the moment a pull is allowed. It is not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void run();
    return () => window.clearInterval(timer);
    // The first pull uses this set's defaults. Later pulls wait for Refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remaining = Math.max(0, cooldownUntil - now);
  const sources = result?.sources ?? initialSources;
  const ebay = sources.find((source) => source.id === "ebay");
  const resultsById = new Map(result?.cards.map((card) => [card.id, card]) ?? []);
  const buttonLabel = loading ? "Pulling…" : remaining > 0 ? `Refresh in ${Math.ceil(remaining / 1000)}s` : "Refresh";

  const toolbarNode: ReactNode = (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        className="bg-[#f6efe2] text-primary hover:bg-white"
        disabled={loading || remaining > 0}
        onClick={() => void run()}
      >
        {buttonLabel}
      </Button>
      <p className="text-sm text-[#f6efe2]/75">
        {result?.pulledAtEt ? `Pulled ${result.pulledAtEt}` : loading ? "Pulling listings…" : "Not pulled yet"}
      </p>
    </div>
  );

  return (
    <>
      {showToolbar && toolbar ? createPortal(toolbarNode, toolbar) : null}
      {result?.access === "locked" ? (
        <div className="border-b border-[#e2c48a] bg-[var(--flag-bg)] px-4 py-3 text-sm text-[var(--flag)]">
          <p>Example data. This browser is not on the machine that holds the keys, so eBay and Grok were not called.</p>
          <AccessPrompt
            onUnlocked={() => {
              sessionStorage.removeItem(cooldownKey);
              setCooldownUntil(0);
              void run();
            }}
          />
        </div>
      ) : result?.example ? (
        <div className="border-b border-[#e2c48a] bg-[var(--flag-bg)] px-4 py-3 text-sm text-[var(--flag)]">
          Example data. USE_MOCK is on, so these listings are invented samples. No marketplace was called.
        </div>
      ) : null}
      {result?.rateLimited && result.message ? (
        <div className="border-b border-[#e7b4b4] bg-[#f8e4e4] px-4 py-3 text-sm text-[var(--red)]" role="alert">
          {result.message}
        </div>
      ) : null}
      {error ? (
        <div className="border-b border-[#e7b4b4] bg-[#f8e4e4] px-4 py-3 text-sm text-[var(--red)]" role="alert">
          {error}
        </div>
      ) : null}
      {hold ? <div className="border-b border-border bg-card px-4 py-3 text-sm text-muted">{hold}</div> : null}

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <p className="max-w-3xl text-sm text-muted">
          {ebay?.mode === "live"
            ? "eBay is live."
            : ebay?.mode === "example"
              ? "eBay is showing example data."
              : "eBay is waiting for keys."}{" "}
          The other houses are search links until an official API is confirmed. Grade and max price edits apply on the
          next refresh. Cards you add or change are saved in this browser.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setCardError(null);
              setCardForm({ id: newId("card"), draft: emptyCardDraft() });
            }}
          >
            Add card
          </Button>
          {cards.length > 40 ? (
            <p className="text-sm text-muted">A pull searches up to 40 cards, the ones you still need first.</p>
          ) : null}
        </div>
        {cardForm ? (
          <CardForm
            draft={cardForm.draft}
            error={cardError}
            showSet={collection.id === "wishlist"}
            onChange={(draft) => setCardForm({ ...cardForm, draft })}
            onCancel={() => {
              setCardForm(null);
              setCardError(null);
            }}
            onSave={() => {
              const built = buildCard(cardForm.draft, cardForm.id, collection.checklistMax);
              if (typeof built === "string") {
                setCardError(built);
                return;
              }
              if (collection.id === "wishlist") {
                const year = Number(cardForm.draft.year);
                const brand = cardForm.draft.brand.trim();
                if (!brand || !Number.isInteger(year) || year < 1860 || year > 2100) {
                  setCardError("A wishlist card needs its own year and set.");
                  return;
                }
                built.setYear = year;
                built.setBrand = brand;
              }
              const exists = cards.some((card) => card.id === built.id);
              onChange({
                ...collection,
                cards: exists ? cards.map((card) => (card.id === built.id ? { ...card, ...built, pop: card.pop, cardfactsUrl: card.cardfactsUrl, note: card.note, mustInclude: card.mustInclude, mustExclude: card.mustExclude, owned: card.owned, myValue: card.myValue, team: card.team, disputed: card.disputed, suffix: card.suffix, setYear: card.setYear, setBrand: card.setBrand } : card)) : [...cards, built],
              });
              setCardForm(null);
              setCardError(null);
            }}
          />
        ) : null}

        <CollectionSummary
          cards={cards}
          liveAsks={Object.fromEntries(cardsInPull(cards).map((card) => [card.id, cheapestAsk(resultsById.get(card.id)?.listings ?? [])]))}
          setId={collection.id}
          onChange={(nextCards) => onChange({ ...collection, cards: nextCards })}
        />

        <div className="mt-6 grid gap-5">
          {cardsInPull(cards).map((card) => {
            const row = resultsById.get(card.id);
            const listings = row?.listings ?? [];
            const matches = sortByTotal(listings.filter((listing) => !listing.qualifier.flagged));
            const flagged = sortByTotal(listings.filter((listing) => listing.qualifier.flagged));
            const minGrade = Number(grades[card.id] ?? card.minGrade);
            const rawCap = (caps[card.id] ?? (card.maxPrice == null ? "" : String(card.maxPrice))).trim();
            const maxPrice = rawCap === "" ? null : Number(rawCap);
            const watchCard = toWatchCard({ ...card, minGrade: Number.isFinite(minGrade) ? minGrade : card.minGrade, maxPrice: Number.isFinite(maxPrice) ? maxPrice : card.maxPrice });
            const cardProfile = { ...profile, year: card.setYear ?? profile.year, brand: card.setBrand ?? profile.brand, name: card.setBrand ? `${card.setYear} ${card.setBrand}` : profile.name };
            const ebayLink = ebayHref(watchCard, cardProfile);
            const links = auctionLinks(watchCard, cardProfile);
            const summary = cheapestSummary(
              listings,
              Number.isFinite(minGrade) ? minGrade : card.minGrade,
              Number.isFinite(maxPrice) ? maxPrice : null,
            );
            const noteCard = {
              id: card.id,
              player: card.player,
              number: card.number,
              year: card.setYear ?? profile.year,
              brand: card.setBrand ?? profile.brand,
            };
            const shown = [...matches, ...flagged];

            return (
              <article key={card.id} className="rounded-md border border-border bg-card">
                <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row">
                  <div className="flex min-w-0 flex-1 items-start gap-4">
                    <span className="grid h-12 w-12 shrink-0 place-items-center bg-[var(--red)] font-serif text-lg text-white">
                      {card.number}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <h2 className="font-serif text-2xl leading-none sm:text-3xl">{card.player}</h2>
                        <button
                          type="button"
                          className={actionClass}
                          onClick={() => {
                            setCardError(null);
                            setConfirmDelete(null);
                            setCardForm({ id: card.id, draft: draftFromCard(card) });
                          }}
                        >
                          Edit
                        </button>
                        {confirmDelete === card.id ? (
                          <>
                            <button
                              type="button"
                              className={actionClass}
                              onClick={() => {
                                onChange({ ...collection, cards: cards.filter((item) => item.id !== card.id) });
                                setConfirmDelete(null);
                              }}
                            >
                              Confirm delete
                            </button>
                            <button type="button" className={actionClass} onClick={() => setConfirmDelete(null)}>
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button type="button" className={actionClass} onClick={() => setConfirmDelete(card.id)}>
                            Delete
                          </button>
                        )}
                      </div>
                      {card.pop ? <p className="mt-2 text-sm">{popText(card.pop)}</p> : null}
                      {card.cardfactsUrl ? (
                        <a
                          href={card.cardfactsUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="mt-1 inline-block text-sm underline decoration-[#e0d0b4] underline-offset-4 hover:decoration-[var(--red)]"
                        >
                          CardFacts
                        </a>
                      ) : null}
                      {card.note ? <p className="mt-2 text-sm text-muted">{card.note}</p> : null}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:w-72">
                    <label className="grid gap-1 text-xs tracking-wide text-muted uppercase" htmlFor={`grade-${card.id}`}>
                      Minimum grade
                      <Input
                        id={`grade-${card.id}`}
                        inputMode="decimal"
                        min={1}
                        max={10}
                        step={0.5}
                        value={grades[card.id] ?? String(card.minGrade)}
                        onChange={(event) => setGrades((current) => ({ ...current, [card.id]: event.target.value }))}
                      />
                    </label>
                    <label className="grid gap-1 text-xs tracking-wide text-muted uppercase" htmlFor={`price-${card.id}`}>
                      Max price
                      <Input
                        id={`price-${card.id}`}
                        inputMode="decimal"
                        min={0}
                        placeholder="No cap"
                        value={caps[card.id] ?? (card.maxPrice == null ? "" : String(card.maxPrice))}
                        onChange={(event) => setCaps((current) => ({ ...current, [card.id]: event.target.value }))}
                      />
                    </label>
                  </div>
                </div>

                <div className="border-t border-border px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xs tracking-[0.16em] text-muted uppercase">Live</h3>
                    <a
                      href={ebayLink}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="text-sm underline decoration-[#e0d0b4] underline-offset-4 hover:decoration-[var(--red)]"
                    >
                      Open eBay search
                    </a>
                  </div>
                  {loading && !row ? <p className="py-3 text-sm text-muted">Waiting for this pull.</p> : null}
                  {row?.skipped ? (
                    <p className="py-3 text-sm text-muted">Not searched. The pull stopped at a rate limit.</p>
                  ) : null}
                  {row?.error ? <p className="py-3 text-sm text-[var(--red)]">{row.error}</p> : null}
                  {!loading && row && !row.skipped && matches.length === 0 && !row.error ? (
                    <p className="py-3 text-sm">{summary}</p>
                  ) : null}
                  {matches.length > 0 ? (
                    <>
                      <ul>
                        {matches.map((listing, index) => (
                          <ListingRow
                            key={`${listing.title}-${index}`}
                            listing={listing}
                            card={noteCard}
                            others={shown.filter((item) => item !== listing)}
                          />
                        ))}
                      </ul>
                      <p className="pt-3 text-sm font-medium text-primary">{summary}</p>
                    </>
                  ) : null}
                  {flagged.length > 0 ? (
                    <div className="mt-4 rounded-md bg-[var(--flag-bg)] px-3 py-2">
                      <h3 className="text-xs tracking-[0.16em] text-[var(--flag)] uppercase">Flagged qualifiers, not counted</h3>
                      <ul>
                        {flagged.map((listing, index) => (
                          <ListingRow
                            key={`${listing.title}-${index}`}
                            listing={listing}
                            card={noteCard}
                            others={shown.filter((item) => item !== listing)}
                          />
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>

                <div className="border-t border-border px-4 py-3 sm:px-5">
                  <h3 className="text-xs tracking-[0.16em] text-muted uppercase">Auction search</h3>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                    {links.map((link) => (
                      <li key={link.id}>
                        <a
                          href={link.href}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="text-sm underline decoration-[#e0d0b4] underline-offset-4 hover:decoration-[var(--red)]"
                        >
                          {link.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>

        <footer className="mt-8 max-w-3xl pb-10 text-sm text-muted">
          A search runs when you open this set or press Refresh. Listing data is not stored. The only comparison is the
          cheapest live copy. This browser waits 60 seconds between refreshes of the same set, and the server rejects
          extra searches from the same network.
        </footer>
      </main>
    </>
  );
}

const emptySetDraft: SetDraft = { name: "", year: "", brand: "Topps", checklistMax: "500", tagline: "" };
const WISHLIST_KEY = "set-closer-wishlist";

function emptyWishlist(): SavedCollection {
  return {
    id: "wishlist",
    name: "Wishlist",
    year: 1900,
    brand: "Card",
    checklistMax: 5000,
    tagline: "Each card uses its own year and set when a listing title is matched.",
    cards: [],
  };
}

export function Tracker({
  samples,
  initialSources,
}: {
  samples: SavedCollection[];
  initialSources: SourceStatus[];
}) {
  const [collections, setCollections] = useState(samples);
  const [wishlist, setWishlist] = useState<SavedCollection>(emptyWishlist);
  const [stored, setStored] = useState(false);
  const [active, setActive] = useState("collections");
  const [opened, setOpened] = useState<string[]>([]);
  const [pulledAt, setPulledAt] = useState<Record<string, string>>({});
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const [setForm, setSetForm] = useState<{ id: string; draft: SetDraft; cards: SavedCard[] } | null>(null);
  const [setError, setSetError] = useState<string | null>(null);
  const [cardForm, setCardForm] = useState<{ collectionId: string; id: string; draft: CardDraft } | null>(null);
  const [cardError, setCardError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const current = active === "wishlist" ? wishlist : collections.find((collection) => collection.id === active);

  useEffect(() => {
    const raw = localStorage.getItem(COLLECTIONS_KEY);
    if (raw !== null) {
      const parsed = parseCollections(raw);
      if (parsed) {
        // The saved want list lives in this browser. It is not available while the server renders the page.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCollections(parsed);
      }
    }
    const wishRaw = localStorage.getItem(WISHLIST_KEY);
    if (wishRaw !== null) {
      const parsed = parseCollections(wishRaw);
      const saved = parsed?.[0];
      if (saved && saved.id === "wishlist") setWishlist(saved);
    }
    setStored(true);
  }, []);

  useEffect(() => {
    if (!stored) return;
    localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(collections));
    localStorage.setItem(WISHLIST_KEY, JSON.stringify([wishlist]));
  }, [collections, wishlist, stored]);

  function updateCollection(next: SavedCollection) {
    setCollections((currentSets) => currentSets.map((collection) => (collection.id === next.id ? next : collection)));
  }

  function openSet(id: string) {
    setActive(id);
    setOpened((currentIds) => (currentIds.includes(id) ? currentIds : [...currentIds, id]));
  }

  return (
    <div>
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs tracking-[0.22em] text-[#e7c7a1] uppercase">{current ? current.name : "Your sets"}</p>
            <h1 className="mt-2 font-serif text-4xl leading-none sm:text-5xl">Set Closer</h1>
            <p className="mt-2 text-sm tracking-wide text-[#e7c7a1]">Built with Grok</p>
            <p className="mt-3 max-w-xl text-[#f6efe2]/85">
              {current
                ? current.tagline
                : "Add a set you want to finish, then open its tab to pull listings. Changes stay in this browser."}
            </p>
          </div>
          <div ref={setToolbar} />
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap gap-1 px-4 sm:px-6" role="tablist" aria-label="Sets">
          <button
            type="button"
            role="tab"
            id="tab-collections"
            aria-selected={active === "collections"}
            aria-controls="panel-collections"
            className={`rounded-t-md px-4 py-2 text-sm font-medium ${
              active === "collections" ? "bg-background text-foreground" : "text-[#f6efe2]/80 hover:bg-[#21483c]"
            }`}
            onClick={() => setActive("collections")}
          >
            Collections
          </button>
          {collections.map((collection) => (
            <button
              key={collection.id}
              type="button"
              role="tab"
              id={`tab-${collection.id}`}
              aria-selected={active === collection.id}
              aria-controls={`panel-${collection.id}`}
              className={`rounded-t-md px-4 py-2 text-sm font-medium ${
                active === collection.id ? "bg-background text-foreground" : "text-[#f6efe2]/80 hover:bg-[#21483c]"
              }`}
              onClick={() => openSet(collection.id)}
            >
              {collection.name}
            </button>
          ))}
          <button
            type="button"
            role="tab"
            id="tab-wishlist"
            aria-selected={active === "wishlist"}
            aria-controls="panel-wishlist"
            className={`rounded-t-md px-4 py-2 text-sm font-medium ${
              active === "wishlist" ? "bg-background text-foreground" : "text-[#f6efe2]/80 hover:bg-[#21483c]"
            }`}
            onClick={() => openSet("wishlist")}
          >
            Wishlist
          </button>
        </div>
      </header>

      <div id="panel-collections" role="tabpanel" aria-labelledby="tab-collections" hidden={active !== "collections"}>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-3xl text-sm text-muted">
              {collections.length === 0
                ? "No sets yet. Add the set you want to complete."
                : `${collections.length} ${collections.length === 1 ? "set" : "sets"} on this list. Open a tab to pull listings for that set.`}
            </p>
            <Button
              type="button"
              onClick={() => {
                setSetError(null);
                setCardForm(null);
                setSetForm({ id: newId("set"), draft: emptySetDraft, cards: [] });
              }}
            >
              Add a set
            </Button>
          </div>
          {setForm && setForm.cards.length === 0 && !collections.some((collection) => collection.id === setForm.id) ? (
            <div className="mt-4">
              <CollectionForm
                draft={setForm.draft}
                error={setError}
                onChange={(draft) => setSetForm({ ...setForm, draft })}
                onCancel={() => {
                  setSetForm(null);
                  setSetError(null);
                }}
                onSave={() => {
                  const built = buildCollection(setForm.draft, setForm.id, setForm.cards);
                  if (typeof built === "string") {
                    setSetError(built);
                    return;
                  }
                  setCollections((currentSets) => [...currentSets, built]);
                  setSetForm(null);
                  setSetError(null);
                  setCardForm({ collectionId: built.id, id: newId("card"), draft: emptyCardDraft() });
                }}
              />
            </div>
          ) : null}
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {collections.map((collection) => (
              <li key={collection.id} className="flex flex-col rounded-md border border-border bg-card p-5">
                {setForm?.id === collection.id ? (
                  <CollectionForm
                    draft={setForm.draft}
                    error={setError}
                    onChange={(draft) => setSetForm({ ...setForm, draft })}
                    onCancel={() => {
                      setSetForm(null);
                      setSetError(null);
                    }}
                    onSave={() => {
                      const built = buildCollection(setForm.draft, setForm.id, collection.cards);
                      if (typeof built === "string") {
                        setSetError(built);
                        return;
                      }
                      updateCollection(built);
                      setSetForm(null);
                      setSetError(null);
                    }}
                  />
                ) : (
                  <>
                    <p className="text-xs tracking-[0.16em] text-muted uppercase">{collection.year}</p>
                    <h2 className="mt-1 font-serif text-3xl leading-none">{collection.name}</h2>
                    <p className="mt-3 text-sm text-muted">
                      {collection.cards.length} {collection.cards.length === 1 ? "card" : "cards"} on the want list
                    </p>
                    <p className="mt-2 text-sm">
                      {collection.cards.length ? collection.cards.map((card) => card.player).join(", ") : "No cards yet."}
                    </p>
                    <p className="mt-3 text-sm text-muted">{pulledAt[collection.id] ? `Pulled ${pulledAt[collection.id]}` : "Not opened yet"}</p>
                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
                      <button type="button" className={actionClass} onClick={() => openSet(collection.id)}>
                        Open
                      </button>
                      <button
                        type="button"
                        className={actionClass}
                        onClick={() => {
                          setSetError(null);
                          setCardForm(null);
                          setConfirmDelete(null);
                          setSetForm({ id: collection.id, draft: draftFromCollection(collection), cards: collection.cards });
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className={actionClass}
                        onClick={() => {
                          setCardError(null);
                          setSetForm(null);
                          setCardForm({ collectionId: collection.id, id: newId("card"), draft: emptyCardDraft() });
                        }}
                      >
                        Add card
                      </button>
                      {confirmDelete === collection.id ? (
                        <>
                          <button
                            type="button"
                            className={actionClass}
                            onClick={() => {
                              setCollections((currentSets) => currentSets.filter((item) => item.id !== collection.id));
                              if (active === collection.id) setActive("collections");
                              setConfirmDelete(null);
                              if (cardForm?.collectionId === collection.id) setCardForm(null);
                            }}
                          >
                            Confirm delete
                          </button>
                          <button type="button" className={actionClass} onClick={() => setConfirmDelete(null)}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button type="button" className={actionClass} onClick={() => setConfirmDelete(collection.id)}>
                          Delete
                        </button>
                      )}
                    </div>
                    {collection.cards.length ? (
                      <ul className="mt-4 grid gap-2 border-t border-border pt-3">
                        {collection.cards.map((card) => (
                          <li key={card.id} className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                            <span>
                              #{card.number} {card.player}
                            </span>
                            <span className="flex gap-3">
                              <button
                                type="button"
                                className={actionClass}
                                onClick={() => {
                                  setCardError(null);
                                  setCardForm({ collectionId: collection.id, id: card.id, draft: draftFromCard(card) });
                                }}
                              >
                                Edit
                              </button>
                              {confirmDelete === card.id ? (
                                <button
                                  type="button"
                                  className={actionClass}
                                  onClick={() => {
                                    updateCollection({ ...collection, cards: collection.cards.filter((item) => item.id !== card.id) });
                                    setConfirmDelete(null);
                                  }}
                                >
                                  Confirm delete
                                </button>
                              ) : (
                                <button type="button" className={actionClass} onClick={() => setConfirmDelete(card.id)}>
                                  Delete
                                </button>
                              )}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {cardForm?.collectionId === collection.id ? (
                      <CardForm
                        draft={cardForm.draft}
                        error={cardError}
                        onChange={(draft) => setCardForm({ ...cardForm, draft })}
                        onCancel={() => {
                          setCardForm(null);
                          setCardError(null);
                        }}
                        onSave={() => {
                          const built = buildCard(cardForm.draft, cardForm.id, collection.checklistMax);
                          if (typeof built === "string") {
                            setCardError(built);
                            return;
                          }
                          const exists = collection.cards.some((card) => card.id === built.id);
                          updateCollection({
                            ...collection,
                            cards: exists
                              ? collection.cards.map((card) =>
                                  card.id === built.id
                                    ? { ...card, ...built, pop: card.pop, cardfactsUrl: card.cardfactsUrl, note: card.note, mustInclude: card.mustInclude, mustExclude: card.mustExclude, owned: card.owned, myValue: card.myValue, team: card.team, disputed: card.disputed, suffix: card.suffix, setYear: card.setYear, setBrand: card.setBrand }
                                    : card,
                                )
                              : [...collection.cards, built],
                          });
                          setCardForm(null);
                          setCardError(null);
                        }}
                      />
                    ) : null}
                  </>
                )}
              </li>
            ))}
          </ul>
          <footer className="mt-8 flex max-w-3xl flex-col gap-3 pb-10 text-sm text-muted">
            <p>Sets and cards you add, edit, or delete stay in this browser. The sample sets come back if you restore them.</p>
            <button
              type="button"
              className={`${actionClass} self-start`}
              onClick={() => {
                setCollections(samples);
                setSetForm(null);
                setCardForm(null);
                setConfirmDelete(null);
                setActive("collections");
              }}
            >
              Restore sample sets
            </button>
          </footer>
        </main>
      </div>

      {collections.map((collection) =>
        opened.includes(collection.id) ? (
          <div
            key={collection.id}
            id={`panel-${collection.id}`}
            role="tabpanel"
            aria-labelledby={`tab-${collection.id}`}
            hidden={active !== collection.id}
          >
            <SetBoard
              collection={collection}
              initialSources={initialSources}
              toolbar={toolbar}
              showToolbar={active === collection.id}
              onPulled={(when) => setPulledAt((currentTimes) => ({ ...currentTimes, [collection.id]: when }))}
              onChange={updateCollection}
            />
          </div>
        ) : null,
      )}
      {opened.includes("wishlist") ? (
        <div id="panel-wishlist" role="tabpanel" aria-labelledby="tab-wishlist" hidden={active !== "wishlist"}>
          <SetBoard
            collection={wishlist}
            initialSources={initialSources}
            toolbar={toolbar}
            showToolbar={active === "wishlist"}
            onPulled={(when) => setPulledAt((currentTimes) => ({ ...currentTimes, wishlist: when }))}
            onChange={setWishlist}
          />
        </div>
      ) : null}
    </div>
  );
}
