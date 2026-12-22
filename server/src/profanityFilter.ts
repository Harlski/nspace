import { Filter } from "bad-words";

/** Extra terms beyond the default library (lowercase). Shared by usernames and chat. */
const CUSTOM_PROFANITY_WORDS = [
  "nimslut",
  "nimporn",
];

const profanityFilter = new Filter();
if (CUSTOM_PROFANITY_WORDS.length > 0) {
  profanityFilter.addWords(...CUSTOM_PROFANITY_WORDS);
}

export type CensorChatResult = {
  censored: string;
  wasFiltered: boolean;
  original?: string;
};

export function isProfane(text: string): boolean {
  return profanityFilter.isProfane(String(text ?? ""));
}

/** True when censored output has no meaningful characters (empty or asterisks only). */
export function isEmptyAfterCensor(censored: string): boolean {
  const trimmed = String(censored ?? "").trim();
  if (!trimmed) return true;
  return trimmed.replace(/\*+/g, "").trim().length === 0;
}

export function censorChat(raw: string): CensorChatResult {
  const input = String(raw ?? "");
  if (!profanityFilter.isProfane(input)) {
    return { censored: input, wasFiltered: false };
  }
  const censored = profanityFilter.clean(input).trim();
  return {
    censored,
    wasFiltered: true,
    original: input,
  };
}

const LEET: Record<string, string> = {
  "0": "o",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "8": "b",
  "9": "g",
  "@": "a",
  $: "s",
  "€": "e",
  "+": "t",
};
const BLOCKED_WORDS = new Set(profanityFilter.list.map((w) => w.toLowerCase()));

/** Spellings of one token to look up: plain, digits read as letters, long letter runs shortened. */
function tokenIsBlocked(token: string): boolean {
  if (!/[a-z]/.test(token)) return false;
  for (const one of ["i", "l"]) {
    const word = token
      .replace(/[1!|]/g, one)
      .replace(/[0345789@$€+]/g, (c) => LEET[c] ?? c)
      .replace(/[^a-z]/g, "");
    if (BLOCKED_WORDS.has(word)) return true;
    if (/(.)\1\1/.test(word)) {
      if (BLOCKED_WORDS.has(word.replace(/(.)\1\1+/g, "$1"))) return true;
      if (BLOCKED_WORDS.has(word.replace(/(.)\1\1+/g, "$1$1"))) return true;
    }
  }
  return false;
}

/**
 * Stricter check for text that stays in the world. Also catches number spellings ("SH1T"),
 * stretched words, and words split by spaces, dots or line breaks ("F U C K", "FU\nCK").
 */
export function isProfaneSignText(raw: string): boolean {
  const text = String(raw ?? "").toLowerCase();
  if (isProfane(text) || isProfane(text.replace(/\n/g, " "))) return true;
  const tokens = text.split(/\s+/).filter(Boolean);
  // "F.U.C.K" and "F-U-C-K" read as one word.
  if (tokens.some(tokenIsBlocked)) return true;
  // Runs of single characters.
  let run = "";
  for (const t of [...tokens, "  "]) {
    if (t.length === 1) {
      run += t;
      continue;
    }
    if (run.length > 2 && tokenIsBlocked(run)) return true;
    run = "";
  }
  // A word broken in two or three pieces; three-letter results are too often innocent.
  for (let i = 0; i < tokens.length; i++) {
    let joined = tokens[i]!;
    for (let j = i + 1; j < Math.min(tokens.length, i + 3); j++) {
      joined += tokens[j]!;
      if (joined.length >= 4 && tokenIsBlocked(joined)) return true;
    }
  }
  return false;
}
