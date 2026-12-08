import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const mileHighAdapter = createStubAdapter({
  id: "mile-high",
  label: "Mile High",
  envVars: ["MILE_HIGH_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ q: cardQuery(card, set) });
    return `https://www.milehighcardco.com/search?${params.toString()}`;
  },
});
