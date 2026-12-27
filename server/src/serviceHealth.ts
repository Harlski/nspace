/**
 * Uptime of the game server and the services beside it, for `/admin/system`.
 *
 * Once a minute every service is asked for its `/health`. The answers are counted per hour and kept
 * for a week in `data/service-health.json`, so a restart does not wipe the history. Minutes in which
 * the game server itself was not there to count are its own downtime; the other services are simply
 * not counted for that time.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getAnalyticsServiceBaseUrl } from "./analyticsServiceClient.js";
import { getPaymentIntentServiceBaseUrl } from "./paymentIntentProbe.js";
import { getPayoutServiceBaseUrl } from "./payoutServiceClient.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const KEEP_HOURS = 7 * 24;
const PROBE_TIMEOUT_MS = 3000;
/** Asked again when an admin looks and the last answer is older than this. */
const FRESH_MS = 5000;

export type ServiceId = "game" | "payments" | "payouts" | "analytics" | "chart";

export type ServiceProbe = {
  ok: boolean;
  latencyMs: number;
  version?: string;
  uptimeSec?: number;
  error?: string;
};

export type ServiceRow = {
  id: ServiceId;
  name: string;
  /** `off`: no address set, so it is not watched. */
  state: "up" | "down" | "off";
  /** Set when it runs another release than the game server. */
  otherVersion: boolean;
  version: string;
  uptimeSec: number | null;
  latencyMs: number | null;
  error: string;
  /** Since when it has been down, or when it was last down for how long. */
  downSince: number | null;
  lastDown: { from: number; to: number } | null;
  /** Share of good checks, 0 to 100; null before the first one. */
  day: number | null;
  week: number | null;
  /** The last 24 hours, oldest first: minutes counted up and down. */
  hours: Array<{ t: number; up: number; down: number }>;
};

type Counted = {
  hours: Record<string, [up: number, down: number]>;
  downSince: number | null;
  lastDown: { from: number; to: number } | null;
};
type Saved = { lastAt: number; services: Partial<Record<ServiceId, Counted>> };

/** The release this server was built from. */
export const GAME_VERSION = ((): string => {
  try {
    return String((JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as { version?: unknown }).version ?? "");
  } catch {
    return "";
  }
})();

const NAMES: Record<ServiceId, string> = {
  game: "Game server",
  payments: "Payments",
  payouts: "Payouts",
  analytics: "Analytics",
  chart: "NIM price chart",
};
const IDS = Object.keys(NAMES) as ServiceId[];

function urlOf(id: ServiceId): string | null {
  if (id === "payments") return getPaymentIntentServiceBaseUrl();
  if (id === "payouts") return getPayoutServiceBaseUrl();
  if (id === "analytics") return getAnalyticsServiceBaseUrl();
  return process.env.NIM_CHART_SERVICE_URL?.trim().replace(/\/+$/, "") || null;
}

export async function askHealth(baseUrl: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<ServiceProbe> {
  const started = performance.now();
  const latencyMs = (): number => Math.round(performance.now() - started);
  try {
    const res = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(timeoutMs) });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const ok = res.ok && body?.ok === true;
    return {
      ok,
      latencyMs: latencyMs(),
      version: typeof body?.version === "string" ? body.version : undefined,
      uptimeSec: typeof body?.uptimeSec === "number" ? body.uptimeSec : undefined,
      error: ok ? undefined : `HTTP ${res.status}`,
    };
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    return { ok: false, latencyMs: latencyMs(), error: timedOut ? "No answer in time" : "Not reachable" };
  }
}

const hourOf = (t: number): number => Math.floor(t / HOUR) * HOUR;
const share = (up: number, down: number): number | null => (up + down === 0 ? null : (up / (up + down)) * 100);

/** Counts checks per service and hour. Pure apart from what it keeps, so it can be tested. */
export class ServiceHistory {
  private readonly services: Partial<Record<ServiceId, Counted>>;
  private lastAt: number;

  constructor(saved: unknown, now: number) {
    const s = saved as Saved | null;
    const usable = s && typeof s === "object" && Number.isFinite(s.lastAt) && s.lastAt <= now && s.services && typeof s.services === "object";
    this.services = usable ? s.services : {};
    this.lastAt = usable ? s.lastAt : now;
    if (usable) this.countAway(now);
  }

  /** The minutes between the last check of the previous run and now. */
  private countAway(now: number): void {
    const from = Math.max(this.lastAt, now - KEEP_HOURS * HOUR);
    const minutes = Math.floor((now - from) / MINUTE);
    if (minutes < 1) return;
    const game = this.of("game");
    for (let i = 1; i <= minutes; i++) this.add(game, from + i * MINUTE, false);
    game.lastDown = { from, to: now };
    game.downSince = null;
  }

  private of(id: ServiceId): Counted {
    return (this.services[id] ??= { hours: {}, downSince: null, lastDown: null });
  }

  private add(c: Counted, at: number, up: boolean): void {
    const slot = (c.hours[hourOf(at)] ??= [0, 0]);
    slot[up ? 0 : 1] += 1;
  }

  record(id: ServiceId, up: boolean, now: number): void {
    const c = this.of(id);
    this.add(c, now, up);
    if (!up) c.downSince ??= now;
    else if (c.downSince !== null) {
      c.lastDown = { from: c.downSince, to: now };
      c.downSince = null;
    }
    this.lastAt = now;
    const oldest = hourOf(now) - (KEEP_HOURS - 1) * HOUR;
    for (const h of Object.keys(c.hours)) if (Number(h) < oldest) delete c.hours[h];
  }

  view(id: ServiceId, now: number): Pick<ServiceRow, "day" | "week" | "hours" | "downSince" | "lastDown"> {
    const c = this.services[id];
    const hours: ServiceRow["hours"] = [];
    for (let i = 23; i >= 0; i--) {
      const t = hourOf(now) - i * HOUR;
      const [up, down] = c?.hours[t] ?? [0, 0];
      hours.push({ t, up, down });
    }
    const sum = (list: Array<[number, number]>): number | null =>
      share(list.reduce((n, h) => n + h[0], 0), list.reduce((n, h) => n + h[1], 0));
    return {
      hours,
      day: sum(hours.map((h) => [h.up, h.down])),
      week: sum(Object.values(c?.hours ?? {})),
      downSince: c?.downSince ?? null,
      lastDown: c?.lastDown ?? null,
    };
  }

  toJSON(): Saved {
    return { lastAt: this.lastAt, services: this.services };
  }
}

const file = (): string =>
  process.env.SERVICE_HEALTH_FILE
    ? path.resolve(process.env.SERVICE_HEALTH_FILE)
    : path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/service-health.json");

let history: ServiceHistory | null = null;
let last: { at: number; probes: Partial<Record<ServiceId, ServiceProbe>> } | null = null;
let asking: Promise<void> | null = null;

function ask(): Promise<void> {
  return (asking ??= (async () => {
    const probes: Partial<Record<ServiceId, ServiceProbe>> = {
      game: { ok: true, latencyMs: 0, version: GAME_VERSION, uptimeSec: Math.floor(process.uptime()) },
    };
    await Promise.all(
      IDS.map(async (id) => {
        const url = id === "game" ? null : urlOf(id);
        if (url) probes[id] = await askHealth(url);
      })
    );
    last = { at: Date.now(), probes };
  })().finally(() => (asking = null)));
}

async function check(): Promise<void> {
  await ask();
  const now = Date.now();
  for (const [id, p] of Object.entries(last!.probes)) history!.record(id as ServiceId, p.ok, now);
  const to = file();
  await fs.promises.mkdir(path.dirname(to), { recursive: true });
  await fs.promises.writeFile(`${to}.tmp`, JSON.stringify(history));
  await fs.promises.rename(`${to}.tmp`, to);
}

/** Start watching. Only history is lost if the file cannot be read, so a new one is started then. */
export function startServiceHealth(): void {
  if (history) return;
  let saved: unknown = null;
  try {
    saved = JSON.parse(fs.readFileSync(file(), "utf8"));
  } catch {
    /* first run */
  }
  history = new ServiceHistory(saved, Date.now());
  const run = (): void => void check().catch((e) => console.warn("[service-health]", e instanceof Error ? e.message : e));
  run();
  setInterval(run, MINUTE).unref();
}

export async function serviceRows(): Promise<ServiceRow[]> {
  if (!last || Date.now() - last.at > FRESH_MS) await ask();
  const now = Date.now();
  return IDS.map((id) => {
    const p = last!.probes[id];
    const seen = history?.view(id, now) ?? { hours: [], day: null, week: null, downSince: null, lastDown: null };
    return {
      id,
      name: NAMES[id],
      state: !p ? "off" : p.ok ? "up" : "down",
      // The chart service is not part of the release and has no version.
      otherVersion: Boolean(p?.ok && id !== "chart" && GAME_VERSION && p.version !== GAME_VERSION),
      version: p?.version ?? "",
      uptimeSec: p?.uptimeSec ?? null,
      latencyMs: p && id !== "game" ? p.latencyMs : null,
      error: p?.error ?? "",
      ...seen,
    };
  });
}
