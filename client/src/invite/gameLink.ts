/**
 * A link into a game of the Experience Hall: `?join=<code>`. Whoever opens it signs in or plays as a guest as always,
 * and is brought to the game as soon as they are in (`connected/index.ts`). Part of the first download, so keep it small.
 */
const PARAM = "join";
const KEY = "nspace_join_v1";
/** Signing in can take a while, and may load the page again. After that nobody expects it any more. */
const KEEP_MS = 30 * 60_000;
const CODE = /^[a-z-]{3,24}-[a-z0-9]{8,24}$/i;

let asked: { code: string; at: number } | null | undefined;

const read = (): { code: string; at: number } | null => {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { code: string; at: number } | null;
    return kept && typeof kept.code === "string" && typeof kept.at === "number" ? kept : null;
  } catch {
    return null;
  }
};
const write = (is: { code: string; at: number } | null): void => {
  asked = is;
  try {
    if (is) sessionStorage.setItem(KEY, JSON.stringify(is));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* Then it only lasts as long as this page. */
  }
};

/** Takes it out of the address, so that a reload or a copied address does not lead there again. */
export function takeGameLink(): void {
  const url = new URL(location.href);
  const code = url.searchParams.get(PARAM)?.trim();
  if (code === undefined) return;
  url.searchParams.delete(PARAM);
  history.replaceState(history.state, "", url);
  if (CODE.test(code)) write({ code, at: Date.now() });
}

/** Where they were asked to come, and have not been brought to yet. */
export function gameLinkAsked(): string | null {
  if (asked === undefined) asked = read();
  if (asked && Date.now() - asked.at > KEEP_MS) write(null);
  return asked?.code ?? null;
}
export const gameLinkDone = (): void => write(null);

export const gameLink = (code: string): string => `${location.origin}/?${PARAM}=${encodeURIComponent(code)}`;
