import type { WatchCard } from "@/lib/types";
import { enabledWhenConfigured, type SourceAdapter } from "@/lib/sources/types";

/**
 * A house with no confirmed official API.
 * `implemented` stays false, so keys in the environment do not turn it on.
 * `search` refuses rather than scraping. The UI keeps `searchUrl` as an outbound link.
 * Replace a stub only after an official documented API exists. Steps are in the README.
 * The same rules as eBay still apply: no storage, no polling, no retries, no seller fields.
 */
export function createStubAdapter(def: {
  id: string;
  label: string;
  envVars: readonly string[];
  searchUrl: (card: WatchCard) => string;
}): SourceAdapter {
  const adapter: SourceAdapter = {
    id: def.id,
    label: def.label,
    envVars: def.envVars,
    implemented: false,
    isEnabled() {
      return enabledWhenConfigured(adapter);
    },
    search() {
      return Promise.reject(new Error(`${def.label} is not implemented. Do not scrape this site.`));
    },
    searchUrl: def.searchUrl,
  };
  return adapter;
}
