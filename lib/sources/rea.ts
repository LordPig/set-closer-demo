import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const reaAdapter = createStubAdapter({
  id: "rea",
  label: "REA",
  envVars: ["REA_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ query: cardQuery(card, set) });
    return `https://collectrea.com/archives?${params.toString()}`;
  },
});
