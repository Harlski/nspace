/**
 * Moves an open page to the newest build. The build writes its id into `index.html` and into
 * `/version.json` (`client/vite.buildId.ts`); when the two differ, a newer one is online. It then
 * reloads once, at a moment that costs the player nothing, and says so until then.
 *
 * Any failed, slow or odd answer means "no news".
 */
import {
  nextRefreshStep,
  parseBuild,
  rememberTried,
  wasTried,
  type RefreshPlace,
  type RefreshStep,
} from "./decide.js";
import { createRefreshNotice, type RefreshNotice } from "./notice.js";
import { reloadSafety, watchDrafts, type ReloadHold } from "./safety.js";

const CHECK_EVERY_MS = 10 * 60_000;
/** Coming back to the tab does not check more often than this. */
const FOCUS_THROTTLE_MS = 60_000;
const REQUEST_TIMEOUT_MS = 8_000;
/** How often to look for a good moment, once there is a newer build. */
const STEP_MS = 2_000;
const MOMENT_MS = 10_000;
/** After a restart everyone reconnects at once: do not all fetch the new build at once too. */
const RECONNECT_SPREAD_MS = 3_000;
/** When the new page cannot be reached yet, look again after this long. */
const RETRY_MS = 60_000;

/** With these the notice would only be in the way of what is going on. */
const NOTICE_WITH_HOLD: readonly ReloadHold[] = ["draft", "mining", "disconnected"];

export type RefreshPlaceOptions = {
  /** Never show the notice (a broadcast). */
  silent?: boolean;
  /** Something here is meant to be read first. */
  engaged?: boolean;
  /** How a reload brings the player back. Without it, a reload ends at the login screen. */
  comeBack?: {
    /** False: only offer the reload. */
    possible: () => boolean;
    /** Called right before the reload. */
    prepare: () => void;
  };
};

let current: string | null = null;
let started = false;
let place: RefreshPlace = "menu";
let placeOptions: RefreshPlaceOptions = {};
/** A newer build that is online. `tried`: this tab has reloaded for it before. */
type Pending = { build: string; since: number; tried: boolean };
let pending: Pending | null = null;
let momentUntil = 0;
let warnedAt: number | null = null;
let lastInputAt = 0;
let hiddenSince: number | null = null;
let lastCheckAt = 0;
let checking: Promise<void> | null = null;
let retryAt = 0;
let reloading = false;
let stepTimer: ReturnType<typeof setInterval> | null = null;
let notice: RefreshNotice | null = null;

const tabStorage = (): Storage => window.sessionStorage;
const INPUT_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;
const noteInput = (): void => {
  lastInputAt = Date.now();
};

async function read(url: string, cache: RequestCache): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { cache, signal: ctrl.signal });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** From the server that served this page, not the API's: only that one has the new build. */
async function latestBuild(): Promise<string | null> {
  return parseBuild((await read(`${import.meta.env.BASE_URL}version.json`, "no-store")) ?? "");
}

function setPending(build: string | null): void {
  if (build === (pending?.build ?? null)) return;
  warnedAt = null;
  if (build === null) {
    pending = null;
    notice?.hide();
    if (stepTimer !== null) clearInterval(stepTimer);
    stepTimer = null;
    for (const e of INPUT_EVENTS) document.removeEventListener(e, noteInput, { capture: true });
    return;
  }
  const now = Date.now();
  // A second release while waiting does not start the wait over.
  pending = { build, since: pending?.since ?? now, tried: wasTried(build, tabStorage) };
  if (stepTimer !== null) return;
  lastInputAt = now;
  for (const e of INPUT_EVENTS) {
    document.addEventListener(e, noteInput, { capture: true, passive: true });
  }
  stepTimer = setInterval(step, STEP_MS);
}

function check(): Promise<void> {
  checking ??= (async () => {
    lastCheckAt = Date.now();
    const build = await latestBuild();
    checking = null;
    if (build === null || reloading) return;
    setPending(build === current ? null : build);
    step();
  })();
  return checking;
}

function decide(now: number, waiting: Pending): { next: RefreshStep; holds: ReloadHold[] } {
  const { holds, engaged } = reloadSafety(now);
  const next = nextRefreshStep({
    now,
    place,
    held: holds.length > 0,
    engaged: engaged || placeOptions.engaged === true,
    offerOnly: waiting.tried || (place === "room" && placeOptions.comeBack?.possible() !== true),
    moment: now < momentUntil,
    pendingSince: waiting.since,
    lastInputAt,
    hiddenSince: document.hidden ? hiddenSince : null,
    warnedAt,
  });
  return { next, holds };
}

function step(): void {
  if (!pending || reloading) return;
  const now = Date.now();
  const { next, holds } = decide(now, pending);
  if (next === "warn") warnedAt ??= now;
  else if (next === "wait") warnedAt = null;
  if (next === "reload" && now >= retryAt) {
    void reload(true);
    return;
  }
  const inTheWay = holds.some((h) => !NOTICE_WITH_HOLD.includes(h));
  if (placeOptions.silent || place === "entering" || inTheWay) {
    notice?.hide();
    return;
  }
  notice ??= createRefreshNotice(() => reload(false));
  notice.show(next === "warn");
}

/** `auto`: not asked for by the player, so it has to be safe, and happens once for each build. */
async function reload(auto: boolean): Promise<void> {
  if (reloading || !pending) return;
  const { build } = pending;
  reloading = true;
  // Look at the page we would get. Offline there is none, and a cache may still have the old one,
  // whose files can be gone by now.
  const isNew = (await read(location.href, "no-cache"))?.includes(`content="${build}"`) === true;
  // The player may have started something while we asked.
  if (!isNew || (auto && decide(Date.now(), pending).next !== "reload")) {
    reloading = false;
    if (!isNew) retryAt = Date.now() + RETRY_MS;
    return;
  }
  if (!rememberTried(build, tabStorage) && auto) {
    reloading = false;
    pending.tried = true;
    return;
  }
  if (place === "room") placeOptions.comeBack?.prepare();
  location.reload();
}

function start(): void {
  if (started) return;
  started = true;
  current = document.querySelector<HTMLMetaElement>('meta[name="nspace-build"]')?.content ?? null;
  if (!current) return; // The dev server.
  watchDrafts();
  if (document.hidden) hiddenSince = Date.now();
  const back = (): void => {
    if (!document.hidden && Date.now() - lastCheckAt >= FOCUS_THROTTLE_MS) void check();
  };
  document.addEventListener("visibilitychange", () => {
    hiddenSince = document.hidden ? Date.now() : null;
    back();
  });
  window.addEventListener("focus", back);
  window.addEventListener("vite:preloadError", () => void reportMissingChunk());
  const again = (): void => {
    // Between 8 and 12 minutes, so that open pages spread out.
    setTimeout(() => {
      if (Date.now() - lastCheckAt >= FOCUS_THROTTLE_MS) void check();
      again();
    }, CHECK_EVERY_MS * (0.8 + Math.random() * 0.4));
  };
  again();
  void check();
}

/** Tell where the player is. The first call starts the checks; it never delays anything. */
export function setRefreshPlace(next: RefreshPlace, options: RefreshPlaceOptions = {}): void {
  place = next;
  placeOptions = options;
  if (!started) start();
  else if (current && next === "menu") void check();
}

/** The screen changes anyway: a good time to reload. */
export function refreshMoment(kind: "roomChange" | "reconnect"): void {
  if (!current) return;
  if (kind === "roomChange") {
    momentUntil = Date.now() + MOMENT_MS;
    step();
    return;
  }
  setTimeout(() => {
    momentUntil = Date.now() + MOMENT_MS;
    void check();
  }, Math.random() * RECONNECT_SPREAD_MS);
}

/**
 * A part of the page that is loaded on demand could not be fetched. After a release the old files
 * are gone, so look for a newer build and move to it by the same rules. Offline, nothing happens.
 *
 * Runs by itself for every `import()` (`vite:preloadError`); call it to learn the reason.
 * @returns true when there is a newer build: trying again will not help, the page is going to reload.
 */
export async function reportMissingChunk(): Promise<boolean> {
  if (!current) return false;
  momentUntil = Date.now() + MOMENT_MS;
  await check();
  return pending !== null;
}
