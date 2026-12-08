import { collections } from "@/config/watchlist";
import { Tracker } from "@/components/tracker";
import type { SavedCollection } from "@/lib/collections";
import { buildAdapters } from "@/lib/sources/registry";
import type { SourceStatus } from "@/lib/types";

export default function Page() {
  const adapters = buildAdapters();
  const samples: SavedCollection[] = collections.map((collection) => ({
    id: collection.id,
    name: collection.profile.name,
    year: collection.profile.year,
    brand: collection.profile.brand,
    checklistMax: collection.profile.checklistMax,
    tagline: collection.profile.tagline,
    cards: collection.cards.map((card) => ({
      id: card.id,
      number: card.number,
      player: card.player,
      lastName: card.lastName,
      names: card.names,
      minGrade: card.minGrade,
      maxPrice: card.maxPrice,
      mustInclude: card.mustInclude ?? [],
      mustExclude: card.mustExclude ?? [],
      note: card.note ?? null,
      pop: card.pop ?? null,
      cardfactsUrl: card.cardfactsUrl ?? null,
    })),
  }));
  const initialSources: SourceStatus[] = adapters.map((adapter) =>
    adapter.id === "ebay"
      ? { id: adapter.id, label: adapter.label, mode: "missing-keys", note: "Checking this pull." }
      : { id: adapter.id, label: adapter.label, mode: "link-only", note: "No official API confirmed. Search link only." },
  );

  return <Tracker samples={samples} initialSources={initialSources} />;
}
