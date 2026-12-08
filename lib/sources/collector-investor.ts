import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const collectorInvestorAdapter = createStubAdapter({
  id: "collector-investor",
  label: "Collector Investor Auctions",
  envVars: ["COLLECTOR_INVESTOR_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({
      FullTextQuery: cardQuery(card, set),
      StatusFilter: "active_only",
    });
    return `https://bid.collectorinvestorauctions.com/Search?${params.toString()}`;
  },
});
