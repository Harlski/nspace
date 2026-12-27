/** Admin routes that ask an AI service. See ADR 0033 for what it gets. */
import type { Express, RequestHandler, Response } from "express";
import { resolveAdminPlayerTarget } from "../adminPlayerOps.js";
import { playerChoices, walletsWithoutAi } from "../playerChoices.js";
import { getPlayerProfilePublicJson } from "../playerProfileStore.js";
import { reviewLimits } from "../replay/reviewStore.js";
import { handler, nameRooms, passThrough, playerFor, read } from "../replay/routeTools.js";
import { walletDisplayName } from "../walletDisplayName.js";
import { AiError, aiState } from "./claude.js";
import { Handoff } from "./handoff.js";
import {
  askAboutAutomation,
  askAboutVisit,
  askAboutVisits,
  type AutomationNumbers,
  type Digest,
  type ManyDigests,
} from "./questions.js";

const MAX_QUESTION = 400;

/** Every name we know a player by. The one they use now comes first. */
function namesOf(wallet: string): string[] {
  if (wallet.startsWith("guest:")) return [playerFor(wallet).displayName];
  const p = getPlayerProfilePublicJson(wallet);
  return [p.effectiveDisplayName, ...(p.customUsername ? [p.customUsername] : []), ...p.recentAliases, walletDisplayName(wallet)];
}

/** `there`: everybody the data is about. Guests among them cannot choose, so they stay out too. */
function newHandoff(there: Iterable<string>): Handoff {
  const isHidden = (w: string): boolean => playerChoices(w).noAi;
  return new Handoff({ namesOf, isHidden, allHidden: walletsWithoutAi }, [...there].filter(isHidden));
}

function peopleIn(digests: readonly Digest[]): Set<string> {
  return new Set(digests.flatMap((d) => [d.visit.address, ...d.lines.flatMap((l) => l.by ?? [])]));
}

const STATUS: Record<AiError["code"], number> = {
  ai_off: 409,
  ai_no_key: 409,
  ai_daily_limit: 429,
  ai_busy: 503,
  ai_refused: 422,
  ai_failed: 502,
};

export function registerAiRoutes(
  app: Express,
  deps: { requireSystemAdminWallet: RequestHandler; roomNames: () => Record<string, string> }
): void {
  const { requireSystemAdminWallet: admin, roomNames } = deps;
  const nameOf = (address: string): string => playerFor(address).displayName;
  const roomName = (): ((id: string) => string) => {
    const all = roomNames();
    return (id) => nameRooms(all, [id])[id] ?? id;
  };

  /** Sends what `ask` finds out, or why there is no answer. */
  async function answer(res: Response, ask: () => Promise<object>): Promise<void> {
    try {
      const body = await ask();
      res.set("Cache-Control", "no-store");
      res.json(body);
    } catch (err) {
      if (!(err instanceof AiError)) throw err;
      res.status(STATUS[err.code]).json({ error: err.code });
    }
  }

  app.get("/api/admin/replay/ai", admin, (_req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ state: aiState() });
  });

  app.post("/api/admin/replay/ai/visit", admin, handler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const query = new URLSearchParams(typeof body.day === "string" ? { day: body.day } : {});
    const bytes = await read(res, `session/${encodeURIComponent(String(body.session ?? ""))}/digest`, query);
    if (!bytes) return;
    const digest = JSON.parse(bytes.toString("utf8")) as Digest;
    await answer(res, () => askAboutVisit(newHandoff(peopleIn([digest])), digest, roomName(), nameOf));
  }));

  app.post("/api/admin/replay/ai/automation", admin, handler(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const target = resolveAdminPlayerTarget(String(body.player ?? ""));
    if (!target.ok) {
      res.status(404).json({ error: "player_not_found" });
      return;
    }
    const query = new URLSearchParams({ from: String(body.from ?? ""), to: String(body.to ?? "") });
    const { minMined } = reviewLimits();
    if (minMined !== undefined) query.set("minMined", String(minMined));
    const bytes = await read(res, "automation", query);
    if (!bytes) return;
    const review = JSON.parse(bytes.toString("utf8")) as { compared: number; players: AutomationNumbers[] };
    const player = review.players.find((p) => p.address.replace(/\s+/g, "") === target.wallet.replace(/\s+/g, ""));
    if (!player) {
      res.status(404).json({ error: "not_enough_mined" });
      return;
    }
    await answer(res, () => askAboutAutomation(newHandoff([player.address]), player, review.compared, nameOf));
  }));

  app.post("/api/admin/replay/ai/ask", admin, handler(async (req, res) => {
    const question = String((req.body as { question?: unknown } | null)?.question ?? "").trim().slice(0, MAX_QUESTION);
    if (!question) {
      res.status(400).json({ error: "question_required" });
      return;
    }
    const query = passThrough(req);
    const player = String(req.query.player ?? "").trim();
    if (player) {
      const target = resolveAdminPlayerTarget(player);
      if (!target.ok) {
        res.status(404).json({ error: "player_not_found" });
        return;
      }
      query.set("address", target.wallet);
    }
    const bytes = await read(res, "digests", query);
    if (!bytes) return;
    const many = JSON.parse(bytes.toString("utf8")) as ManyDigests;
    if (many.visits.length === 0) {
      res.status(404).json({ error: "no_visits_match" });
      return;
    }
    const asked = { from: query.get("from") ?? "", to: query.get("to") ?? "", firstVisitsOnly: query.get("new") === "1" };
    await answer(res, async () => {
      const found = await askAboutVisits(newHandoff(peopleIn(many.visits)), question, many, asked, roomName(), nameOf);
      const visits = Object.fromEntries(Object.entries(found.visits).map(([id, v]) => [id, { ...v, player: playerFor(v.address) }]));
      return { ...found, visits };
    });
  }));
}
