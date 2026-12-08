import type { SetProfile, WatchCard } from "@/lib/types";
import { cleanSweepAdapter } from "@/lib/sources/clean-sweep";
import { collectorInvestorAdapter } from "@/lib/sources/collector-investor";
import { comcAdapter } from "@/lib/sources/comc";
import { fanaticsCollectAdapter } from "@/lib/sources/fanatics-collect";
import { goldinAdapter } from "@/lib/sources/goldin";
import { heritageAdapter } from "@/lib/sources/heritage";
import { hugginsScottAdapter } from "@/lib/sources/huggins-scott";
import { lelandsAdapter } from "@/lib/sources/lelands";
import { loveOfTheGameAdapter } from "@/lib/sources/love-of-the-game";
import { memoryLaneAdapter } from "@/lib/sources/memory-lane";
import { mileHighAdapter } from "@/lib/sources/mile-high";
import { ebaySearchUrl } from "@/lib/sources/query";
import { reaAdapter } from "@/lib/sources/rea";
import { scpAdapter } from "@/lib/sources/scp";
import type { SourceAdapter } from "@/lib/sources/types";

const houses: SourceAdapter[] = [
  goldinAdapter,
  heritageAdapter,
  reaAdapter,
  memoryLaneAdapter,
  lelandsAdapter,
  mileHighAdapter,
  cleanSweepAdapter,
  fanaticsCollectAdapter,
  scpAdapter,
  loveOfTheGameAdapter,
  hugginsScottAdapter,
  collectorInvestorAdapter,
  comcAdapter,
];

export function ebayHref(card: WatchCard, set: SetProfile): string {
  return ebaySearchUrl(card, set);
}

export function auctionLinks(card: WatchCard, set: SetProfile): { id: string; label: string; href: string }[] {
  return houses.map((adapter) => ({
    id: adapter.id,
    label: adapter.label,
    href: adapter.searchUrl(card, set),
  }));
}
