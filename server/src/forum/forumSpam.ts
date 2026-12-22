/**
 * Forum spam filter. Pure: the store supplies the wallet's history, this decides.
 *
 * Three outcomes. `allow` publishes at once. `hold` saves the post but shows it only to its
 * author and admins until an admin approves it. `reject` saves nothing and tells the author why.
 *
 * Wallets are free to make, so limits lean on standing rather than identity: a new wallet gets
 * tighter limits and has outside links held, and both ease once it has a few accepted posts.
 */
import { censorChat, isEmptyAfterCensor } from "../profanityFilter.js";

export const FORUM_TITLE_MIN = 4;
export const FORUM_TITLE_MAX = 90;
export const FORUM_BODY_MIN = 2;
export const FORUM_BODY_MAX = 2000;

export const FORUM_LIMITS = {
  newcomer: { postGapMs: 20_000, threadGapMs: 120_000, threadsPerDay: 3, postsPerDay: 20 },
  trusted: { postGapMs: 8_000, threadGapMs: 30_000, threadsPerDay: 10, postsPerDay: 120 },
} as const;

/** First-ever posts accepted across all wallets in ten minutes before more are held. */
export const FORUM_FRESH_WALLET_BURST = 10;

export type ForumPostHistory = {
  trusted: boolean;
  /** Every saved post counts, including held ones, so holding is not a way around limits. */
  lastPostAt: number;
  lastThreadAt: number;
  threadsLastDay: number;
  postsLastDay: number;
  /** This wallet already posted the same text in the last day. */
  duplicateOwn: boolean;
  /** Another wallet posted the same text in the last day. */
  duplicateOther: boolean;
  /** This wallet has never posted. */
  firstPost: boolean;
  freshWalletsLastTenMin: number;
};

export type ForumVerdict =
  | { action: "allow"; title: string; body: string }
  | { action: "hold"; title: string; body: string; reason: string }
  | { action: "reject"; error: string; retryAfterMs?: number };

/** Hosts anyone may link to without review. Subdomains included. */
const TRUSTED_LINK_HOSTS = ["nimiq.space", "nimiq.com", "nimiq.watch", "nimiq.live"];

const TLD =
  "com|net|org|io|xyz|app|site|online|top|club|info|biz|me|co|gg|ru|cn|link|live|shop|store|vip|win|bet|casino|finance|exchange|cash|money|pro|dev|space|watch|to|ly|cc|tk";
const LINK_RE = new RegExp(
  `(?:https?:\\/\\/|www\\.)[^\\s<>"']+|\\b(?:[a-z0-9-]+\\.)+(?:${TLD})\\b(?:\\/[^\\s<>"']*)?`,
  "giu"
);
const WALLET_RE = /\bNQ\d{2}(?:[\s-]?[0-9A-Z]{4}){8}\b/iu;

/** Nobody has a good reason to type these on a public board. Held whatever the wallet's standing. */
const DANGER_RES: RegExp[] = [
  /\b(?:enter|send|share|give|dm|paste|type|submit|verify|confirm)\b[^.\n]{0,40}\b(?:seed|recovery|secret|24|twelve|twenty.?four)[\s-]*(?:phrase|words?)\b/iu,
  /\b(?:enter|send|share|give|dm|paste|submit|verify)\b[^.\n]{0,40}\b(?:private key|login file|wallet password)\b/iu,
  /\b(?:double|triple|multiply)\s+your\s+(?:nim|crypto|coins?|btc|money)\b/iu,
  /\bsend\b[^.\n]{0,30}\b(?:nim|btc|eth|usdt|usdc)\b[^.\n]{0,40}\b(?:get|receive|back|return)\b/iu,
];

/** Signals that only add up to something together, or on a wallet with no standing. */
const SPAM_SIGNALS: Array<[RegExp, number]> = [
  [/\b(?:free|claim)\b[^.\n]{0,20}\b(?:airdrop|tokens?|giveaway|usdt|btc|eth)\b/iu, 2],
  [/\bairdrop\b/iu, 1],
  [/\b(?:whatsapp|telegram|t\.me|discord\.gg|signal)\b[^\n]{0,30}(?:\+?\d{6,}|@\w{4,}|\/\w{3,})/iu, 2],
  [/\b(?:guaranteed|risk.?free|passive)\s+(?:profits?|returns?|income)\b/iu, 2],
  [/\b(?:casino|betting|escorts?|viagra|forex signals?|porn)\b/iu, 2],
  [/\b(?:dm|message|contact|text)\s+me\s+(?:now|for|to)\b/iu, 1],
  [/(.)\1{9,}/u, 1],
];

/** Remove invisible and direction-changing characters, tame stacked accents, tidy whitespace. */
export function cleanForumText(raw: unknown, opts: { multiline: boolean }): string {
  let s = String(raw ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[​‎‏‪-‮⁠-⁩﻿]/g, "")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, " ")
    .replace(/(\p{M}{2})\p{M}+/gu, "$1");
  s = opts.multiline
    ? s.replace(/[^\S\n]+\n/g, "\n").replace(/\n{3,}/g, "\n\n")
    : s.replace(/\s+/g, " ");
  return s.trim();
}

/** What two posts must share to count as the same text: letters and digits only, look-alikes folded. */
export function forumTextKey(title: string, body: string): string {
  return `${title} ${body}`
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "")
    .slice(0, 400);
}

export function outsideLinks(text: string): string[] {
  const out: string[] = [];
  for (const m of text.normalize("NFKC").matchAll(LINK_RE)) {
    const raw = m[0];
    let host = "";
    let userinfo = false;
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      host = u.hostname.toLowerCase();
      userinfo = Boolean(u.username || u.password);
    } catch {
      out.push(raw);
      continue;
    }
    const known = TRUSTED_LINK_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
    if (!known || userinfo) out.push(raw);
  }
  return out;
}

function isShouting(text: string): boolean {
  const letters = text.replace(/[^\p{L}]/gu, "");
  if (letters.length < 24) return false;
  return letters.replace(/[^\p{Lu}]/gu, "").length / letters.length > 0.75;
}

/** Content rules only, no rate limits. Used for edits, and as the second half of a new post. */
export function checkForumContent(
  input: { title: string | null; body: string },
  trusted: boolean
): ForumVerdict {
  let title = input.title === null ? "" : cleanForumText(input.title, { multiline: false });
  let body = cleanForumText(input.body, { multiline: true });

  if (input.title !== null) {
    if (title.length < FORUM_TITLE_MIN) return { action: "reject", error: "title_too_short" };
    if (title.length > FORUM_TITLE_MAX) return { action: "reject", error: "title_too_long" };
  }
  if (body.length < FORUM_BODY_MIN) return { action: "reject", error: "body_too_short" };
  if (body.length > FORUM_BODY_MAX) return { action: "reject", error: "body_too_long" };

  // Same word filter as in-game chat.
  title = censorChat(title).censored;
  body = censorChat(body).censored;
  if (isEmptyAfterCensor(body) || (input.title !== null && isEmptyAfterCensor(title))) {
    return { action: "reject", error: "language" };
  }

  const text = `${title}\n${body}`;
  const flat = text.normalize("NFKC");
  const hold = (reason: string): ForumVerdict => ({ action: "hold", title, body, reason });

  if (DANGER_RES.some((re) => re.test(flat))) return hold("scam_wording");

  const links = outsideLinks(text);
  if (links.length > (trusted ? 4 : 0)) return hold("links");

  let score = 0;
  for (const [re, points] of SPAM_SIGNALS) if (re.test(flat)) score += points;
  if (isShouting(text)) score += 1;
  if (WALLET_RE.test(flat)) score += trusted ? 0 : 2;
  if (score >= (trusted ? 4 : 2)) return hold("spam_signals");

  return { action: "allow", title, body };
}

export function checkForumPost(
  input: { title: string | null; body: string },
  history: ForumPostHistory,
  now: number
): ForumVerdict {
  const limits = history.trusted ? FORUM_LIMITS.trusted : FORUM_LIMITS.newcomer;
  const isThread = input.title !== null;

  // Content first: a typo should not cost the author their cooldown.
  const verdict = checkForumContent(input, history.trusted);
  if (verdict.action === "reject") return verdict;

  const wait = Math.max(
    history.lastPostAt + limits.postGapMs - now,
    isThread ? history.lastThreadAt + limits.threadGapMs - now : 0
  );
  if (wait > 0) return { action: "reject", error: "slow_down", retryAfterMs: wait };
  if (history.duplicateOwn) return { action: "reject", error: "duplicate" };
  if (isThread && history.threadsLastDay >= limits.threadsPerDay) {
    return { action: "reject", error: "daily_threads" };
  }
  if (history.postsLastDay >= limits.postsPerDay) {
    return { action: "reject", error: "daily_posts" };
  }
  if (verdict.action === "hold") return verdict;

  const { title, body } = verdict;
  // The same text from two wallets is a raid unless it is something short like "me too".
  if (history.duplicateOther && forumTextKey(title, body).length >= 24) {
    return { action: "hold", title, body, reason: "copied_text" };
  }
  if (history.firstPost && history.freshWalletsLastTenMin >= FORUM_FRESH_WALLET_BURST) {
    return { action: "hold", title, body, reason: "new_wallet_burst" };
  }
  return verdict;
}
