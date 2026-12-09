# Set Closer

Set Closer is a small Next.js app for the cards you still need from one or more sets. A Collections tab lists every set. Each set has its own tab. Opening a tab lists that set's cards, pulls marketplace listings, and links out to auction houses. It compares the cheapest live PSA copy. It does not store listings, and it does not scrape sites that have no official API.

Set Closer is built with Grok. Each listing has an **Ask Grok** button that writes a sentence or two on whether that price looks good next to the other listings already on the card.

The repo ships with two sample sets, **1952 Topps** (Pafko, Mays, Mantle, Robinson, Mathews) and **1955 Topps** (Koufax, Killebrew, Clemente, Aaron, Snider). On the Collections tab, use **Add a set**, **Edit**, **Add card**, and **Delete** to build the sets you are closing. Those changes stay in this browser. `config/watchlist.ts` is only the starting sample.

![Set Closer in mock mode. The Collections, 1952 Topps, and 1955 Topps tabs sit under the title, and the 1952 tab shows example listings.](docs/mock-mode.png)

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local`
3. Leave `USE_MOCK=1` to try the screen with invented listings and no API keys. For live eBay, set `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` and set `USE_MOCK=0` (or remove it).
4. `npm run dev`
5. Open the localhost URL the dev server prints

`npm test` runs the matcher, pricing, adapter, rate-limit, and Grok-note checks. `npm run lint` runs ESLint.

Use your own marketplace and Grok keys. Keys stay on the server. Never prefix one with `NEXT_PUBLIC_`. Do not commit `.env.local`.

## Keeping your keys safe

Live eBay and Grok run only when the TCP connection to this server comes from the same machine (`127.0.0.1`, `::1`, or the IPv4-mapped form of those). `next dev` and `next start` listen on every interface by default and record that bind address (`0.0.0.0`) in the request URL; that still counts as local, because it is the server's own address, not a header the caller set. `Host` and `X-Forwarded-For` are not enough to unlock the keys, because a caller can set those. Any other socket gets the labeled example listings and the mock Grok note. The keys are not sent.

`ACCESS_PASSWORD` is optional and empty by default. With it unset, remote browsers always stay on example data. Set it when you deliberately want a remote browser to use the keys. The page then shows a password prompt. A match sets an httpOnly cookie; you can also send the password in the `x-set-closer-password` header. The check compares a hash, so it does not stop at the first wrong character.

`GROK_DAILY_LIMIT` defaults to 25 live notes per UTC day for the whole server process. The count is in memory: a restart clears it, and two processes do not share it. After the cap, Ask Grok returns the local comparison labeled **Daily Grok limit reached** and does not call xAI. The per-address rate limit still applies.

Also set a monthly spending limit in the [xAI console](https://console.x.ai/). That is the backstop if this process is restarted or run more than once. Never commit `.env.local`.

## Grok price notes

**Ask Grok** on a listing sends that listing and the other prices already on the card to Grok. The reply is one or two sentences on whether the total looks good, and why. The call is server-side only. It runs when you press the button, not on a timer. A note is remembered for that listing in the server process for about ten minutes. Notes use the same rate-limit helper as search, with their own counter, and they stop for the UTC day once `GROK_DAILY_LIMIT` is reached (25 if unset). A slow or failed call gives a local comparison instead of an error page. A remote browser without the access password gets the mock note instead of a live call.

1. Copy `.env.example` to `.env.local` if you have not already.
2. Set `XAI_API_KEY`. Leave `USE_MOCK` unset (or `0`) if you want a live note.
3. `XAI_MODEL` is optional. It defaults to `grok-4.7`, the current chat model in the [xAI model docs](https://docs.x.ai/docs/models). Requests go to `POST https://api.x.ai/v1/chat/completions` ([introduction](https://docs.x.ai/docs/introduction), [API reference](https://api.x.ai/docs/)).

With `USE_MOCK=1`, or with no `XAI_API_KEY`, the button still works. The note is a fixed comparison of the prices on the card, labeled **Mock Grok note**, and Grok is not called.

![A mock Grok note under the sample Andy Pafko listing. The note is labeled as an example and Grok was not called.](docs/grok-note.png)

## Your sets

The Collections tab is where you add, edit, and delete sets and cards. **Restore sample sets** brings back the two samples. `config/watchlist.ts` is the sample those buttons start from. Each object in `collections` is one tab.

- `profile.year` and `profile.brand` are the words a listing title must contain (`1952` and `Topps`, or `1955` and `Topps`, in the samples).
- `profile.name` is the tab label. `profile.tagline` is the line under the page title.
- `profile.checklistMax` is the highest card number. A larger number in a title is ignored.
- Card ids must be unique across every set.
- Each card needs an id, a number, the player, a last name, the first names or nicknames that count, and a minimum PSA grade.
- `maxPrice` caps the next refresh. Leave it `null` for no cap. The page can override grade and max price for that refresh. It does not write the edits back to the file.
- `mustInclude` keeps a title only when it contains one of those phrases (a color or a variation). `mustExclude` drops a title that contains any of those phrases.
- `pop` and `cardfactsUrl` are optional lines under the player name.

A title is kept when it names this set, this player, and this number, and the PSA grade is at least the minimum. Another checklist number in the same title is dropped. SGC, BGS, CGC, raw cards, reprints, customs, and lots are dropped. OC, MK, ST, PD, and OF are shown as flagged and are not counted in the cheapest line.

## Sources

Search goes through one adapter per site in `lib/sources`. Each adapter returns the same shape: source, title, url, price or current bid, shipping when known, grade, end time in Eastern Time, and a qualifier flag. Seller names and locations are removed before a listing can leave the parser.

| Source | State |
| --- | --- |
| eBay | Live when `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` are set. Production Browse API, client-credentials grant, scope `https://api.ebay.com/oauth/api_scope`. Category 261328 (Sports Trading Cards). |
| Goldin, Heritage, REA, Memory Lane, Lelands, Mile High, Clean Sweep, Fanatics Collect, SCP, Love of the Game, Huggins & Scott, Collector Investor Auctions, COMC | Link only. `implemented` stays false, so a key in the environment does not turn search on. |

`USE_MOCK=1` returns invented sample listings, labeled as example data, and does not call eBay.

### eBay rules

These are enforced in the route and the eBay adapter.

- No storage of eBay data. No database, no file, no cache beyond the single in-memory request, no logs of listing titles or prices, no price history, no seller usernames. Seller and location are dropped before the response is built.
- No background polling, cron, or scheduled job. A search runs only when you open a set tab or press Refresh.
- The browser waits 60 seconds before Refresh can run again. The server also limits `POST /api/search` to 4 requests in any 60-second window from one address, and 30 in that window for the whole process. The counters live in memory in that Node process. A restart clears them, and two processes do not share a counter. A rejected refresh is not retried.
- On HTTP 429 or an eBay rate-limit error, the pull stops and the page shows a message. Nothing is retried.
- No averages, sold comps, or other computed eBay stats. "Cheapest of N live PSA X" is the only comparison.
- No scraping of ebay.com. Live results come from the [Browse API item summary search](https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search). "Open eBay search" is a normal outbound link.

Auction-house rows follow the same no-storage, no-polling, on-demand rules. They do not fetch those sites. Each card's "Auction search" links are ordinary browser links.

## Add a marketplace

Add a source only when the site publishes an official, documented API for searching listings, and using it does not break that site's terms. Do not scrape, and do not call an unofficial or internal endpoint.

1. Add `lib/sources/<name>.ts` that exports a `SourceAdapter` (`lib/sources/types.ts`). `lib/sources/ebay.ts` is the pattern: `implemented: true`, and `isEnabled` true only when its env vars are set (`enabledWhenConfigured`). In mock mode, return invented rows instead of calling the network.
2. Parse the response in a separate file. Copy title, url, price or bid, shipping, and end time only. Drop seller names, locations, and images inside the parser, before a listing is built. Run the hits through `toLiveListing` so the same matcher applies.
3. Register the adapter in `buildAdapters()` in `lib/sources/registry.ts`. A caller can also pass `adapters` into `searchWatchlist` in a test.
4. Add empty placeholders to `.env.example`. Do not use the `NEXT_PUBLIC_` prefix.
5. Add a parser test that proves seller and location fields cannot leave the parser.
6. If there is no official API, leave the stub (`lib/sources/stub.ts`) with `implemented: false`. A stub's `search` refuses rather than fetching the site.

## Marketplaces considered

Only eBay is wired up. The others below were checked for an official, documented public API that can search listings. Third-party scrapers and a site's private app endpoints were not treated as that API.

| Site | Official listing search? | Why it is or is not in the app |
| --- | --- | --- |
| eBay | Yes. [Browse API `GET /buy/browse/v1/item_summary/search`](https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search). Application token via the client-credentials grant. | Already integrated. Enabled only when `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` are set. |
| TCGplayer | A documented API exists ([getting started](https://docs.tcgplayer.com/docs/getting-started.md), [catalog search](https://docs.tcgplayer.com/docs/advanced-search.md)), but TCGplayer is no longer granting new API keys, and the search returns catalog product ids for games, not individual graded sports-card listings. | Not added. |
| Etsy | Open API v3 documents keyword search of active listings, [`GET /v3/application/listings/active`](https://developer.etsy.com/documentation/reference/#operation/findAllListingsActive). | Not added. Etsy is a general marketplace, access is an approved application, and graded vintage cards are incidental to it. |
| Whatnot | [Seller API](https://developers.whatnot.com/api-reference): products, orders, and shipments for the authenticated seller. `GET /products` is that seller's own catalog. | Not added. It is not a public listing search. |
| Alt | No developer API in the [Alt Help Center](https://support.alt.xyz/en/). | Not added. Third-party services that read alt.xyz are not Alt's API. |
| Fanatics Collect | No public marketplace API. [Fanatics EcoSystem](https://api.docs.fan/) is partner sign-in, not listing search. | Not added. The site's internal search index is not an official public API. Link only. |
| Goldin | No developer docs. The [user agreement](https://goldin.co/useragreement) forbids robots, spiders, and scrapers without Goldin's prior permission. | Not added. Link only. |
| Heritage Auctions | No developer docs on [ha.com](https://www.ha.com/). | Not added. Browser automation of the search pages would be scraping. Link only. |
| COMC | No API docs. The help center documents [on-site search](https://comc.zendesk.com/hc/en-us/articles/21599721706395-Power-Searching-Tips-Tricks), not an API. | Not added. Link only. |
| MySlabs | No official developer documentation. | Not added. |
| LiveAuctioneers | No official public search API found. | Not added. |
| REA, Memory Lane, Lelands, Mile High, Clean Sweep, SCP Auctions, Love of the Game, Huggins & Scott, Collector Investor | No official developer documentation found for listing search. | Not added. Each one stays a stub and an outbound link. |
