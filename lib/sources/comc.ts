import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const comcAdapter = createStubAdapter({
  id: "comc",
  label: "COMC",
  envVars: ["COMC_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const terms = cardQuery(card, set).split(/\s+/).map(encodeURIComponent).join("+");
    return `https://www.comc.com/Cards,i,${terms}`;
  },
});
