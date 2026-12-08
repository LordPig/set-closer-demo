import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const heritageAdapter = createStubAdapter({
  id: "heritage",
  label: "Heritage",
  envVars: ["HERITAGE_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ term: cardQuery(card, set), mode: "live" });
    return `https://www.ha.com/c/search/results.zx?${params.toString()}`;
  },
});
