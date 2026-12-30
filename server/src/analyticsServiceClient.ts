import { adminPlayerIdentity } from "./adminPlayerOps.js";
import { aggregateChosenFlags } from "./analyticsChosenFlags.js";
import { playerWalletLabel } from "./playerWalletLabel.js";
import { getPlayerCountry } from "./worldcup/scoreStore.js";

export type AnalyticsTimeWindow = {
  fromTs?: number;
  toTs?: number;
};

export type DailyStatsAggregate = {
  dayUtc: string;
  dayStartMs: number;
  dayEndMs: number;
  lookbackDays: number;
  uniqueSignedIn: number;
  newSignedIn: number;
  nimiqPaySignedIn: number;
  nonNimiqPaySignedIn: number;
  sessionStarts: number;
  payoutsSent: number;
  payoutRecipients: number;
  payoutLunaTotal: string;
  payoutNimTotal: string | null;
  activePlayMsTotal: number;
  endedSessionsCounted: number;
};

export function normalizeAnalyticsServiceBaseUrl(
  raw: string | undefined | null
): string | null {
  const t = String(raw ?? "").trim();
  if (!t) return null;
  return t.replace(/\/+$/, "");
}

export function getAnalyticsServiceBaseUrl(): string | null {
  return normalizeAnalyticsServiceBaseUrl(process.env.ANALYTICS_SERVICE_URL);
}

function apiSecret(): string | null {
  const s = process.env.ANALYTICS_SERVICE_API_SECRET?.trim();
  return s || null;
}

export function isAnalyticsServiceClientConfigured(): boolean {
  return getAnalyticsServiceBaseUrl() != null && apiSecret() != null;
}

function overviewTimeoutMs(): number {
  const raw = Number(process.env.ANALYTICS_SERVICE_FETCH_TIMEOUT_MS);
  if (Number.isFinite(raw) && raw >= 1000) return Math.floor(raw);
  return 180_000;
}

async function analyticsFetchBytes(
  path: string,
  init: RequestInit,
  opts?: { timeoutMs?: number }
): Promise<{ ok: boolean; status: number; body: Buffer }> {
  const base = getAnalyticsServiceBaseUrl();
  const secret = apiSecret();
  if (!base || !secret) {
    return {
      ok: false,
      status: 0,
      body: Buffer.from("analytics_service_not_configured"),
    };
  }
  const url = `${normalizeAnalyticsServiceBaseUrl(base)}${path}`;
  const timeoutMs = opts?.timeoutMs ?? overviewTimeoutMs();
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        authorization: `Bearer ${secret}`,
        ...(init.headers as Record<string, string> | undefined),
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    return { ok: res.ok, status: res.status, body: Buffer.from(await res.arrayBuffer()) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, status: 0, body: Buffer.from(msg) };
  }
}

async function analyticsFetch(
  path: string,
  init: RequestInit,
  opts?: { timeoutMs?: number }
): Promise<{ ok: boolean; status: number; json: unknown | null; text: string }> {
  const { ok, status, body } = await analyticsFetchBytes(path, init, opts);
  const text = body.toString("utf8");
  let json: unknown | null = null;
  if (status !== 0) {
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      json = null;
    }
  }
  return { ok, status, json, text };
}

/** Session replay data (`/v1/replay/*`), as the bytes the Analytics Service sent. */
export async function fetchReplayBytes(
  path: string,
  query: URLSearchParams
): Promise<AnalyticsServiceReadResult<Buffer>> {
  const r = await analyticsFetchBytes(`/v1/replay/${path}?${query}`, { method: "GET" }, { timeoutMs: 120_000 });
  if (r.ok) return { ok: true, value: r.body };
  return { ok: false, error: r.body.toString("utf8") || `HTTP ${r.status}`, status: r.status || undefined };
}

function enrichOverviewSnapshot(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      for (const item of v) walk(item);
      return;
    }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    const id = String(o.walletId ?? o.address ?? o.recipient ?? o.wallet ?? "");
    if (id && "displayName" in o) {
      const identity = adminPlayerIdentity(id);
      o.displayName = identity.displayName || playerWalletLabel(id);
      o.username = identity.username;
      o.profilePath = identity.profilePath;
    }
    for (const child of Object.values(o)) walk(child);
  };
  walk(raw);
  const snap = raw as {
    visitors?: { walletId?: string }[];
    visitorWalletIds?: unknown;
    chosenFlags?: unknown;
  };
  const flagWallets = Array.isArray(snap.visitorWalletIds)
    ? snap.visitorWalletIds.map((id) => String(id ?? "")).filter(Boolean)
    : Array.isArray(snap.visitors)
      ? snap.visitors.map((row) => String(row.walletId ?? "")).filter(Boolean)
      : [];
  if (flagWallets.length) {
    snap.chosenFlags = aggregateChosenFlags(flagWallets, getPlayerCountry);
  }
  return raw;
}

export type AnalyticsServiceReadResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string; status?: number };

export async function fetchEventLogAnalyticsSnapshot(
  maxDays: number,
  sessionLimit: number,
  payoutLimit: number,
  timeWindow?: AnalyticsTimeWindow
): Promise<AnalyticsServiceReadResult<unknown>> {
  const qs = new URLSearchParams({
    days: String(maxDays),
    sessions: String(sessionLimit),
    payouts: String(payoutLimit),
  });
  if (timeWindow?.fromTs != null) qs.set("fromTs", String(timeWindow.fromTs));
  if (timeWindow?.toTs != null) qs.set("toTs", String(timeWindow.toTs));
  const r = await analyticsFetch(`/v1/overview?${qs}`, { method: "GET" });
  if (!r.ok) {
    return {
      ok: false,
      error: r.text || `HTTP ${r.status}`,
      status: r.status || undefined,
    };
  }
  return { ok: true, value: enrichOverviewSnapshot(r.json) };
}

/** Analytics 2.0 range stats for UTC days `from`..`to`; player rows get display names. */
export async function fetchAnalyticsStatsV2(
  from: string,
  to: string
): Promise<AnalyticsServiceReadResult<unknown>> {
  const qs = new URLSearchParams({ from, to });
  const r = await analyticsFetch(`/v1/stats?${qs}`, { method: "GET" }, { timeoutMs: 120_000 });
  if (!r.ok) {
    return { ok: false, error: r.text || `HTTP ${r.status}`, status: r.status || undefined };
  }
  return { ok: true, value: enrichOverviewSnapshot(r.json) };
}

export type ActivityDigestPlayer = {
  address: string;
  activeMs: number;
  sessionStarts: number;
  nimEarnedLuna: string;
  chatCount: number;
  blocksPlaced: number;
  blocksClaimed: number;
  nimiqPay: boolean;
  isNew: boolean;
  isGuest: boolean;
  lastRoomId: string;
  joinedLastHour: boolean;
};

export type ActivityDigestRoom = {
  roomId: string;
  activeMs: number;
  uniquePlayers: number;
};

export type ActivityDigest = {
  windowStartMs: number;
  windowEndMs: number;
  lookbackDays: number;
  uniquePlayers: number;
  newPlayers: number;
  guestPlayers: number;
  /** Missing from a sidecar of an older version. */
  arcadeGuests?: number;
  nimiqPayPlayers: number;
  activePlayMsTotal: number;
  nimEarnedLuna: string;
  sessionStarts: number;
  sessionStartsLastHour: number;
  chatLines: number;
  blocksPlaced: number;
  blocksClaimed: number;
  topRooms: ActivityDigestRoom[];
  players: ActivityDigestPlayer[];
  playerCount: number;
  joinedLastHourAddresses: string[];
};

export async function fetchActivityDigest(
  windowStartMs: number,
  windowEndMs: number,
  lookbackDays: number
): Promise<AnalyticsServiceReadResult<ActivityDigest>> {
  const qs = new URLSearchParams({
    fromMs: String(windowStartMs),
    toMs: String(windowEndMs),
    lookbackDays: String(lookbackDays),
  });
  const r = await analyticsFetch(`/v1/activity-digest?${qs}`, { method: "GET" });
  if (!r.ok) {
    return {
      ok: false,
      error: r.text || `HTTP ${r.status}`,
      status: r.status || undefined,
    };
  }
  if (!r.json || typeof r.json !== "object") {
    return { ok: false, error: "invalid_response", status: r.status };
  }
  return { ok: true, value: r.json as ActivityDigest };
}

export type PlayerActivitySpan = {
  startMs: number;
  endMs: number;
};

export type PlayerActivityEarn = {
  atMs: number;
  amountLuna: string;
};

export type PlayerActivitySession = {
  sessionId: string;
  roomId: string;
  startedAt: number;
  endedAt: number | null;
  connectedMs: number;
  activeMs: number;
  nimEarnedLuna: string;
  open: boolean;
  closedWithoutSignOut: boolean;
};

export type PlayerActivity = {
  address: string;
  windowStartMs: number;
  windowEndMs: number;
  lookbackDays: number;
  idleCapMs: number;
  treatLatestOpenAsConnected: boolean;
  connectedMs: number;
  activeMs: number;
  sessionCount: number;
  nimEarnedLuna: string;
  longestConnectedMs: number;
  connected: PlayerActivitySpan[];
  active: PlayerActivitySpan[];
  earns: PlayerActivityEarn[];
  earnsTruncated: boolean;
  sessions: PlayerActivitySession[];
  sessionsTruncated: boolean;
};

export async function fetchPlayerActivity(input: {
  address: string;
  windowStartMs: number;
  windowEndMs: number;
  online: boolean;
}): Promise<AnalyticsServiceReadResult<PlayerActivity>> {
  const qs = new URLSearchParams({
    address: input.address,
    fromMs: String(input.windowStartMs),
    toMs: String(input.windowEndMs),
    online: input.online ? "1" : "0",
  });
  const r = await analyticsFetch(`/v1/player-activity?${qs}`, { method: "GET" });
  if (!r.ok) {
    return {
      ok: false,
      error: r.text || `HTTP ${r.status}`,
      status: r.status || undefined,
    };
  }
  if (!r.json || typeof r.json !== "object") {
    return { ok: false, error: "invalid_response", status: r.status };
  }
  return { ok: true, value: r.json as PlayerActivity };
}

/** All-time lifespan for one wallet (Analytics 2.0 day summaries). */
export type PlayerLifespan = {
  walletId: string;
  firstSeen: string | null;
  lastSeen: string | null;
  daysActive: number;
  sessions: number;
  activeMs: number;
  blocksMined: number;
  buildActions: number;
  chats: number;
  payoutNim: string;
  shortStay: number;
  settled: boolean;
  isShortStay: boolean;
  dataStart: string | null;
  settleDays: number;
};

export async function fetchPlayerLifespan(
  address: string
): Promise<AnalyticsServiceReadResult<PlayerLifespan>> {
  const qs = new URLSearchParams({ address });
  const r = await analyticsFetch(`/v1/player-lifespan?${qs}`, { method: "GET" }, { timeoutMs: 30_000 });
  if (!r.ok) {
    return { ok: false, error: r.text || `HTTP ${r.status}`, status: r.status || undefined };
  }
  if (!r.json || typeof r.json !== "object") {
    return { ok: false, error: "invalid_response", status: r.status };
  }
  return { ok: true, value: r.json as PlayerLifespan };
}

export async function fetchDailyStatsAggregate(
  dayStartMs: number,
  dayEndMs: number,
  lookbackDays: number
): Promise<AnalyticsServiceReadResult<DailyStatsAggregate>> {
  const qs = new URLSearchParams({
    dayStartMs: String(dayStartMs),
    dayEndMs: String(dayEndMs),
    lookbackDays: String(lookbackDays),
  });
  const r = await analyticsFetch(`/v1/daily-stats-aggregate?${qs}`, {
    method: "GET",
  });
  if (!r.ok) {
    return {
      ok: false,
      error: r.text || `HTTP ${r.status}`,
      status: r.status || undefined,
    };
  }
  if (!r.json || typeof r.json !== "object") {
    return { ok: false, error: "invalid_response", status: r.status };
  }
  return { ok: true, value: r.json as DailyStatsAggregate };
}
