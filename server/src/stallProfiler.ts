import { Session, url } from "node:inspector/promises";
import type { Profiler } from "node:inspector";

const WINDOW_MS = 45_000;
const COOLDOWN_MS = 120_000;
const MIN_DELAY_MS = 100;
const MAX_REPORTS = 12;

type StallProfile = {
  t: number;
  delayMs: number;
  samples: number;
  hotStacks: { stack: string; samples: number }[];
};

const reports: StallProfile[] = [];
let nextAllowed = 0;
let active: Session | undefined;
let timeout: NodeJS.Timeout | undefined;
let sampling = false;

export function recentStallProfiles(): StallProfile[] {
  return reports.slice();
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

export function summarizeStall(profile: Profiler.Profile, windowMs: number) {
  const nodes = new Map(profile.nodes.map(n => [n.id, n]));
  const parent = new Map<number, number>();
  for (const n of profile.nodes) for (const child of n.children ?? []) parent.set(child, n.id);
  const counts = new Map<string, number>();
  const cutoff = profile.endTime - windowMs * 1000;
  let time = profile.startTime;
  let samples = 0;
  for (const [i, id] of (profile.samples ?? []).entries()) {
    time += profile.timeDeltas?.[i] ?? 0;
    if (time < cutoff) continue;
    samples++;
    const frames: string[] = [];
    let node = nodes.get(id);
    while (node && frames.length < 4) {
      const name = label(node);
      if (name) frames.push(name);
      node = nodes.get(parent.get(node.id) ?? -1);
    }
    if (!frames.length) continue;
    const stack = frames.join(" ← ");
    counts.set(stack, (counts.get(stack) ?? 0) + 1);
  }
  const hotStacks = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([stack, samples]) => ({ stack, samples }));
  return { samples, hotStacks };
}

function close(session: Session) {
  if (timeout) clearTimeout(timeout);
  session.disconnect();
  active = undefined;
  sampling = false;
  nextAllowed = performance.now() + COOLDOWN_MS;
}

async function stop(session: Session, delayMs = 0, windowMs = 0) {
  sampling = false;
  if (timeout) clearTimeout(timeout);
  const t = Date.now();
  try {
    const { profile } = await session.post("Profiler.stop");
    if (delayMs) {
      reports.push({ t, delayMs, ...summarizeStall(profile, windowMs) });
      if (reports.length > MAX_REPORTS) reports.shift();
    }
  } catch {
    console.warn("[event-loop] CPU profile unavailable");
  } finally {
    close(session);
  }
}

async function start(session: Session) {
  try {
    session.connect();
    await session.post("Profiler.enable");
    await session.post("Profiler.setSamplingInterval", { interval: 5000 });
    await session.post("Profiler.start");
    sampling = true;
    timeout = setTimeout(() => void stop(session), WINDOW_MS);
    timeout.unref();
  } catch {
    close(session);
    console.warn("[event-loop] unable to start CPU sampling");
  }
}

// A late timer cannot reconstruct the past. Arm a short local-only sampling
// session on the first spike and keep only the next delayed probe's window.
export function observeStall(delayMs: number, windowMs: number): void {
  if (delayMs < MIN_DELAY_MS || process.env.EVENT_LOOP_CPU_PROFILE === "0") return;
  if (active) {
    if (sampling) void stop(active, delayMs, windowMs);
    return;
  }
  if (performance.now() < nextAllowed || url() || process.execArgv.includes("--cpu-prof")) return;
  active = new Session();
  void start(active);
}
