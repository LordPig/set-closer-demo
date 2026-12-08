import { setForCard, setProfile } from "@/config/watchlist";
import type { QualifierCode, SetProfile, WatchCard } from "@/lib/types";

export type ExcludeReason =
  | "reprint-or-custom"
  | "lot"
  | "other-grader"
  | "raw"
  | "wrong-set"
  | "wrong-player"
  | "wrong-number"
  | "excluded-phrase"
  | "missing-phrase"
  | "no-psa-grade"
  | "below-minimum";

export type TitleEvaluation =
  | { status: "match"; grade: number }
  | { status: "flagged"; grade: number; qualifiers: QualifierCode[] }
  | { status: "exclude"; reason: ExcludeReason };

const GRADE_WORDS = new Set([
  "gem",
  "near",
  "very",
  "excellent",
  "mint",
  "nm",
  "ex",
  "vg",
  "mt",
  "gd",
  "fr",
  "pr",
  "good",
  "poor",
  "fair",
  "auth",
  "authentic",
  "dna",
  "oc",
  "mk",
  "st",
  "pd",
]);

const WORD_GRADES: Array<[RegExp, number]> = [
  [/\bgem(?:\s+mint|\s+mt)?\b/, 10],
  [/\bnear\s+mint(?:\s+mt|\s+mint)?\b|\bnm\s+mt\b/, 8],
  [/\bex\s+mt\b/, 6],
  [/\bvg\s+ex\b/, 4],
  [/\bnear\s+mint\b|\bnm\b/, 7],
  [/\bvery\s+good\b|\bvg\b/, 3],
  [/\bexcellent\b|\bex\b/, 5],
  [/\bmint\b/, 9],
  [/\bgood\b|\bgd\b/, 2],
  [/\bfair\b|\bfr\b/, 1.5],
  [/\bpoor\b|\bpr\b/, 1],
];

const GRADE_NUMBER = /^(?:10|[1-9])(?:\.\d+)?$/;

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/['"]/g, "")
    .replace(/&/g, " and ")
    .replace(/([a-z])(\d)/g, "$1 $2")
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/\++/g, " ")
    .replace(/#(\d)/g, "# $1")
    .replace(/[^a-z0-9#.\s]+/g, " ")
    .replace(/(?<!\d)\./g, " ")
    .replace(/\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePhrase(phrase: string): string {
  return phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
}

function hasPhrase(text: string, phrase: string): boolean {
  const pattern = escapePhrase(phrase);
  return new RegExp(`(?:^|\\s)${pattern}(?:\\s|$)`).test(text);
}

function isGradeToken(token: string): boolean {
  return GRADE_WORDS.has(token) || GRADE_NUMBER.test(token);
}

function parseGrade(tokens: string[]): number | null {
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i] !== "psa") continue;
    if (tokens[i + 1] === "dna") continue;
    const slice: string[] = [];
    for (let j = i + 1; j < tokens.length && j <= i + 8; j += 1) {
      const token = tokens[j];
      if (token === "#" || token === "grade" || token === "graded") continue;
      if (!isGradeToken(token)) break;
      slice.push(token);
    }
    const numeric = slice.find((token) => GRADE_NUMBER.test(token));
    if (numeric) {
      const grade = Number(numeric);
      if (grade >= 1 && grade <= 10) return grade;
    }
    const phrase = slice.join(" ");
    for (const [pattern, grade] of WORD_GRADES) {
      if (pattern.test(phrase)) return grade;
    }
    return null;
  }
  return null;
}

function qualifiersIn(original: string): QualifierCode[] {
  const window = original.match(/\bpsa\b(?:[^|\n]{0,48})/i)?.[0] ?? "";
  if (!window) return [];
  const codes = new Set<QualifierCode>();
  if (/\boff[\s-]?center(?:ed)?\b/i.test(window)) codes.add("OC");
  if (/\bprint\s+defect\b/i.test(window)) codes.add("PD");
  if (/\bout\s+of\s+focus\b/i.test(window)) codes.add("OF");
  for (const code of ["OC", "MK", "ST", "PD"] as const) {
    const token = new RegExp(`(?:^|[^A-Za-z0-9])${code}(?:[^A-Za-z0-9]|$)`, "i");
    const attached = new RegExp(`\\d\\s*\\+*\\s*${code}\\b`, "i");
    if (token.test(window) || attached.test(window)) codes.add(code);
  }
  const ofAttached = /(?:\(\s*of\s*\)|[-/]\s*of\b|\bof\s*[-/]|\d\s*\+*\s*of\b|\bpsa\s+of\s*\d)/i.test(window);
  const ofEnglish = /\d\s*\+*\s*of\s+(?:the|a|an|his|this|that)\b/i.test(window);
  if (ofAttached && !ofEnglish) codes.add("OF");
  return [...codes];
}

function stripPsaClauses(tokens: string[]): string {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i] !== "psa") {
      out.push(tokens[i]);
      continue;
    }
    let j = i + 1;
    if (tokens[j] === "dna") j += 1;
    while (j < tokens.length && j <= i + 8) {
      const token = tokens[j];
      if (token === "#" || token === "grade" || token === "graded" || isGradeToken(token)) {
        j += 1;
        continue;
      }
      break;
    }
    i = j - 1;
  }
  return out.join(" ");
}

function isThisSet(text: string, set: SetProfile): boolean {
  const year = String(set.year);
  if (!new RegExp(`(?:^|\\s)${year}(?:\\s|$)`).test(text)) return false;
  const brand = normalizeTitle(set.brand);
  if (!brand || !hasPhrase(text, brand)) return false;
  for (const match of text.matchAll(/\b(?:19|20)\d{2}\b/g)) {
    if (match[0] !== year) return false;
  }
  return true;
}

function extractCardNumbers(text: string, card: WatchCard, set: SetProfile): number[] {
  const found = new Set<number>();
  const add = (raw: string) => {
    const value = Number(raw);
    if (!Number.isInteger(value)) return;
    if (value === set.year) return;
    if (value < 1 || value > set.checklistMax) return;
    found.add(value);
  };
  for (const match of text.matchAll(/#\s*(\d{1,4})\b/g)) add(match[1]);
  for (const match of text.matchAll(/\b(?:no|number)\s+(\d{1,4})\b/g)) add(match[1]);
  const brand = escapePhrase(normalizeTitle(set.brand));
  if (brand) {
    for (const match of text.matchAll(new RegExp(`\\b${brand}\\s+(\\d{1,4})\\b`, "g"))) add(match[1]);
  }
  for (const name of [card.lastName, ...card.names]) {
    const escaped = escapePhrase(name);
    for (const match of text.matchAll(new RegExp(`\\b(\\d{1,4})\\s+${escaped}\\b`, "g"))) add(match[1]);
    for (const match of text.matchAll(new RegExp(`\\b${escaped}\\s+(\\d{1,4})\\b`, "g"))) add(match[1]);
  }
  return [...found];
}

function exclude(reason: ExcludeReason): TitleEvaluation {
  return { status: "exclude", reason };
}

/**
 * Decide whether a listing title is a clean PSA match, a flagged qualifier,
 * or something that must not be shown. The set is the card's collection in
 * config/watchlist.ts unless a caller passes one.
 */
export function evaluateTitle(title: string, card: WatchCard, set?: SetProfile): TitleEvaluation {
  const profile = set ?? setForCard(card.id) ?? setProfile;
  const text = normalizeTitle(title)
    .replace(/\bnot a reprint\b/g, " ")
    .replace(/\bno reprint\b/g, " ");

  if (/\b(reprints?|reprinted|reproductions?|replicas?|facsimile|counterfeit|fake|customs?|homemade|novelty|fantasy|tribute|bootleg|rp)\b/.test(text)) {
    return exclude("reprint-or-custom");
  }
  if (/\blots?\b|\byou pick\b|\bu pick\b|\bgroup of\b|\bcomplete set\b|\bcard lot\b|\bpair of\b|\bcombo\b/.test(text)) {
    return exclude("lot");
  }
  if (/\b(sgc|bgs|bvg|bccg|cgc|csg|hga|gma|ksa|gai)\b/.test(text)) {
    return exclude("other-grader");
  }
  if (/\braw\b|\bungraded\b|\bunslabbed\b|\bno grade\b/.test(text)) {
    return exclude("raw");
  }
  if (!isThisSet(text, profile)) return exclude("wrong-set");

  const playerNamed = hasPhrase(text, card.lastName) && card.names.some((name) => hasPhrase(text, name));
  if (!playerNamed) return exclude("wrong-player");

  const tokens = text.split(" ").filter(Boolean);
  const numbers = extractCardNumbers(stripPsaClauses(tokens), card, profile);
  if (!numbers.includes(card.number) || numbers.some((number) => number !== card.number)) {
    return exclude("wrong-number");
  }

  const excluded = (card.mustExclude ?? []).some((phrase) => hasPhrase(text, normalizeTitle(phrase)));
  if (excluded) return exclude("excluded-phrase");
  const required = card.mustInclude ?? [];
  if (required.length > 0 && !required.some((phrase) => hasPhrase(text, normalizeTitle(phrase)))) {
    return exclude("missing-phrase");
  }

  const grade = parseGrade(tokens);
  if (grade == null) return exclude("no-psa-grade");
  if (grade < card.minGrade) return exclude("below-minimum");

  const qualifiers = qualifiersIn(title);
  if (qualifiers.length > 0) return { status: "flagged", grade, qualifiers };
  return { status: "match", grade };
}
