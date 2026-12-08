import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const hugginsScottAdapter = createStubAdapter({
  id: "huggins-scott",
  label: "Huggins & Scott",
  envVars: ["HUGGINS_SCOTT_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ query: cardQuery(card, set) });
    return `https://hugginsandscott.com/archives?${params.toString()}`;
  },
});
