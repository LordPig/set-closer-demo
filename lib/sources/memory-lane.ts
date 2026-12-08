import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const memoryLaneAdapter = createStubAdapter({
  id: "memory-lane",
  label: "Memory Lane",
  envVars: ["MEMORY_LANE_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ search: cardQuery(card, set) });
    return `https://memorylaneinc.com/site/Lots/Search?${params.toString()}`;
  },
});
