/**
 * Playing without an account, as this browser knows it: who the guest is, and whether they may come in. Part of the
 * first download, so keep it small. See `docs/guests.md`.
 */
import { isTokenExpired, listCachedSessions } from "../auth/session.js";
import { apiUrl } from "../net/apiBase.js";
import { TERMS_PRIVACY_DOCS_VERSION } from "../termsPrivacyVersion.js";

const KEY = "nspace_guest_v1";
/** The front page waits no longer than this to learn whether guests can play. */
const STATUS_MS = 2500;

export const ARCADE_ROOM_ID = "arcade";
export const isArcadeRoom = (roomId: string): boolean => /^arcade(-\d+)?$/.test(roomId.trim().toLowerCase());
/** They have a session of their own, unlike a guest of a Play Space. */
export const isArcadeGuest = (address: string): boolean => /^guest:arcade-/i.test(address);

/** `terms`: the version they said yes to, and nothing before their first game. */
export type Guest = { token: string; address: string; name: string; terms?: string };
/** `you`: who a new guest would be, and `first` the games that Play starts for them, one after the other. */
export type GuestStatus = { open: boolean; full: boolean; you?: Guest; first?: string[] };

/** Without storage, a guest is new after every reload. */
let here: Guest | null = null;

export function savedGuest(): Guest | null {
  try {
    const g = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Guest> | null;
    if (g && typeof g.token === "string" && typeof g.address === "string" && isArcadeGuest(g.address) && typeof g.name === "string") return g as Guest;
  } catch {
    /* No storage, or something else in it. */
  }
  return here;
}

function keep(guest: Guest): Guest {
  here = guest;
  try {
    localStorage.setItem(KEY, JSON.stringify(guest));
  } catch {
    /* See `here`. */
  }
  return guest;
}

export function forgetGuest(): void {
  here = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* See `here`. */
  }
}

/** They have played before, and nothing they agreed to has changed: no card in between. */
export const knowsTerms = (guest: Guest | null): boolean => guest?.terms === TERMS_PRIVACY_DOCS_VERSION;

/** The address asks for the game without an account, also with an account on this device. */
export const wantsGuest = (): boolean => new URLSearchParams(location.search).get("play") === "guest";

/** An admin who tries it shows that they are one. Nobody else needs an account for any of this. */
function asAdmin(): Record<string, string> {
  if (!wantsGuest()) return {};
  const session = listCachedSessions().find((s) => !isTokenExpired(s.token));
  return session ? { authorization: `Bearer ${session.token}` } : {};
}

export async function askGuestStatus(): Promise<GuestStatus> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), STATUS_MS);
  try {
    const res = await fetch(apiUrl(`/api/guest/status${savedGuest() ? "" : "?new=1"}`), { headers: asAdmin(), cache: "no-store", signal: ctrl.signal });
    if (!res.ok) return { open: false, full: false };
    const s = (await res.json()) as GuestStatus;
    return { open: s.open === true, full: s.full === true, ...(s.you ? { you: s.you } : {}), ...(Array.isArray(s.first) && s.first.length ? { first: s.first } : {}) };
  } catch {
    // No answer, or a server from before this existed.
    return { open: false, full: false };
  } finally {
    clearTimeout(timer);
  }
}

/** Whether an account can go to the Arcade. An admin can before everybody else. */
export async function arcadeOpenTo(token?: string): Promise<boolean> {
  try {
    const res = await fetch(apiUrl("/api/guest/status"), { headers: token ? { authorization: `Bearer ${token}` } : {}, cache: "no-store" });
    return res.ok && ((await res.json()) as GuestStatus).open === true;
  } catch {
    return false;
  }
}

export type GuestRefusal = "closed" | "full" | "terms" | "offline";
export class GuestRefusedError extends Error {
  constructor(readonly why: GuestRefusal) {
    super(why);
  }
}

/** Says yes to the terms, and gets a session. `as`: who the card showed; whoever comes back stays who they are. */
export async function startGuest(as: Guest | null): Promise<Guest> {
  const res = await fetch(apiUrl("/api/guest/start"), {
    method: "POST",
    headers: { "content-type": "application/json", ...asAdmin() },
    body: JSON.stringify({ terms: TERMS_PRIVACY_DOCS_VERSION, ...(as ? { before: as.token } : {}) }),
  }).catch(() => null);
  if (!res) throw new GuestRefusedError("offline");
  if (!res.ok) throw new GuestRefusedError(res.status === 403 ? "closed" : res.status === 503 ? "full" : res.status === 428 ? "terms" : "offline");
  const { token, address, name } = (await res.json()) as Guest;
  return keep({ token, address, name, terms: TERMS_PRIVACY_DOCS_VERSION });
}

/** Whether their session is still good for a new connection. */
export const guestSessionRuns = (guest: Guest): boolean => !isTokenExpired(guest.token);
