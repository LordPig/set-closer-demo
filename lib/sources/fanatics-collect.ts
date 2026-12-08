import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const fanaticsCollectAdapter = createStubAdapter({
  id: "fanatics-collect",
  label: "Fanatics Collect",
  envVars: ["FANATICS_COLLECT_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ q: cardQuery(card, set) });
    return `https://www.fanaticscollect.com/marketplace?${params.toString()}`;
  },
});
