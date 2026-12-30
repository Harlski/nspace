/**
 * What a recording keeps of a run: all of it once, and from then on only what is new, line by line. Every line is
 * something players were told, so an old recording stays as it was when the rules of a game change later. The server
 * writes them (`hall/kept.ts`) and session replay puts them together again (`replay/rooms/hallStates.ts`). Both have
 * the same file (`hallWorlds.test.ts`).
 */

/** What one player was told besides what everybody sees. */
export type Own = { a: string; view?: object; standing?: unknown };
/** How a run stands. */
export type State<R> = { run: R; own?: Own[] };
/** `n` counts the news of a room: none counts twice, and a missing one is noticed. */
export type Kept<R> =
  | ({ type: "hallRun"; n?: number } & State<R>)
  | { type: "hallNews"; n: number; news: News }
  /** Somebody who watches has sent an emoji to those who play. */
  | { type: "hallCheer"; cheer: number; address: string }
  | { type: "hallAct"; address: string; act: Act };
/** What a player says when they do not wait for the end to be complete. Only a recording needs it. */
export const SKIP = "skip";
/** Written by the server: this player went out of `run`, or away from its end. The floor may be free long before that. */
export const LEFT = "left";
/** What a player did besides walking. `at`: when, on the clock of the run. */
export type Act = { a: string; at?: number | null; [key: string]: string | number | null | undefined };

/**
 * `[v]`: it is `v` now. An object: what changed in it, by key, and 0 for what is gone. For a list `~` says how many
 * went from its beginning and what came at its end, and the keys are its places after that. For a long text `$` says
 * from where to where it is something else.
 */
export type News = [unknown] | { [key: string]: News | unknown[] | 0 };

/** A shorter text is said whole, so that an address is never torn apart (`replay/scrub.ts` has to find them). */
const LONG = 60;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const shortest = (all: News[]): News => all.reduce((a, b) => (JSON.stringify(b).length < JSON.stringify(a).length ? b : a));

/** From one state to the next. Null when nothing is new. Both are plain JSON. */
export function newsOf(was: unknown, is: unknown): News | null {
  if (was === is) return null;
  if (typeof was === "string" && typeof is === "string") return is.length < LONG ? [is] : textNews(was, is);
  if (Array.isArray(was) && Array.isArray(is)) return listNews(was, is);
  if (!isObj(was) || !isObj(is)) return [is];
  const out: Exclude<News, unknown[]> = {};
  for (const [k, v] of Object.entries(is)) {
    const news = Object.hasOwn(was, k) ? newsOf(was[k], v) : ([v] as [unknown]);
    if (news) out[k] = news;
  }
  for (const k of Object.keys(was)) if (!Object.hasOwn(is, k)) out[k] = 0;
  return Object.keys(out).length ? out : null;
}

function textNews(was: string, is: string): News {
  let from = 0;
  while (from < was.length && from < is.length && was[from] === is[from]) from++;
  let end = 0;
  while (end < was.length - from && end < is.length - from && was[was.length - 1 - end] === is[is.length - 1 - end]) end++;
  return shortest([[is], { $: [from, was.length - end, is.slice(from, is.length - end)] }]);
}

function listNews(was: unknown[], is: unknown[]): News | null {
  const [a, b] = [was, is].map((l) => l.map((v) => (typeof v === "object" ? JSON.stringify(v) : v))) as [unknown[], unknown[]];
  // What is told of the last moments moves on: the oldest go, and new ones come. The way with the least to say wins.
  let [gone, least] = [0, Infinity];
  for (let g = Math.max(0, a.length - b.length); g < a.length && least > 0; g++) {
    let off = b.length - (a.length - g) + (g ? 1 : 0);
    for (let i = g; i < a.length && off < least; i++) if (a[i] !== b[i - g]) off++;
    if (off < least) [gone, least] = [g, off];
  }
  if (least === 0 || a.length + b.length === 0) return null;
  if (least === Infinity) return [is];
  const left = a.length - gone;
  const out: Exclude<News, unknown[]> = left < a.length || left < b.length ? { "~": [gone, ...is.slice(left)] } : {};
  for (let i = 0; i < left; i++) {
    const news = a[gone + i] !== b[i] && newsOf(was[gone + i], is[i]);
    if (news) out[i] = news;
  }
  return shortest([[is], out]);
}

/** The next state. The one before stays as it is, and shares with it what is the same. */
export function withNews(was: unknown, news: News): unknown {
  if (Array.isArray(news)) return news[0];
  if (typeof was === "string") {
    const [from, to, text] = news.$ as [number, number, string];
    return was.slice(0, from) + text + was.slice(to);
  }
  if (Array.isArray(was)) {
    const [gone, ...more] = (news["~"] ?? [0]) as [number, ...unknown[]];
    const out = [...was.slice(gone), ...more];
    for (const [i, n] of Object.entries(news)) if (i !== "~") out[Number(i)] = withNews(out[Number(i)], n as News);
    return out;
  }
  const out: Obj = { ...(was as Obj) };
  for (const [k, n] of Object.entries(news)) {
    if (n === 0) delete out[k];
    else out[k] = withNews(out[k], n as News);
  }
  return out;
}
