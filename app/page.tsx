import { builtSets, savedFromBuiltSet } from "@/data/sets";
import { Tracker } from "@/components/tracker";
import { buildAdapters } from "@/lib/sources/registry";
import type { SourceStatus } from "@/lib/types";

export default function Page() {
  const adapters = buildAdapters();
  const samples = builtSets.map(savedFromBuiltSet);
  const initialSources: SourceStatus[] = adapters.map((adapter) =>
    adapter.id === "ebay"
      ? { id: adapter.id, label: adapter.label, mode: "missing-keys", note: "Checking this pull." }
      : { id: adapter.id, label: adapter.label, mode: "link-only", note: "No official API confirmed. Search link only." },
  );

  return <Tracker samples={samples} initialSources={initialSources} />;
}
