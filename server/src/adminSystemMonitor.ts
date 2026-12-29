/**
 * In-process diagnostics for `/admin/system`: event-loop lag, memory samples,
 * and a small ring buffer of lines (WS metrics + periodic samples).
 */

import { damagedStoreCopies } from "./storeGuard.js";
import { observeWork } from "./addons/host.js";
import {
  cpuRecordingState,
  noteStall,
  recentStallProfiles,
  type CpuRecordingState,
} from "./stallProfiler.js";
import {
  monitorEventLoopDelay,
  PerformanceObserver,
  performance,
  constants as perfConstants,
} from "node:perf_hooks";

const RESOLUTION_MS = 20;
const SAMPLE_MS = 5000;
const SERIES_CAP = 120;
const LOG_CAP = 500;
const LOG_LINE_MAX = 480;

/**
 * Fine-grained event-loop stall detector. A timer scheduled every `STALL_PROBE_MS` that
 * fires late by more than `STALL_LOG_MS` means the loop was blocked - useful to correlate
 * timestamped stalls with `[nim-payout]` / `[nim-mutex]` lines in docker logs. The 5s
 * `monitorEventLoopDelay` sampler above only reports aggregates to `/admin/system`; this
 * prints the *moment* a stall happened to the console. `EVENT_LOOP_STALL_LOG_MS=0` disables.
 *
 * Shorter stalls, from `STALL_NOTE_MS`, go to the admin report and CPU recordings but not to
 * the console. The probe only sees the part of a stall after its timer was due, so it has to
 * run well below that threshold.
 */
const STALL_PROBE_MS = 10;
const STALL_LOG_MS = Math.max(0, Number(process.env.EVENT_LOOP_STALL_LOG_MS ?? 50));
const STALL_NOTE_MS = Math.min(20, STALL_LOG_MS);

let stallTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * GC attribution for stalls. A `PerformanceObserver` on GC events lets each stall line
 * report how much of the blocked window V8 spent collecting - the cheapest way to decide
 * whether a stall is garbage collection (tune heap/allocation) or application code (add
 * per-op timing to the suspect job). Entries live on the `performance.now()` timeline, so
 * the stall probe tracks its window on that same clock. No `--expose-gc` needed.
 */
type GcEvent = { end: number; duration: number; kind: number };
const gcRing: GcEvent[] = [];
const GC_RING_MAX_AGE_MS = 30_000;
let gcObserver: PerformanceObserver | null = null;

function gcKindLabel(kind: number): string {
  switch (kind) {
    case perfConstants.NODE_PERFORMANCE_GC_MAJOR:
      return "major";
    case perfConstants.NODE_PERFORMANCE_GC_MINOR:
      return "minor";
    case perfConstants.NODE_PERFORMANCE_GC_INCREMENTAL:
      return "incremental";
    case perfConstants.NODE_PERFORMANCE_GC_WEAKCB:
      return "weakcb";
    default:
      return "gc";
  }
}

/** Move any queued GC entries into the ring and prune stale ones. */
function drainGcEntries(entries = gcObserver?.takeRecords() ?? []): void {
  const nowPerf = performance.now();
  for (const e of entries) {
    const kind = (e as unknown as { detail?: { kind?: number } }).detail?.kind ?? 0;
    gcRing.push({ end: e.startTime + e.duration, duration: e.duration, kind });
  }
  const cutoff = nowPerf - GC_RING_MAX_AGE_MS;
  let drop = 0;
  while (drop < gcRing.length && gcRing[drop].end < cutoff) drop++;
  if (drop > 0) gcRing.splice(0, drop);
}

/** Summarise GC that finished within [windowStartPerf, windowEndPerf]. */
function gcSummaryForWindow(windowStartPerf: number, windowEndPerf: number): string {
  let totalMs = 0;
  const counts = new Map<number, number>();
  for (const g of gcRing) {
    if (g.end < windowStartPerf || g.end > windowEndPerf) continue;
    totalMs += g.duration;
    counts.set(g.kind, (counts.get(g.kind) ?? 0) + 1);
  }
  if (counts.size === 0) return "gc 0 ms";
  const parts = [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([kind, n]) => `${n} ${gcKindLabel(kind)}`);
  return `gc ${Math.round(totalMs)} ms in window: ${parts.join(", ")}`;
}

/**
 * Requests open around a stall. `reportSlowWork` only times the synchronous part of a
 * handler, so work after an `await` would otherwise block the loop without a name.
 */
type OpenRequest = { route: () => string; start: number; end: number };
const requestRing: OpenRequest[] = [];
const REQUEST_RING_CAP = 500;
const REQUEST_LABELS_MAX = 4;

/** Track a request from dispatch until the returned function is called. `route` must be a template, never a URL. */
export function trackOpenRequest(route: () => string): () => void {
  const request: OpenRequest = { route, start: performance.now(), end: Infinity };
  requestRing.push(request);
  if (requestRing.length > REQUEST_RING_CAP) requestRing.shift();
  return () => {
    request.end = performance.now();
    // Keep the name only, not the request object behind it.
    const name = route();
    request.route = () => name;
  };
}

/** Distinct routes open at any point in the window, newest first. */
export function openRequestsInWindow(windowStartPerf: number, windowEndPerf: number): string[] {
  const routes = new Set<string>();
  for (let i = requestRing.length - 1; i >= 0 && routes.size < REQUEST_LABELS_MAX; i--) {
    const request = requestRing[i]!;
    if (request.start <= windowEndPerf && request.end >= windowStartPerf) routes.add(request.route());
  }
  return [...routes];
}

export type AdminSystemLogLevel = "info" | "warn" | "error";

export type AdminSystemLagPoint = { t: number; maxMs: number; meanMs: number; p99Ms: number; utilization: number };
export type AdminSystemMemPoint = { t: number; rssMiB: number; heapUsedMiB: number };
export type AdminSystemLogLine = { t: number; level: AdminSystemLogLevel; msg: string };

export type SaveReason =
  | "billboard"
  | "blockProps"
  | "campaign"
  | "claim"
  | "design"
  | "directory"
  | "disconnect"
  | "floor"
  | "gate"
  | "gateExpiry"
  | "invite"
  | "land"
  | "legacy"
  | "manual"
  | "marker"
  | "moveObstacle"
  | "pixelMigration"
  | "placeBlock"
  | "reactivation"
  | "removeObstacle"
  | "saleDisplay"
  | "shutdown"
  | "signboard"
  | "teleporter"
  | "tutorialTemplate"
  | "tutorialClaim"
  | "undoBuild"
  | "unlockPad"
  | "wildsAdd"
  | "wildsRemove";

type WorldSaveSample = {
  t: number;
  mode: "worker" | "sync";
  full: boolean;
  rooms: number;
  reasons: Partial<Record<SaveReason, number>>;
  waitMs: number;
  snapshotMs: number;
  elapsedMs: number;
  serializeMs?: number;
  diskMs?: number;
  bytes?: number;
  files?: number;
  ok: boolean;
};

const worldSaves: WorldSaveSample[] = [];
export function recordWorldSave(sample: WorldSaveSample): void {
  pushSeries(worldSaves, sample, 300);
  if (sample.ok) observeWork(`store write: world (${sample.mode})`, (sample.serializeMs ?? 0) + (sample.diskMs ?? 0));
  if (!sample.ok) appendAdminSystemLog("error", "[world] save failed, retry scheduled");
}

const lagSeries: AdminSystemLagPoint[] = [];
const memSeries: AdminSystemMemPoint[] = [];
const logRing: AdminSystemLogLine[] = [];

const startedAt = Date.now();

let previousUsage = performance.eventLoopUtilization();
let loopMonitor: ReturnType<typeof monitorEventLoopDelay> | null = null;
let sampleTimer: ReturnType<typeof setInterval> | null = null;

function pushSeries<T>(arr: T[], row: T, cap: number): void {
  arr.push(row);
  if (arr.length > cap) arr.splice(0, arr.length - cap);
}

function truncateMsg(msg: string): string {
  const t = msg.replace(/\s+/g, " ").trim();
  if (t.length <= LOG_LINE_MAX) return t;
  return `${t.slice(0, LOG_LINE_MAX)}…`;
}

/** Append one diagnostic line (shown on `/admin/system` and included in snapshot). */
export function appendAdminSystemLog(level: AdminSystemLogLevel, msg: string): void {
  const row: AdminSystemLogLine = {
    t: Date.now(),
    level,
    msg: truncateMsg(msg),
  };
  logRing.push(row);
  if (logRing.length > LOG_CAP) logRing.splice(0, logRing.length - LOG_CAP);
}

/** Time synchronous work only. Never include player data in operation labels. */
export function reportSlowWork(operation: string, started: number): void {
  const elapsed = performance.now() - started;
  observeWork(operation, elapsed);
  if (!(STALL_LOG_MS > 0 && elapsed >= STALL_NOTE_MS)) return;
  reportStall(elapsed, `[slow-work] ${operation} ${elapsed.toFixed(1)} ms ending at ${new Date().toISOString()}`);
}

function reportStall(ms: number, msg: string): void {
  appendAdminSystemLog("warn", msg);
  if (ms >= STALL_LOG_MS) console.warn(msg);
}

function sampleOnce(): void {
  const t = Date.now();
  const mu = process.memoryUsage();
  const rssMiB = mu.rss / (1024 * 1024);
  const heapUsedMiB = mu.heapUsed / (1024 * 1024);

  pushSeries(memSeries, { t, rssMiB, heapUsedMiB }, SERIES_CAP);

  if (loopMonitor && loopMonitor.count > 0) {
    const maxMs = loopMonitor.max / 1e6;
    const meanMs = loopMonitor.mean / 1e6;
    const p99Ms = loopMonitor.percentile(99) / 1e6;
    const usage = performance.eventLoopUtilization();
    const { utilization } = performance.eventLoopUtilization(usage, previousUsage);
    previousUsage = usage;
    loopMonitor.reset();
    pushSeries(lagSeries, { t, maxMs, meanMs, p99Ms, utilization }, SERIES_CAP);
    if (maxMs >= 25) {
      appendAdminSystemLog(
        "warn",
        `[system] event loop delay high: max ${maxMs.toFixed(1)} ms, mean ${meanMs.toFixed(1)} ms (sample ${SAMPLE_MS} ms)`
      );
    }
  }
}

export function getAdminSystemSnapshot(): {
  now: number;
  uptimeSec: number;
  process: {
    pid: number;
    node: string;
    rssMiB: number;
    heapTotalMiB: number;
    heapUsedMiB: number;
    externalMiB: number;
  };
  sampling: { intervalMs: number; seriesCap: number; resolutionMs: number; slowWorkMs: number };
  lagSeries: AdminSystemLagPoint[];
  memSeries: AdminSystemMemPoint[];
  stallProfiles: ReturnType<typeof recentStallProfiles>;
  cpuRecording: CpuRecordingState;
  worldSaves: WorldSaveSample[];
  /** Kept copies of data files that could not be read. */
  damagedFiles: string[];
  logs: AdminSystemLogLine[];
} {
  const mu = process.memoryUsage();
  return {
    now: Date.now(),
    uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    process: {
      pid: process.pid,
      node: process.version,
      rssMiB: mu.rss / (1024 * 1024),
      heapTotalMiB: mu.heapTotal / (1024 * 1024),
      heapUsedMiB: mu.heapUsed / (1024 * 1024),
      externalMiB: (mu.external ?? 0) / (1024 * 1024),
    },
    sampling: { intervalMs: SAMPLE_MS, seriesCap: SERIES_CAP, resolutionMs: RESOLUTION_MS, slowWorkMs: STALL_NOTE_MS },
    lagSeries: [...lagSeries],
    memSeries: [...memSeries],
    stallProfiles: recentStallProfiles(),
    cpuRecording: cpuRecordingState(),
    worldSaves: [...worldSaves],
    damagedFiles: damagedStoreCopies(),
    logs: [...logRing],
  };
}

function startGcObserver(): void {
  if (gcObserver) return;
  try {
    gcObserver = new PerformanceObserver(list => drainGcEntries(list.getEntries()));
    gcObserver.observe({ entryTypes: ["gc"], buffered: false });
  } catch {
    gcObserver = null;
    appendAdminSystemLog("warn", "[system] GC observer unavailable; stall lines omit GC attribution");
  }
}

function startEventLoopStallProbe(): void {
  if (stallTimer || STALL_LOG_MS <= 0) return;
  let lastTickPerf = performance.now();
  const tick = (): void => {
    const now = Date.now();
    const nowPerf = performance.now();
    const lateMs = Math.round(nowPerf - lastTickPerf - STALL_PROBE_MS);
    if (lateMs >= STALL_NOTE_MS) {
      noteStall(lateMs, nowPerf - lastTickPerf);
      drainGcEntries();
      const gcSummary = gcSummaryForWindow(lastTickPerf, nowPerf);
      const open = openRequestsInWindow(lastTickPerf, nowPerf);
      const requests = open.length ? `; open requests: ${open.join(", ")}` : "";
      reportStall(lateMs, `[event-loop] stall ${lateMs} ms ending at ${new Date(now).toISOString()} (${gcSummary}${requests})`);
    }
    lastTickPerf = performance.now();
    stallTimer = setTimeout(tick, STALL_PROBE_MS);
    if (typeof stallTimer.unref === "function") stallTimer.unref();
  };
  stallTimer = setTimeout(tick, STALL_PROBE_MS);
  if (typeof stallTimer.unref === "function") stallTimer.unref();
}

/** Start periodic sampling (idempotent). */
export function startAdminSystemMonitor(): void {
  if (sampleTimer) return;
  try {
    loopMonitor = monitorEventLoopDelay({ resolution: RESOLUTION_MS });
    loopMonitor.enable();
  } catch {
    loopMonitor = null;
    appendAdminSystemLog("warn", "[system] monitorEventLoopDelay unavailable; lag charts disabled");
  }

  appendAdminSystemLog("info", "[system] monitor started");
  sampleTimer = setInterval(sampleOnce, SAMPLE_MS);
  if (typeof sampleTimer.unref === "function") sampleTimer.unref();
  sampleOnce();
  startGcObserver();
  startEventLoopStallProbe();
}
