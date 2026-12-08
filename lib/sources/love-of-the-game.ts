import type { SetProfile } from "@/lib/types";
import { cardQuery } from "@/lib/sources/query";
import { createStubAdapter } from "@/lib/sources/stub";

/** Link only: no official API. */
export const loveOfTheGameAdapter = createStubAdapter({
  id: "love-of-the-game",
  label: "Love of the Game",
  envVars: ["LOVE_OF_THE_GAME_API_KEY"],
  searchUrl(card, set?: SetProfile) {
    const params = new URLSearchParams({ s: cardQuery(card, set) });
    return `https://www.loveofthegameauctions.com/?${params.toString()}`;
  },
});
