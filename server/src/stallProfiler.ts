import { Session, url } from "node:inspector/promises";
import type { Profiler } from "node:inspector";
import { reportSlowWork } from "./adminSystemMonitor.js";

const RECORDING_MS = 60_000;
const SAMPLE_INTERVAL_US = 5000;
const MAX_REPORTS = 12;

type StallProfile = {
  t: number;
  delayMs: number;
  samples: number;
  hotStacks: { stack: string; samples: number }[];
};

type Stall = { t: number; delayMs: number; startPerf: number; endPerf: number };

export type CpuRecordingState = {
  /** Set while a recording is starting or running. */
  endsAt: number | null;
  last: { t: number; stalls: number } | null;
};

let reports: StallProfile[] = [];
let stalls: Stall[] = [];
let lastRecording: CpuRecordingState["last"] = null;
let endsAt: number | null = null;
/** `performance.now()` once samples are being taken. Null when not recording. */
let samplingSince: number | null = null;

export function recentStallProfiles(): StallProfile[] {
  return reports.slice();
}

export function cpuRecordingState(): CpuRecordingState {
  return { endsAt, last: lastRecording };
}

// Keep only code identifiers from server modules. No arguments, full paths,
// script sources, raw profiles, request values or dynamically evaluated names.
function label(node: Profiler.ProfileNode): string | undefined {
  const frame = node.callFrame;
  const file = frame.url.match(/\/server\/(?:src|dist)\/(?:[\w.-]+\/)*([\w.-]+\.[jt]s)(?:\?|$)/)?.[1];
  if (!file) return undefined;
  const name = /^[\w$.]{1,80}$/.test(frame.functionName) ? frame.functionName : "anonymous";
  return name + "@" + file + ":" + (frame.lineNumber + 1);
}

/** Count the hottest server stacks inside each window. Windows use the profile's clock (µs). */
export function summarizeStalls(
  profile: Profiler.Profile,
  windows: { from: number; to: number }[]
): { samples: number; hotStacks: { stack: string; samples: number }[] }[] {
  const nodes = new Map(profile.nodes.map(n => [n.id, n]));
  const parent = new Map<number, number>();
  for (const n of profile.nodes) for (const child of n.children ?? []) parent.set(child, n.id);
  const totals = windows.map(() => ({ samples: 0, counts: new Map<string, number>() }));
  let time = profile.startTime;
  for (const [i, id] of (profile.samples ?? []).entries()) {
    time += profile.timeDeltas?.[i] ?? 0;
    for (const [w, { from, to }] of windows.entries()) {
      if (time < from || time > to) continue;
      const total = totals[w]!;
      total.samples++;
      const frames: string[] = [];
      let node = nodes.get(id);
      while (node && frames.length < 4) {
        const name = label(node);
        if (name) frames.push(name);
        node = nodes.get(parent.get(node.id) ?? -1);
      }
      if (!frames.length) continue;
      const stack = frames.join(" ← ");
      total.counts.set(stack, (total.counts.get(stack) ?? 0) + 1);
    }
  }
  return totals.map(({ samples, counts }) => ({
    samples,
    hotStacks: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([stack, n]) => ({ stack, samples: n })),
  }));
}

/** Called by the stall probe. Kept only while recording, and only if sampling covered the whole window. */
export function noteStall(delayMs: number, windowMs: number): void {
  const endPerf = performance.now();
  const startPerf = endPerf - windowMs;
  // Turning sampling on is itself a stall; its window opens before `samplingSince`.
  if (samplingSince === null || startPerf < samplingSince) return;
  stalls.push({ t: Date.now(), delayMs, startPerf, endPerf });
}

async function finishRecording(session: Session): Promise<void> {
  const worst = stalls.sort((a, b) => b.delayMs - a.delayMs).slice(0, MAX_REPORTS)
    .sort((a, b) => a.t - b.t);
  const count = stalls.length;
  stalls = [];
  samplingSince = null;
  try {
    const stopPerf = performance.now();
    const { profile } = await session.post("Profiler.stop");
    // The profile ends when it is stopped, which ties its clock to `performance.now()`.
    const at = (perf: number): number => profile.endTime - (stopPerf - perf) * 1000;
    const summaries = summarizeStalls(
      profile,
      worst.map(s => ({ from: at(s.startPerf), to: at(s.endPerf) }))
    );
    reportSlowWork("CPU recording stop", stopPerf);
    reports = worst.map((s, i) => ({ t: s.t, delayMs: s.delayMs, ...summaries[i]! }));
    lastRecording = { t: Date.now(), stalls: count };
  } catch {
    console.warn("[event-loop] CPU recording unavailable");
  } finally {
    session.disconnect();
    endsAt = null;
  }
}

/**
 * Sample the CPU for a minute and keep the stacks behind each stall. Admin request only:
 * V8 walks the whole heap to start sampling, which blocks the loop for longer as the heap
 * grows (about 0.3 s at 200-400 MB), so this must never start on its own.
 */
export async function startCpuRecording(durationMs = RECORDING_MS): Promise<boolean> {
  if (endsAt !== null || url() || process.execArgv.includes("--cpu-prof")) return false;
  endsAt = Date.now() + durationMs;
  const session = new Session();
  try {
    session.connect();
    await session.post("Profiler.enable");
    await session.post("Profiler.setSamplingInterval", { interval: SAMPLE_INTERVAL_US });
    const started = performance.now();
    await session.post("Profiler.start");
    reportSlowWork("CPU recording start", started);
  } catch {
    session.disconnect();
    endsAt = null;
    console.warn("[event-loop] unable to start CPU recording");
    return false;
  }
  stalls = [];
  samplingSince = performance.now();
  endsAt = Date.now() + durationMs;
  setTimeout(() => void finishRecording(session), durationMs).unref();
  return true;
}
