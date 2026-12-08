import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const cleanSweepAdapter = createStubAdapter({
  id: "clean-sweep",
  label: "Clean Sweep",
  envVars: ["CLEAN_SWEEP_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({
      search: "1",
      listing_type: "auction",
      searchtext: cardQuery(card, set),
    });
    return `https://marketplace.cleansweepauctions.com/listview.cgi?${params.toString()}`;
  },
});
