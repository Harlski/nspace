/**
 * A game of the hall inside a post on X: its rules run here (`solo.ts`), and it looks as it does in the hall. It
 * waits for the first press, and that press counts already.
 */
import "../connected/shared.css";
import "../connected/hall.css";
import { t } from "@nspace/i18n";
import { postSeed, type Dare, type HallPostGameId } from "../../../server/src/hall/postLink.js";
import { button, el } from "../connected/coursesDom.js";
import { endingOf, type Ending } from "../connected/hallOver.js";
import type { HallRun } from "../connected/hallTypes.js";
import { KEYS } from "../connected/worlds/steer.js";
import { WorldShell } from "../connected/worlds/shell.js";
import { GAMES } from "./games.js";
import { challengeHref, outside } from "./links.js";
import { Solo, newSeed } from "./solo.js";
import { Speaker } from "./speaker.js";
import "./post.css";

/** Longer between two pictures is a pause, and no part of the game. */
const STEP_MS = 100;
/** With less of it on screen, nobody looks at it any more. */
const SEEN = 0.35;
/** With the first click the keys are theirs, and for so long it says so. */
const KEYS_MS = 4500;
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/></svg>';

export async function play(id: HallPostGameId, dare: Dare | null): Promise<void> {
  const { rules, world, moves, patient } = GAMES[id];
  const worldIs = world();
  const maker = await rules();
  document.title = `${t(`hall.game.${id}`)} | Nimiq Space`;

  const me = `post-${newSeed()}`;
  const solo = new Solo(id, maker, me, dare?.points);
  const speaker = new Speaker();
  let clock = 0;
  let seed = "";
  let held = false;
  let info: { isOpen: boolean; toggle(): void } | null = null;
  const shell = new WorldShell(id, () => worldIs, {
    parent: document.getElementById("app")!,
    play: {
      act: (msg) => solo.act(msg, clock), leave: () => {}, desk: speaker.desk, info: () => void explain(),
      waits: () => {
        const low = innerHeight < 420;
        return solo.waits ? { top: (low ? 92 : 112) + (dare ? 34 : 0), right: 12, bottom: !moves ? 18 : low ? 46 : 62, left: 12 } : null;
      },
      ...(dare && { beaten: () => t("post.beaten", { points: dare.points.toLocaleString() }) }),
    },
  });
  shell.root.append(speaker.button);

  /* ---------------- what stands over the game ---------------- */

  const touch = matchMedia("(pointer: coarse)").matches;
  /** In a post the keys are only ours after the first click, so before that nobody is told about them. */
  const hint = el("p", "post-hint");
  hint.hidden = !moves;
  const keys = (): void => hint.replaceChildren(el("span", "cwx-keys", ...["W", "A", "S", "D"].map((k) => el("kbd", "", k))), el("span", "", t(`hall.how.${moves}.keys`)));
  if (touch) hint.textContent = moves && t(`hall.how.${moves}.touch`);
  else if (window.top === window) keys();
  else hint.textContent = moves && t(`post.click.${moves}`);
  const goal = el("p", "post-goal", dare && t("post.toBeat", { points: dare.points.toLocaleString() }));
  goal.hidden = !dare;
  /** Over all of the game: a press on it is no move. */
  const gate = button("gate", "post-gate", null, () => {});
  gate.innerHTML = PLAY;
  gate.setAttribute("aria-label", t("guest.play"));
  gate.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    goOn();
  });
  gate.addEventListener("click", () => goOn());
  gate.hidden = !!moves;
  shell.root.append(hint, goal, gate);

  function goOn(): void {
    gate.hidden = true;
    gate.classList.remove("is-held");
    held = false;
    speaker.hold(false);
    if (solo.waits) begin();
  }
  /** It scrolled away, or they do something else. It goes on when they press it. */
  function hold(): void {
    if (held || patient || !solo.goes) return;
    held = true;
    gate.hidden = false;
    gate.classList.add("is-held");
    speaker.hold(true);
  }

  function begin(byMouse = false): void {
    solo.go(clock);
    if (!byMouse || !moves) return hint.classList.add("is-gone");
    keys();
    hint.classList.add("is-calm");
    window.setTimeout(() => hint.classList.add("is-gone"), KEYS_MS);
  }
  function start(waits: boolean): void {
    // The same layout again for whoever has points to beat on it.
    seed = dare?.seed ?? newSeed();
    shell.over.leave();
    solo.start(postSeed(id, seed), clock, waits);
  }

  async function explain(): Promise<void> {
    if (!info) {
      const { HowTo } = await import("./howTo.js");
      info = new HowTo(shell.root, id, me);
    }
    info.toggle();
  }

  /* ---------------- the end ---------------- */

  function ended(run: HallRun): void {
    const points = run.results?.rows[0]?.points ?? 0;
    shell.over.show(endingFor(run, points));
    const post = points > 0 && challengeHref(t("post.says", { points, game: t(`hall.game.${id}`) }), id, { seed, points });
    const again = button("again", "cw-btn cw-btn--primary", t("hall.again"), () => start(false));
    shell.over.below(el("div", "cwx-buttons", outside("/", "cw-btn post-space", t("guest.gateway")), post && outside(post, "cw-btn", t("post.dare")), again));
    if (!touch) again.focus({ preventScroll: true });
  }
  function endingFor(run: HallRun, points: number): Ending {
    const end = endingOf(run);
    if (!dare) return end;
    const beaten = points > dare.points;
    return { ...end, honour: beaten ? 1 : end.honour, facts: [t(beaten ? "post.beaten" : "post.toBeat", { points: dare.points.toLocaleString() }), ...end.facts.filter((f) => f !== t("hall.over.record"))] };
  }

  /* ---------------- the clock ---------------- */

  // The first press begins it. The game hears the same press, and does what it says.
  shell.root.addEventListener("pointerdown", (e) => {
    if (e.target instanceof HTMLCanvasElement && solo.waits) begin(e.pointerType === "mouse");
  }, true);
  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || info?.isOpen || e.repeat) return;
    const isKey = e.code in KEYS || e.code === "Space" || e.code === "Enter";
    if (!gate.hidden && isKey) {
      e.preventDefault();
      return goOn();
    }
    if (solo.waits && isKey) begin();
  }, true);
  window.addEventListener("blur", hold);
  document.addEventListener("visibilitychange", () => document.hidden && hold());
  new IntersectionObserver(([e]) => e && e.intersectionRatio < SEEN && hold(), { threshold: [0, SEEN, 1] }).observe(shell.root);

  let last = performance.now();
  const cover = document.getElementById("post-cover");
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    if (!held && !info?.isOpen) clock += Math.min(STEP_MS, Math.max(0, now - last));
    last = now;
    const run = solo.tick(clock);
    if (run) {
      shell.update(run, clock);
      goal.classList.toggle("is-done", !!dare && (run.players[0]?.points ?? 0) > dare.points);
      if (run.phase === "over") ended(run);
    }
    if (shell.frame(clock) && cover && !cover.classList.contains("is-gone")) cover.classList.add("is-gone");
  };
  start(true);
  requestAnimationFrame(frame);
  // For the keys. They have just pressed the picture, so this is where they are.
  window.focus();
}
