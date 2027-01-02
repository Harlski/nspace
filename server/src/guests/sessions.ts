/**
 * Playing without an account: the front page asks how it is here, and Play starts a session. Whoever comes back with
 * the session they had is the same guest again, also when it has run out.
 */
import { randomBytes } from "node:crypto";
import type { Express, Request } from "express";
import { guestSub, readOldSession, signGuestSession, verifySession } from "../auth.js";
import { isAdmin } from "../config.js";
import { getConnectedModeSetting } from "../adminRuntimeSettingsStore.js";
import { TERMS_PRIVACY_DOCS_VERSION } from "../termsPrivacyVersion.js";
import { arcadeGuestId, isArcadeGuest, isArcadeGuestId, isPreviewGuest } from "./ids.js";
import { guestNameFor } from "./names.js";

const numberOf = (raw: string | undefined, otherwise: number): number => {
  const n = Number(raw?.trim() || NaN);
  return Number.isInteger(n) && n >= 0 ? n : otherwise;
};
/** So many guests play at once. */
export const GUESTS_MAX = numberOf(process.env.GUESTS_MAX, 200);
/** So many of them from one address on the internet: a school or a phone network has one for everybody. */
export const GUESTS_PER_IP = numberOf(process.env.GUESTS_PER_IP, 12);
const SESSION_SEC = 12 * 60 * 60;

export type GuestCounts = { all: number; fromIp(ip: string): number };
export type GuestHttpDeps = {
  jwtSecret: string;
  counts(): GuestCounts;
  /** There is a game to play. */
  hasGames(): boolean;
  /** Those that somebody new plays right from the front page, in their order. */
  firstGames(): string[];
};

/** As forgiving as every other place that reads it (`bearerToken` in `index.ts`), or a guest could get past this one. */
const bearer = (req: Request): string => /^\s*Bearer\s+(\S.*)$/i.exec(req.headers.authorization ?? "")?.[1]?.trim() ?? "";

/** To everything except playing, a guest is somebody who has not signed in. Before all other routes. */
export function forgetGuestLogin(req: Request): void {
  const token = bearer(req);
  if (!token || req.path.startsWith("/api/guest/")) return;
  try {
    const { sub } = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown };
    if (typeof sub === "string" && isArcadeGuest(sub)) delete req.headers.authorization;
  } catch {
    /* Whoever reads it says that it is not valid. */
  }
}

export function registerGuestRoutes(app: Express, d: GuestHttpDeps): void {
  /** An admin who tries it while it is open to admins only. */
  const previews = (req: Request): boolean => {
    if (getConnectedModeSetting("guestMode") !== "admin") return false;
    try {
      const s = verifySession(bearer(req), d.jwtSecret);
      return !s.guest && isAdmin(s.sub);
    } catch {
      return false;
    }
  };

  const newGuest = (preview: boolean): string => arcadeGuestId(randomBytes(12).toString("hex"), preview);

  /**
   * `open`: whoever comes now can play. The front page shows the login first when not. `you`: who they would be, for
   * a page that has no guest of its own yet. Nothing is kept about them: the ticket is a session that has run out,
   * and only counts once they press Play. `first`: the games that Play starts for them.
   */
  app.get("/api/guest/status", (req, res) => {
    const preview = previews(req);
    const open = (getConnectedModeSetting("guestMode") === "on" || preview) && d.hasGames();
    const id = open && req.query.new === "1" ? newGuest(preview) : "";
    const name = id && guestNameFor(id);
    res.setHeader("Cache-Control", "no-store");
    res.json({
      open,
      full: d.counts().all >= GUESTS_MAX,
      terms: TERMS_PRIVACY_DOCS_VERSION,
      ...(id ? { first: d.firstGames(), you: { token: signGuestSession(id, name, d.jwtSecret, { ttlSec: -1 }), address: guestSub(id), name } } : {}),
    });
  });

  // No limit for one address on the internet here: behind the website everybody has the same one. The game connection has it.
  app.post("/api/guest/start", (req, res) => {
    const body = (req.body ?? {}) as { terms?: unknown; before?: unknown };
    const old = typeof body.before === "string" ? readOldSession(body.before, d.jwtSecret) : null;
    const known = old && isArcadeGuestId(old.guestId) ? old.guestId : null;
    const mode = getConnectedModeSetting("guestMode");
    const preview = mode === "admin" && (previews(req) || (known !== null && isPreviewGuest(guestSub(known))));
    if (!(mode === "on" || preview) || !d.hasGames()) return void res.status(403).json({ error: "closed" });
    // Everything a guest does is seen and kept, so nobody starts without having been told.
    if (body.terms !== TERMS_PRIVACY_DOCS_VERSION) return void res.status(428).json({ error: "terms", terms: TERMS_PRIVACY_DOCS_VERSION });
    if (d.counts().all >= GUESTS_MAX) return void res.status(503).json({ error: "full" });
    const guestId = known && isPreviewGuest(guestSub(known)) === preview ? known : newGuest(preview);
    const name = guestNameFor(guestId);
    res.setHeader("Cache-Control", "no-store");
    res.json({ token: signGuestSession(guestId, name, d.jwtSecret, { ttlSec: SESSION_SEC, terms: TERMS_PRIVACY_DOCS_VERSION }), address: guestSub(guestId), name });
  });
}
