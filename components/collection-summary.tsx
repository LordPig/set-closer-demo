"use client";

import { builtSetById } from "@/data/sets";
import { formatMoney } from "@/lib/format";
import { ownedValue } from "@/lib/inventory";
import type { SavedCard } from "@/lib/collections";

export function CollectionSummary({
  cards,
  liveAsks,
  setId,
  onChange,
}: {
  cards: SavedCard[];
  liveAsks: Record<string, number | null>;
  setId: string;
  onChange: (cards: SavedCard[]) => void;
}) {
  const catalog = builtSetById(setId);
  const totals = ownedValue(cards, liveAsks);
  const owned = cards.filter((card) => card.owned).length;

  function update(id: string, patch: Partial<SavedCard>) {
    onChange(cards.map((card) => (card.id === id ? { ...card, ...patch } : card)));
  }

  return (
    <section className="mt-6">
      {catalog ? (
        <p className="max-w-3xl text-sm text-muted">
          {catalog.about} Sources:{" "}
          {catalog.sources.map((source, index) => (
            <span key={source.url}>
              {index > 0 ? ", " : ""}
              <a className="underline decoration-[#e0d0b4] underline-offset-4" href={source.url} target="_blank" rel="noreferrer noopener">
                {source.name}
              </a>
            </span>
          ))}
          .{" "}
          <a className="underline decoration-[#e0d0b4] underline-offset-4" href={catalog.beckettUrl} target="_blank" rel="noreferrer noopener">
            View on Beckett
          </a>{" "}
          is a link only. This app does not read Beckett.
        </p>
      ) : null}
      <div className="mt-3 grid gap-2 rounded-md border border-border bg-card p-4 text-sm sm:grid-cols-3">
        <p>
          <span className="block text-xs tracking-wide text-muted uppercase">Owned</span>
          {owned} of {cards.length}
        </p>
        <p>
          <span className="block text-xs tracking-wide text-muted uppercase">Manual values</span>
          {formatMoney(totals.manual)} on {totals.manualCount} owned {totals.manualCount === 1 ? "card" : "cards"} you typed
        </p>
        <p>
          <span className="block text-xs tracking-wide text-muted uppercase">Live eBay asks</span>
          {formatMoney(totals.live)} on {totals.liveCount} owned {totals.liveCount === 1 ? "card" : "cards"} in this pull. Not sold prices.
        </p>
      </div>
      <div className="mt-3 max-h-[28rem] overflow-auto rounded-md border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-card text-xs tracking-wide text-muted uppercase">
            <tr>
              <th className="px-3 py-2">Have</th>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Player</th>
              <th className="px-3 py-2">Team</th>
              <th className="px-3 py-2">My value</th>
              <th className="px-3 py-2">Live ask</th>
            </tr>
          </thead>
          <tbody>
            {cards.map((card) => {
              const ask = liveAsks[card.id];
              return (
                <tr key={card.id} className="border-t border-border">
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={card.owned}
                      aria-label={`I have ${card.player}`}
                      onChange={(event) => update(card.id, { owned: event.target.checked })}
                    />
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {card.number}
                    {card.suffix ?? ""}
                  </td>
                  <td className="px-3 py-2">
                    {card.player}
                    {card.disputed ? <span className="ml-2 text-xs text-[var(--flag)]">Sources disagree</span> : null}
                    {card.note ? <span className="mt-1 block text-xs text-muted">{card.note}</span> : null}
                  </td>
                  <td className="px-3 py-2 text-muted">{card.team ?? ""}</td>
                  <td className="px-3 py-2">
                    <input
                      className="w-24 rounded-md border border-input bg-card px-2 py-1"
                      inputMode="decimal"
                      aria-label={`My value for ${card.player}`}
                      value={card.myValue == null ? "" : String(card.myValue)}
                      placeholder="Manual"
                      onChange={(event) => {
                        const raw = event.target.value.trim();
                        if (raw === "") {
                          update(card.id, { myValue: null });
                          return;
                        }
                        const value = Number(raw);
                        if (Number.isFinite(value) && value >= 0) update(card.id, { myValue: value });
                      }}
                    />
                  </td>
                  <td className="px-3 py-2 tabular-nums">{ask == null ? "—" : formatMoney(ask)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
