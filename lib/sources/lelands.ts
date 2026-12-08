import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const lelandsAdapter = createStubAdapter({
  id: "lelands",
  label: "Lelands",
  envVars: ["LELANDS_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ q: cardQuery(card, set) });
    return `https://lelands.com/search?${params.toString()}`;
  },
});
