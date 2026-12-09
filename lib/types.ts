export type QualifierCode = "OC" | "MK" | "ST" | "PD" | "OF";

export const QUALIFIER_LABELS: Record<QualifierCode, string> = {
  OC: "Off-center",
  MK: "Marks",
  ST: "Stain",
  PD: "Print defect",
  OF: "Out of focus",
};

export type QualifierFlag = {
  flagged: boolean;
  codes: QualifierCode[];
};

export type ShippingKind = "free" | "fixed" | "calculated" | "unknown";

/** A live listing after seller, location, and other unused marketplace fields are gone. */
export type LiveListing = {
  source: string;
  title: string;
  url: string;
  /** Listed price, or the current bid when the listing is an auction. */
  amount: number;
  currency: string;
  amountKind: "price" | "bid";
  shipping: number | null;
  shippingKind: ShippingKind;
  grade: number;
  /** ISO-8601 end time. Null when the listing has no end. */
  endsAt: string | null;
  /** The same instant in America/New_York. */
  endsAtEt: string | null;
  qualifier: QualifierFlag;
  /** True only for USE_MOCK sample rows. */
  example: boolean;
};

export type PopReport = {
  total: number;
  psa5: number;
  psa8: number;
};

/**
 * The set a title must name. `name` and `tagline` are page copy.
 * `year` and `brand` are what the matcher looks for.
 */
export type SetProfile = {
  name: string;
  year: number;
  brand: string;
  /** Highest checklist number. A larger number in a title is ignored. */
  checklistMax: number;
  tagline: string;
};

export type WatchCard = {
  id: string;
  number: number;
  player: string;
  lastName: string;
  /** First names and nicknames that count as this player. */
  names: string[];
  minGrade: number;
  maxPrice: number | null;
  /**
   * When non-empty, the title must contain at least one phrase
   * (a color, a variation, an error).
   */
  mustInclude?: string[];
  /** A title that contains any of these phrases is dropped. */
  mustExclude?: string[];
  pop?: PopReport | null;
  cardfactsUrl?: string | null;
  note?: string | null;
};

export type SourceMode = "live" | "example" | "missing-keys" | "link-only";

export type SourceStatus = {
  id: string;
  label: string;
  mode: SourceMode;
  note: string;
};

export type CardResult = {
  id: string;
  listings: LiveListing[];
  skipped: boolean;
  error: string | null;
};

export type SearchPayload = {
  pulledAt: string;
  pulledAtEt: string;
  example: boolean;
  rateLimited: boolean;
  message: string | null;
  sources: SourceStatus[];
  cards: CardResult[];
  /** local and password may use keys. locked is example data only. */
  access?: "local" | "password" | "locked";
};
