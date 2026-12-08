import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const scpAdapter = createStubAdapter({
  id: "scp",
  label: "SCP",
  envVars: ["SCP_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ s: cardQuery(card, set) });
    return `https://www.scpauctions.com/?${params.toString()}`;
  },
});
