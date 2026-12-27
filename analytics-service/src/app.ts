import cors from "cors";
import express from "express";
import type { Server } from "node:http";
import { bearerApiAuth } from "./auth.js";
import { loadConfig, type AnalyticsServiceConfig } from "./config.js";
import { getActivityDigest } from "./activityDigest.js";
import { getPlayerActivity } from "./playerActivity.js";
import { runInfo } from "./runInfo.js";
import { warmReplayIndex } from "./replay/replayIndex.js";
import { replayRouter } from "./replay/routes.js";
import { getPlayerLifespan, getStatsV2, isUtcDayString, warmStatsV2 } from "./statsV2.js";
import {
  getDailyStatsAggregate,
  getEventLogAnalyticsSnapshot,
  warmLookbackIndex,
  type AnalyticsTimeWindow,
} from "./eventLogAnalytics.js";

export type CreateAnalyticsAppOptions = {
  cfg?: AnalyticsServiceConfig;
};

function parseTimeWindow(q: {
  fromTs?: unknown;
  toTs?: unknown;
}): AnalyticsTimeWindow | undefined {
  const fromRaw = Number(q.fromTs);
  const toRaw = Number(q.toTs);
  const fromTs = Number.isFinite(fromRaw) ? fromRaw : undefined;
  const toTs = Number.isFinite(toRaw) ? toRaw : undefined;
  if (fromTs == null && toTs == null) return undefined;
  return { fromTs, toTs };
}

export function createAnalyticsApp(opts: CreateAnalyticsAppOptions = {}) {
  const cfg = opts.cfg ?? loadConfig();
  process.env.EVENT_LOG_DIR = cfg.eventLogDir;

  const app = express();
  app.use(cors({ origin: false }));
  app.use(express.json({ limit: "16kb" }));

  app.get("/health", (_req, res) => {
    res.json({ ok: true, service: "nspace-analytics", ...runInfo() });
  });

  const auth = bearerApiAuth(cfg);

  app.use("/v1/replay", auth, replayRouter());

  app.get("/v1/overview", auth, async (req, res) => {
    const maxDays = Math.min(30, Math.max(1, Number(req.query.days) || 7));
    const sessionLimit = Math.min(1000, Math.max(1, Number(req.query.sessions) || 300));
    const payoutLimit = Math.min(1000, Math.max(1, Number(req.query.payouts) || 300));
    const timeWindow = parseTimeWindow(req.query);
    try {
      const analytics = await getEventLogAnalyticsSnapshot(
        maxDays,
        sessionLimit,
        payoutLimit,
        timeWindow
      );
      res.json(analytics);
    } catch (err) {
      console.error("[analytics-service] overview", err);
      res.status(500).json({ error: "internal" });
    }
  });

  app.get("/v1/stats", auth, async (req, res) => {
    const from = req.query.from;
    const to = req.query.to;
    if (!isUtcDayString(from) || !isUtcDayString(to) || from > to) {
      res.status(400).json({ error: "from and to must be YYYY-MM-DD, from <= to" });
      return;
    }
    if (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 400 * 86_400_000) {
      res.status(400).json({ error: "range must be within 400 days" });
      return;
    }
    try {
      res.json(await getStatsV2(from, to));
    } catch (err) {
      console.error("[analytics-service] stats", err);
      res.status(500).json({ error: "internal" });
    }
  });

  app.get("/v1/player-lifespan", auth, async (req, res) => {
    const address = String(req.query.address ?? "").trim();
    if (!address || address.length > 120) {
      res.status(400).json({ error: "address required" });
      return;
    }
    try {
      res.json(await getPlayerLifespan(address));
    } catch (err) {
      console.error("[analytics-service] player-lifespan", err);
      res.status(500).json({ error: "internal" });
    }
  });

  app.get("/v1/activity-digest", auth, async (req, res) => {
    const windowStartMs = Number(req.query.fromMs);
    const windowEndMs = Number(req.query.toMs);
    const lookbackDays = Number(req.query.lookbackDays);
    if (!Number.isFinite(windowStartMs) || !Number.isFinite(windowEndMs)) {
      res.status(400).json({ error: "fromMs and toMs required" });
      return;
    }
    if (!(windowEndMs > windowStartMs) || windowEndMs - windowStartMs > 48 * 60 * 60 * 1000) {
      res.status(400).json({ error: "window must be within 48h" });
      return;
    }
    const lookback =
      Number.isFinite(lookbackDays) && lookbackDays >= 1
        ? Math.min(800, Math.floor(lookbackDays))
        : 400;
    try {
      const digest = await getActivityDigest(windowStartMs, windowEndMs, lookback);
      res.json(digest);
    } catch (err) {
      console.error("[analytics-service] activity-digest", err);
      res.status(500).json({ error: "internal" });
    }
  });

  app.get("/v1/player-activity", auth, async (req, res) => {
    const address = String(req.query.address ?? "").trim();
    const windowStartMs = Number(req.query.fromMs);
    const windowEndMs = Number(req.query.toMs);
    const treatLatestOpenAsConnected = req.query.online === "1";
    if (!address || address.length > 120) {
      res.status(400).json({ error: "address required" });
      return;
    }
    if (!Number.isFinite(windowStartMs) || !Number.isFinite(windowEndMs)) {
      res.status(400).json({ error: "fromMs and toMs required" });
      return;
    }
    const span = windowEndMs - windowStartMs;
    if (!(span > 0) || span > 8 * 24 * 60 * 60 * 1000) {
      res.status(400).json({ error: "window must be within 8 days" });
      return;
    }
    try {
      const activity = await getPlayerActivity(
        address,
        windowStartMs,
        windowEndMs,
        treatLatestOpenAsConnected
      );
      res.json(activity);
    } catch (err) {
      console.error("[analytics-service] player-activity", err);
      res.status(500).json({ error: "internal" });
    }
  });

  app.get("/v1/daily-stats-aggregate", auth, async (req, res) => {
    const dayStartMs = Number(req.query.dayStartMs);
    const dayEndMs = Number(req.query.dayEndMs);
    const lookbackDays = Number(req.query.lookbackDays);
    if (!Number.isFinite(dayStartMs) || !Number.isFinite(dayEndMs)) {
      res.status(400).json({ error: "dayStartMs and dayEndMs required" });
      return;
    }
    const lookback =
      Number.isFinite(lookbackDays) && lookbackDays >= 1 ? Math.floor(lookbackDays) : 400;
    try {
      const aggregate = await getDailyStatsAggregate(dayStartMs, dayEndMs, lookback);
      res.json(aggregate);
    } catch (err) {
      console.error("[analytics-service] daily-stats-aggregate", err);
      res.status(500).json({ error: "internal" });
    }
  });

  return { app, cfg };
}

export function startAnalyticsService(
  opts: CreateAnalyticsAppOptions = {}
): { server: Server; cfg: AnalyticsServiceConfig } {
  const { app, cfg } = createAnalyticsApp(opts);
  const server = app.listen(cfg.port, cfg.host, () => {
    console.log(
      `[analytics-service] listening on ${cfg.host}:${cfg.port} eventLogDir=${cfg.eventLogDir}`
    );
    warmLookbackIndex()
      .then(({ files, ms }) =>
        console.log(`[analytics-service] lookback index warm: ${files} day-files in ${ms}ms`)
      )
      .catch((err) => console.error("[analytics-service] lookback index warm failed", err))
      .then(() => warmStatsV2())
      .then((r) => {
        if (r) console.log(`[analytics-service] stats 2.0 warm: ${r.files} day-files in ${r.ms}ms`);
      })
      .catch((err) => console.error("[analytics-service] stats 2.0 warm failed", err))
      .then(() => warmReplayIndex())
      .then((r) => {
        if (r) console.log(`[analytics-service] replay index warm: ${r.files} day-files in ${r.ms}ms`);
      })
      .catch((err) => console.error("[analytics-service] replay index warm failed", err));
  });
  return { server, cfg };
}
