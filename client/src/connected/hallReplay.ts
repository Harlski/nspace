/**
 * A game of the hall as it went, to be looked at by anybody: one of the best alone, on a day that is over, or with
 * others. The game itself draws it, from what its players were told, with the same code as session replay
 * (`replay/rooms/hall.ts`). It lies over everything else, and is loaded when somebody asks for it.
 */
import { t } from "@nspace/i18n";
import { HallPart } from "../replay/rooms/hall.js";
import type { Change } from "../replay/api.js";
import { keyOf } from "../replay/people.js";
import { hallStates } from "../replay/rooms/hallStates.js";
import type { Eye } from "../replay/rooms/part.js";
import { CLOSE_ICON, layerOpened } from "../ui/window.js";
import { replayLink } from "../invite/replayLink.js";
import { button, el, icon } from "./coursesDom.js";
import { dayText } from "./hallDay.js";
import { faceOf } from "./hallFaces.js";
import { ReplayFloor, walksOf } from "./hallReplayFloor.js";
import { shareLink } from "./hallShare.js";
import type { HallReplay, HallResultRow, HallSound } from "./hallTypes.js";
import { DEFAULT_SOUND_SETTINGS, getSoundSettings, setSoundChannel } from "../sound/settings.js";
import { countsRooms, worthText } from "./hallWorth.js";

/** It begins a moment before they do. */
const BEFORE_MS = 1200;
/** The end of it is there for so long. */
const AFTER_MS = 5000;
const SPEEDS = [1, 2, 4] as const;
const SKIP_MS = 5000;
const SAYS_MS = 3500;
/** Where the bar of the game stands on a phone held sideways (`hall.css`). */
const BESIDE = 190;

const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.500h4.200v15H6zM13.800 4.500H18v15h-4.200z" fill="currentColor"/></svg>';
const AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.300-5.200M7 3v4.200h4.200" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 19V5L7.500 9.500z" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"><path class="is-loud" d="M15.500 9a4.300 4.300 0 0 1 0 6M18 6.300a8 8 0 0 1 0 11.400"/><path class="is-mute" d="m16 9.500 5 5m0-5-5 5"/></g></svg>';

const clock = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** The lines of a recording. Rejects where the browser cannot read them. */
export async function unpackTape(tape: string): Promise<Change[]> {
  const packed = Uint8Array.from(atob(tape), (c) => c.charCodeAt(0));
  const text = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  return JSON.parse(text) as Change[];
}

/**
 * `shared`: somebody has the link to it now. `play`: they came with such a link and are not in Space yet. At its end
 * there is a way in, and it stays on screen until that has something to show. `sound`: it is heard as they heard it.
 */
export type ReplayOptions = { shared?: () => void; play?: () => Promise<void>; sound?: HallSound };

export async function showReplay(parent: HTMLElement, said: HallReplay, closed: () => void, { shared, play, sound }: ReplayOptions = {}): Promise<{ close(): void }> {
  const lines = await unpackTape(said.tape);
  const { states } = hallStates(lines);
  const last = states.at(-1);
  if (!last) throw new Error("no game in it");
  const names = new Map(Object.entries(said.names).map(([a, name]) => [keyOf(a), name]));
  const from = Math.max(states[0]!.at, (states.find((s) => s.run.phase === "go")?.at ?? 0) - BEFORE_MS);
  const until = last.at + AFTER_MS;
  const nameOf = (address: string): string => names.get(keyOf(address)) ?? "";

  const root = el("section", "cwx-replay");
  root.dataset.game = said.game;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", t("hall.replay"));
  const stage = el("div", "cwx-replay__stage");
  stage.inert = true;
  const walks = walksOf(lines);
  const picture = new HallPart(null, stage, said.game === "color-call" ? (ear) => new ReplayFloor(stage, walks, room, ear) : undefined, sound);
  function room(): { top: number; left: number; right: number; bottom: number } {
    const top = picture.field()?.insets.top ?? 60;
    return document.documentElement.classList.contains("nspace-mobile-landscape") ? { top: 8, left: BESIDE, right: 56, bottom: 8 } : { top, left: 8, right: 8, bottom: 12 };
  }

  let at = from;
  let plays = true;
  let speed: (typeof SPEEDS)[number] = 1;
  /** The picture is that of `at`. */
  let still = false;
  /** Best first. */
  const rows: readonly HallResultRow[] = last.run.results?.rows ?? [];
  const eye: Eye = { subject: rows[0]?.address ?? last.run.players[0]?.address ?? "", nameOf, wildsZone: 0 };

  const who = el("div", "cwx-replay__who");
  const tellWho = (): void => {
    const row = rows.find((r) => r.address === eye.subject);
    const worth = row ? (countsRooms(said.game, said.mode) ? worthText(row) : t("hall.points", { points: row.points.toLocaleString() })) : "";
    who.replaceChildren(...(rows.length > 1 ? [] : [faceOf(eye.subject)]), el("span", "", el("strong", "", nameOf(eye.subject)), el("span", "", [play && t(`hall.game.${said.game}`), worth, said.day && dayText(said.day)].filter(Boolean).join(" · "))));
  };
  const eyes = el("div", "cwx-replay__eyes");
  eyes.setAttribute("role", "radiogroup");
  eyes.setAttribute("aria-label", t("hall.replay.whose"));
  eyes.hidden = rows.length < 2;
  if (!eyes.hidden) {
    eyes.append(...rows.map((r) => {
      const b = button(`eye-${r.address}`, "cwx-replay__eye", faceOf(r.address), () => {
        eye.subject = r.address;
        picture.skips();
        still = false;
        tellEyes();
      });
      b.setAttribute("role", "radio");
      b.setAttribute("aria-label", nameOf(r.address));
      b.title = nameOf(r.address);
      return b;
    }));
  }
  const tellEyes = (): void => {
    rows.forEach((r, i) => eyes.children[i]?.setAttribute("aria-checked", String(r.address === eye.subject)));
    tellWho();
  };
  tellEyes();

  const go = button("go", "cwx-replay__go", null, () => toggle());
  const bar = el("input", "cwx-replay__bar");
  Object.assign(bar, { type: "range", min: "0", max: String(until - from), step: "50" });
  bar.setAttribute("aria-label", t("hall.replay.when"));
  bar.addEventListener("input", () => seek(from + Number(bar.value)));
  const time = el("span", "cwx-replay__time");
  const fast = button("fast", "cwx-replay__fast", "1×", () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
    fast.textContent = `${speed}×`;
  });
  fast.setAttribute("aria-label", t("hall.replay.speed"));
  const says = el("p", "cwx-replay__says");
  says.setAttribute("role", "status");
  says.hidden = true;
  let saysUntil = 0;
  const say = (text: string): void => {
    says.textContent = text;
    says.hidden = false;
    window.clearTimeout(saysUntil);
    saysUntil = window.setTimeout(() => (says.hidden = true), SAYS_MS);
  };
  const share = button("share-replay", "cwx-replay__fast cwx-replay__share", icon("share"), () => {
    shared?.();
    void shareLink(`${t(`hall.game.${said.game}`)} · ${nameOf(eye.subject)}`, replayLink(said.code), t("hall.replay.shared"), say);
  });
  share.setAttribute("aria-label", t("hall.replay.share"));
  share.title = t("hall.replay.share");
  /** What comes after it, for whoever is not in Space yet. */
  const next = play && el("div", "cwx-replay__next",
    button("watch-again", "cwx-replay__once", t("hall.replay.once"), () => toggle()),
    button("play", "cwx-replay__play", t("guest.play"), () => {
      root.classList.add("is-leaving");
      next!.inert = true;
      void play().finally(close);
    }));
  if (next) next.hidden = true;
  const exit = button("close", "cww-exit", null, () => close());
  exit.innerHTML = CLOSE_ICON;
  exit.setAttribute("aria-label", t("hall.replay.close"));
  /** A browser lets nothing be heard before somebody has touched the page: then the first touch is enough. */
  const heard = (): boolean => sound?.desk()?.ctx.state === "running";
  let wasHeard: boolean | null = null;
  const loud = sound && button("sound", "cww-exit cwx-replay__sound", null, () => {
    turnSound(!(wasHeard ?? heard()));
    wasHeard = null;
  });
  if (loud) {
    loud.innerHTML = SPEAKER;
    loud.setAttribute("aria-label", t("sound.title"));
    loud.title = t("sound.title");
    // The same press may have switched it on already.
    loud.addEventListener("pointerdown", () => (wasHeard = loud.getAttribute("aria-pressed") === "true"));
  }
  function turnSound(on: boolean): void {
    setSoundChannel("effects", { on, ...(on && !getSoundSettings().effects.volume ? { volume: DEFAULT_SOUND_SETTINGS.effects.volume } : {}) });
  }
  function tellSound(): void {
    if (!loud) return;
    const on = String(heard());
    if (loud.getAttribute("aria-pressed") !== on) loud.setAttribute("aria-pressed", on);
    const { effects } = getSoundSettings();
    loud.classList.toggle("is-waiting", on === "false" && effects.on && effects.volume > 0);
  }
  root.append(stage, el("div", "cwx-replay__foot", who, eyes, el("div", "cwx-replay__keys", go, bar, time, fast, share)), exit, says);
  if (loud) root.append(loud);
  if (next) root.append(next);

  function toggle(): void {
    const again = at >= until;
    if (again) seek(from);
    plays = again || !plays;
    tell();
  }
  function seek(to: number): void {
    at = Math.max(from, Math.min(until, to));
    still = false;
    picture.skips();
    tell();
  }
  let shown = "";
  function tell(): void {
    picture.hears(plays && at < until, speed);
    const how = at >= until ? "again" : plays ? "pause" : "play";
    if (go.dataset.how !== how) {
      go.dataset.how = how;
      go.innerHTML = { again: AGAIN, pause: PAUSE, play: PLAY }[how];
      go.setAttribute("aria-label", t(`hall.replay.${how}`));
    }
    if (next && next.hidden !== at < until) {
      next.hidden = at < until;
      if (!next.hidden && matchMedia("(pointer: fine)").matches) next.querySelector<HTMLElement>("[data-id=play]")!.focus({ preventScroll: true });
    }
    const text = `${clock(at - from)} / ${clock(until - from)}`;
    if (text !== shown) time.textContent = shown = text;
    bar.value = String(at - from);
    bar.style.setProperty("--at", ((at - from) / (until - from)).toFixed(4));
  }

  /** The whole screen is this now: no key is for what lies below. */
  function keyed(e: KeyboardEvent): void {
    if (e.key === "Escape" || e.key === "Tab" || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopPropagation();
    if (e.type !== "keydown") return;
    const onButton = document.activeElement instanceof HTMLButtonElement && root.contains(document.activeElement);
    if (e.code === "Space" || e.code === "KeyK") {
      if (onButton && e.code === "Space") return;
      e.preventDefault();
      if (!e.repeat) toggle();
    } else if (e.code === "ArrowLeft" || e.code === "ArrowRight") {
      e.preventDefault();
      seek(at + (e.code === "ArrowLeft" ? -SKIP_MS : SKIP_MS));
    } else if (e.code === "KeyM" && sound && !e.repeat) turnSound(!heard());
  }
  window.addEventListener("keydown", keyed, true);
  window.addEventListener("keyup", keyed, true);
  const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => (still = false));
  sizes?.observe(stage);

  let gone = false;
  let before = performance.now();
  let raf = 0;
  const frame = (now: number): void => {
    if (gone) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(100, now - before);
    before = now;
    tellSound();
    // Time waits for a picture that still has to be made.
    if (plays && still && at < until) {
      at = Math.min(until, at + dt * speed);
      still = false;
      if (at >= until) plays = false;
      tell();
    }
    if (still) return;
    picture.draw(at, eye);
    still = picture.ready;
    root.classList.toggle("is-loading", !still);
  };

  const left = layerOpened("hall-replay", () => {
    close();
    return true;
  });
  function close(): void {
    if (gone) return;
    gone = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("keydown", keyed, true);
    window.removeEventListener("keyup", keyed, true);
    sizes?.disconnect();
    window.clearTimeout(saysUntil);
    left();
    picture.dispose();
    root.remove();
    closed();
  }

  parent.append(root);
  picture.clear({ shown: lines });
  tell();
  tellSound();
  // On a phone nothing should look pressed.
  if (matchMedia("(pointer: fine)").matches) go.focus({ preventScroll: true });
  raf = requestAnimationFrame(frame);
  return { close };
}
