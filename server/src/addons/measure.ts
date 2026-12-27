/**
 * The `measure` addon: how long the server's work takes and what goes over the game socket.
 * Memory is fixed: at most `MAX_ROWS` rows per table, and one histogram of `BUCKETS` counters
 * per row of work. It holds no per-player data.
 */
import { monitorEventLoopDelay, performance, type IntervalHistogram } from "node:perf_hooks";
import type { ServerAddon } from "./host.js";

export const MAX_ROWS = 256;
/** Once a table is full, new names are counted together here. */
const OTHER = "(other)";

/** Buckets grow by a factor of 2^(1/4), so a percentile is within 10% of the true value. */
const BUCKETS = 100;
const STEPS = 4;
const SMALLEST_MS = 0.001;

type WorkRow = { count: number; totalMs: number; maxMs: number; buckets: Uint32Array };
type TrafficRow = { messages: number; bytes: number };

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function rowOf<T>(rows: Map<string, T>, name: string, create: () => T): T {
  const key = rows.has(name) || rows.size < MAX_ROWS - 1 ? name : OTHER;
  let row = rows.get(key);
  if (!row) rows.set(key, (row = create()));
  return row;
}

function addWork(row: WorkRow, ms: number): void {
  row.count++;
  row.totalMs += ms;
  row.maxMs = Math.max(row.maxMs, ms);
  const bucket = ms > SMALLEST_MS ? Math.floor(Math.log2(ms / SMALLEST_MS) * STEPS) : 0;
  row.buckets[Math.min(BUCKETS - 1, bucket)]!++;
}

function percentile(row: WorkRow, p: number): number {
  let left = Math.ceil(row.count * p);
  let bucket = 0;
  while (bucket < BUCKETS - 1 && (left -= row.buckets[bucket]!) > 0) bucket++;
  return round(Math.min(row.maxMs, SMALLEST_MS * 2 ** ((bucket + 0.5) / STEPS)));
}

function workJson(row: WorkRow) {
  return {
    count: row.count,
    totalMs: round(row.totalMs),
    meanMs: round(row.totalMs / row.count),
    p50Ms: percentile(row, 0.5),
    p95Ms: percentile(row, 0.95),
    p99Ms: percentile(row, 0.99),
    maxMs: round(row.maxMs),
  };
}

export function createMeasureAddon(): ServerAddon {
  const work = new Map<string, WorkRow>();
  const messagesIn = new Map<string, TrafficRow>();
  const messagesOut = new Map<string, TrafficRow>();
  let loopDelay: IntervalHistogram | null = null;
  let since = 0;
  let cpu = process.cpuUsage();
  let loop = performance.eventLoopUtilization();

  const addTraffic = (rows: Map<string, TrafficRow>, type: string, bytes: number, messages: number): void => {
    const row = rowOf(rows, type, () => ({ messages: 0, bytes: 0 }));
    row.messages += messages;
    row.bytes += bytes * messages;
  };
  const trafficJson = (rows: Map<string, TrafficRow>) =>
    Object.fromEntries([...rows].sort((a, b) => b[1].bytes - a[1].bytes));

  const reset = (): void => {
    work.clear();
    messagesIn.clear();
    messagesOut.clear();
    loopDelay?.reset();
    since = performance.now();
    cpu = process.cpuUsage();
    loop = performance.eventLoopUtilization();
  };

  return {
    name: "measure",
    description: "Times server work and counts game socket traffic by message type.",
    start() {
      loopDelay = monitorEventLoopDelay({ resolution: 10 });
      loopDelay.enable();
      reset();
    },
    stop() {
      loopDelay?.disable();
      loopDelay = null;
      reset();
    },
    reset,
    onWork(label, ms) {
      addWork(rowOf(work, label, () => ({ count: 0, totalMs: 0, maxMs: 0, buckets: new Uint32Array(BUCKETS) })), ms);
    },
    onMessageIn(type, bytes) {
      addTraffic(messagesIn, type, bytes, 1);
    },
    onMessageOut(type, bytes, recipients) {
      addTraffic(messagesOut, type, bytes, recipients);
    },
    snapshot() {
      const elapsedMs = performance.now() - since;
      const used = process.cpuUsage(cpu);
      const memory = process.memoryUsage();
      const delayMs = (p: number): number => (loopDelay?.count ? round(loopDelay.percentile(p) / 1e6) : 0);
      return {
        seconds: round(elapsedMs / 1000),
        process: {
          /** All threads together, as a percentage of one core. */
          cpuPercent: round((used.user + used.system) / 10 / elapsedMs),
          eventLoopBusyPercent: round(performance.eventLoopUtilization(loop).utilization * 100),
          eventLoopDelayMs: { p50: delayMs(50), p99: delayMs(99), max: delayMs(100) },
          heapUsedMiB: round(memory.heapUsed / 2 ** 20),
          rssMiB: round(memory.rss / 2 ** 20),
        },
        /** Rows can contain each other: `game tick` includes the `tick:` rows. */
        work: Object.fromEntries(
          [...work].sort((a, b) => b[1].totalMs - a[1].totalMs).map(([label, row]) => [label, workJson(row)])
        ),
        messagesIn: trafficJson(messagesIn),
        /** Bytes of JSON, before compression and socket framing. */
        messagesOut: trafficJson(messagesOut),
      };
    },
  };
}
