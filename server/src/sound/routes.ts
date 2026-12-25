/** Feedback on the sounds: players write and see only their own; everything else is for admins. */
import type { Express, Request, RequestHandler, Response } from "express";
import { cleanForumText } from "../forum/forumSpam.js";
import { currentFeedback, soundBrief, tally } from "./brief.js";
import {
  GENERAL_SOUND_ID,
  SOUND_CATALOG,
  SOUND_COMMENT_MAX,
  SOUND_RATINGS,
  SOUND_REASONS,
  soundInfo,
  type SoundRating,
  type SoundReason,
} from "./catalog.js";
import type { SoundFeedbackStore, SoundOpinion, SoundReview } from "./feedbackStore.js";

/** Enough to go through every sound twice. */
const SAVES_PER_WINDOW = 40;
const WINDOW_MS = 10 * 60_000;
const ADMIN_LIST_MAX = 500;

export function parseSoundOpinion(sound: string, raw: unknown): { ok: true; opinion: SoundOpinion } | { ok: false; error: string } {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const general = sound === GENERAL_SOUND_ID;
  const rating = typeof o.rating === "string" && Object.hasOwn(SOUND_RATINGS, o.rating) ? (o.rating as SoundRating) : null;
  if (!general && !rating) return { ok: false, error: "missing_rating" };
  const comment = cleanForumText(typeof o.comment === "string" ? o.comment : "", { multiline: true });
  if (comment.length > SOUND_COMMENT_MAX) return { ok: false, error: "comment_too_long" };
  if (general && !comment) return { ok: false, error: "missing_comment" };
  const named: unknown[] = Array.isArray(o.reasons) ? o.reasons : [];
  const volume = typeof o.volume === "number" && o.volume >= 0 && o.volume <= 100 ? Math.round(o.volume) : null;
  return {
    ok: true,
    opinion: {
      rating: general ? null : rating,
      reasons: general ? [] : (Object.keys(SOUND_REASONS) as SoundReason[]).filter((r) => named.includes(r)),
      comment,
      volume: general ? null : volume,
    },
  };
}

export type SoundFeedbackDeps = {
  store: SoundFeedbackStore;
  /** Compact wallet key, or null when signed out. */
  walletFromReq: (req: Request) => string | null;
  requireAdmin: RequestHandler;
  identity: (wallet: string) => { username: string | null; displayName: string };
};

export function registerSoundFeedbackRoutes(app: Express, deps: SoundFeedbackDeps): void {
  const { store } = deps;
  const recent = new Map<string, number[]>();

  function tooMany(wallet: string, now: number): boolean {
    if (recent.size > 2000) {
      for (const [w, at] of recent) if (now - at.at(-1)! > WINDOW_MS) recent.delete(w);
    }
    const times = (recent.get(wallet) ?? []).filter((t) => now - t < WINDOW_MS);
    if (times.length >= SAVES_PER_WINDOW) return true;
    recent.set(wallet, [...times, now]);
    return false;
  }

  /** Guests have no lasting identity to credit. */
  function player(req: Request, res: Response): string | null {
    const wallet = deps.walletFromReq(req);
    if (!wallet) res.status(401).json({ error: "unauthorized" });
    else if (wallet.startsWith("GUEST:")) res.status(403).json({ error: "wallet_required" });
    else return wallet;
    return null;
  }

  app.get("/api/sound-feedback/mine", (req, res) => {
    const wallet = player(req, res);
    if (!wallet) return;
    res.json({
      answers: store.mine(wallet).map((f) => ({ sound: f.sound, rating: f.rating, reasons: f.reasons, comment: f.comment })),
    });
  });

  app.put("/api/sound-feedback/:sound", (req, res) => {
    const wallet = player(req, res);
    if (!wallet) return;
    const sound = String(req.params.sound ?? "");
    if (!soundInfo(sound)) return void res.status(404).json({ error: "unknown_sound" });
    const parsed = parseSoundOpinion(sound, req.body);
    if (!parsed.ok) return void res.status(400).json({ error: parsed.error });
    if (tooMany(wallet, Date.now())) return void res.status(429).json({ error: "rate_limited" });
    store.save(wallet, sound, parsed.opinion);
    res.json({ ok: true });
  });

  const numbers = (): Map<string, number> => new Map(store.contributors().map((c) => [c.wallet, c.number]));

  app.get("/api/admin/sound", deps.requireAdmin, (_req, res) => {
    const feedback = store.list();
    const contributors = store.contributors();
    res.json({
      sounds: SOUND_CATALOG.map((info) => ({
        id: info.id,
        kind: info.kind,
        name: info.name,
        when: info.when,
        ...tally(currentFeedback(info, feedback)),
      })),
      reasonLabels: SOUND_REASONS,
      contributors: contributors.map((c) => {
        const id = deps.identity(c.wallet);
        return { ...c, username: id.username, displayName: id.displayName };
      }),
      brief: soundBrief({ feedback, numbers: new Map(contributors.map((c) => [c.wallet, c.number])) }),
    });
  });

  app.get("/api/admin/sound/:sound", deps.requireAdmin, (req, res) => {
    const info = soundInfo(String(req.params.sound ?? ""));
    if (!info) return void res.status(404).json({ error: "not_found" });
    const feedback = store.list(info.id);
    const byWallet = numbers();
    res.json({
      sound: { id: info.id, kind: info.kind, name: info.name, when: info.when, ...tally(currentFeedback(info, feedback)) },
      reasonLabels: SOUND_REASONS,
      total: feedback.length,
      entries: feedback.slice(0, ADMIN_LIST_MAX).map((f) => {
        const id = deps.identity(f.wallet);
        return {
          ...f,
          current: f.version === info.version,
          number: byWallet.get(f.wallet),
          username: id.username,
          displayName: id.displayName,
        };
      }),
      brief: soundBrief({ feedback, numbers: byWallet, sound: info.id }),
    });
  });

  app.post("/api/admin/sound/feedback/:id/review", deps.requireAdmin, (req, res) => {
    const review = (req.body as { review?: unknown } | null)?.review;
    if (review !== "new" && review !== "used" && review !== "skipped") {
      return void res.status(400).json({ error: "invalid_review" });
    }
    if (!store.setReview(Number(req.params.id), review satisfies SoundReview)) {
      return void res.status(404).json({ error: "not_found" });
    }
    res.json({ ok: true });
  });
}
