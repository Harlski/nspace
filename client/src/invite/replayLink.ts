/**
 * A link to a game of the Experience Hall as it went: `?replay=<code>`. It is shown before anybody has signed in, and
 * the front page comes after it (`boot.ts`). Part of the first download, so keep it small.
 */
import { listCachedSessions, isTokenExpired } from "../auth/session.js";
import type { HallReplay } from "../connected/hallTypes.js";
import { apiUrl } from "../net/apiBase.js";

const PARAM = "replay";
const CODE = /^[a-z-]{3,24}-[a-z0-9]{8,24}$/i;

export const replayLink = (code: string): string => `${location.origin}/?${PARAM}=${encodeURIComponent(code)}`;

/** It stays in the address while they look at it, so that loading the page again shows it again. */
export function replayAsked(): string | null {
  const code = new URLSearchParams(location.search).get(PARAM)?.trim() ?? "";
  return CODE.test(code) ? code : null;
}
export function replayDone(): void {
  const url = new URL(location.href);
  url.searchParams.delete(PARAM);
  history.replaceState(history.state, "", url);
}

/** Null: it is not there any more, or cannot be had right now. */
export async function fetchReplay(code: string): Promise<HallReplay | null> {
  // For the ones who can play a game before everybody else.
  const session = listCachedSessions().find((s) => !isTokenExpired(s.token));
  try {
    const res = await fetch(apiUrl(`/api/hall/replays/${encodeURIComponent(code)}`), { headers: session ? { authorization: `Bearer ${session.token}` } : {} });
    return res.ok ? ((await res.json()) as HallReplay) : null;
  } catch {
    return null;
  }
}
