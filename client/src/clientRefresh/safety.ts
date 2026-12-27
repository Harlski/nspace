/**
 * Is the player in the middle of something that a reload would spoil? The only place that answers
 * it: flows hold a reload off, the game registers a guard, and unsent text and open windows are
 * noticed here. Anything unclear counts as yes.
 */
import { ENGAGED_STALE_MS } from "./decide.js";

/** Never reload during these, however long they take. */
export type ReloadHold =
  | "payment"
  | "signing"
  | "login"
  | "draft"
  /** A match, a tag round, or a call for one. */
  | "game"
  /** A Play Space may close when its host leaves, and a guest cannot come back. */
  | "playSpace"
  | "mining"
  | "roomChange"
  /** The server is away, as during a release: a reload could not bring the player back yet. */
  | "disconnected"
  | "unknown";

const held = new Map<symbol, ReloadHold>();

/** Hold off reloads until the returned function is called. */
export function holdReload(why: ReloadHold): () => void {
  const key = Symbol(why);
  held.set(key, why);
  return () => void held.delete(key);
}

export async function holdReloadWhile<T>(why: ReloadHold, work: () => Promise<T>): Promise<T> {
  const release = holdReload(why);
  try {
    return await work();
  } finally {
    release();
  }
}

/** `"engaged"`: busy only for as long as the player keeps doing something, like building. */
export type ReloadGuard = () => ReloadHold | "engaged" | null;
const guards = new Set<ReloadGuard>();

/** Ask `guard` before each reload. Returns the way to stop asking. */
export function addReloadGuard(guard: ReloadGuard): () => void {
  guards.add(guard);
  return () => void guards.delete(guard);
}

/** Text fields the player has typed in, with the time of the last key. */
const typedIn = new Map<HTMLElement, number>();
const TEXT_TYPES = new Set(["text", "search", "url", "tel", "email", "password", "number"]);

function textOf(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement) return el.value;
  if (el instanceof HTMLInputElement) return TEXT_TYPES.has(el.type) ? el.value : "";
  return el.contentEditable === "true" ? (el.textContent ?? "") : "";
}

function isShown(el: Element): boolean {
  if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  return el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
}

let watching = false;
/** Start noticing unsent text, whichever form it is typed in. */
export function watchDrafts(): void {
  if (watching) return;
  watching = true;
  document.addEventListener(
    "input",
    (e) => {
      if (e.target instanceof HTMLElement) typedIn.set(e.target, Date.now());
    },
    { capture: true, passive: true }
  );
}

/**
 * A field counts while it is on screen with text in it. One that is put away counts a while
 * longer: many forms keep their text after it was saved.
 */
function hasDraft(now: number): boolean {
  let draft = false;
  for (const [el, at] of typedIn) {
    if (!el.isConnected || !textOf(el).trim()) typedIn.delete(el);
    else if (isShown(el) || now - at < ENGAGED_STALE_MS) draft = true;
  }
  return draft;
}

/** The "Disconnected" window is not something the player is doing. */
const WINDOWS = ':is([role="dialog"], [role="alertdialog"]):not(.hud-disconnect-modal__dialog)';

export type ReloadSafety = { holds: ReloadHold[]; engaged: boolean };

export function reloadSafety(now = Date.now()): ReloadSafety {
  const holds = [...held.values()];
  let engaged = false;
  try {
    for (const guard of guards) {
      const why = guard();
      if (why === "engaged") engaged = true;
      else if (why) holds.push(why);
    }
    if (hasDraft(now)) holds.push("draft");
    engaged ||= [...document.querySelectorAll(WINDOWS)].some(isShown);
  } catch {
    holds.push("unknown");
  }
  return { holds, engaged };
}
