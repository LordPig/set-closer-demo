import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const goldinAdapter = createStubAdapter({
  id: "goldin",
  label: "Goldin",
  envVars: ["GOLDIN_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    return `https://goldin.co/buy?q=${encodeURIComponent(cardQuery(card, set))}`;
  },
});
