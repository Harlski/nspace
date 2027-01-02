/**
 * Big Bounce among the first games: the game of `addons/` in its closed frame, in this page alone (`post/bounceSolo.ts`).
 * It is the same jump behind the card and when they take over, so nothing begins anew. There is no end to it: after
 * a few levels or a fall from high up, another game is there in the corner, and the way out shows how high they got.
 */
import { getSharedTranslator, t } from "@nspace/i18n";
import manifest from "../../../addons/big-bounce/addon.json";
import { heightText } from "../../../server/src/communityGames/heights.js";
import { land, peak, type Jump } from "../../../server/src/communityGames/kinds/bounceRules.js";
import { GameFrame, faceBitmap, frameOrigins, limitFrames, type Inset } from "../communityGames/frame.js";
import { localized, type PlaceMark } from "../communityGames/types.js";
import { button, el } from "../connected/coursesDom.js";
import { Ear, rung } from "../connected/worlds/ear.js";
import { WorldOver } from "../connected/worlds/shell.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { BounceSolo } from "../post/bounceSolo.js";
import { newSeed } from "../post/solo.js";
import { seeded } from "../../../server/src/hall/random.js";
import { postSeed } from "../../../server/src/hall/postLink.js";
import { CLOSE_ICON } from "../ui/window.js";
import { guestBests } from "./bests.js";
import { Gifts } from "./gifts.js";
import { hatPicture, wears, type Hat } from "./hats.js";
import { Levels } from "./levels.js";
import { ROBOT, Robot, robotFace } from "./robot.js";
import { dressPosters } from "./posters.js";
import type { Table, TableHost } from "./table.js";

const LOUD = 0.7;
/** How a hat is called where there are only addresses. */
const HAT = "hat:";
const TICK_MS = 200;
/** From ten meters on, or from this level, they know how it goes, and may want to see something else. */
const WORTH = 100;
const KNOWN_LEVEL = 4;
/** More than anybody needs to know how it goes: nobody is told what to press while nobody can. */
const KNOWS = 1e4;
/** The picture makes room for the card, and then has the window. */
const WIDENS_MS = 450;
/** Behind the card they do not get higher than what is free there. */
const HIGH_V = 15.5;
/** What stands at the upper edge. */
const EDGE = 52;
/** The game keeps a strip of ground below the cloth, and air above the highest jump. Behind the card there is no height to spare for it. */
const groundOf = (): number => (innerHeight > innerWidth ? Math.min(150, Math.max(90, innerHeight * 0.17)) : 0);
const AIR = 66;
/** The other games are beside it in a wide window (`.first-beside` in `firstGame.css`). */
const WIDE = matchMedia("(min-width: 1100px) and (min-height: 560px)");
const BESIDE = 152;

export async function bounceTable(host: TableHost, behind: boolean): Promise<Table | null> {
  const locale = getSharedTranslator().getLocale();
  const strings: Record<string, string> = { ...manifest.strings.en, ...localized<Record<string, string>>(manifest.strings, locale), alone: "" };
  const text = (points: number): string => heightText(points, locale, t("games.lightYears"));
  const face = await identiconDataUrl(host.me);
  const picture = await faceBitmap(face).catch(() => null);
  if (!picture || !host.parent.isConnected) return null;

  let plays = false;
  let startedAt = 0;
  let drawn = false;
  let broken = false;
  let before = guestBests()["big-bounce"] ?? 0;

  const root = el("section", "cww first-bounce");
  root.dataset.game = "big-bounce";
  const ear = new Ear(host.sound);
  const levels = new Levels(
    () => hangs(),
    (n) => {
      ear.chord({ g: 0.07 });
      ear.bell(rung(n % 8), { g: 0.12, in: 120 });
      draw();
    },
  );
  const gifts = new Gifts(
    () => hangs(),
    (hat) => {
      ear.bell(rung(4), { g: 0.14 });
      ear.bell(rung(6), { g: 0.14, in: 110 });
      ear.bell(rung(8), { g: 0.14, in: 220 });
      solo.hat = HAT + hat;
      frame.news({ gameId: "post", people: solo.state().people });
      dressPosters();
    },
  );
  /** What there is to get in the sky now. */
  const marks = (): PlaceMark[] => [...levels.marks(), ...gifts.marks()];
  const hangs = (): void => frame.news({ gameId: "post", marks: marks() });
  const points = el("b");
  const best = el("p", "first-bounce__best", Object.assign(el("img"), { src: face, alt: "" }), points, levels.bar, levels.next, gifts.found.count);
  const exit = button("leave", "cww-exit", null, () => end());
  exit.innerHTML = CLOSE_ICON;
  exit.setAttribute("aria-label", t("hall.leave"));
  const corner = el("div", "first-bounce__corner");
  // The sky behind it has nothing to show first.
  const over = new WorldOver(() => ({ ms: 1e5, full: 0 }), () => {});
  best.hidden = exit.hidden = true;

  const seed = newSeed();
  /** How high they get now, for whoever jumps beside them. */
  let high = 0;
  const robot = Object.assign(new Robot(seeded(postSeed("big-bounce", `${seed}r`)).next, () => high), ROBOT);
  const solo = new BounceSolo(host.me, seed, null, () => performance.now(), "", {
    state: () => place(),
    news: (n) => {
      frame.news(n);
      draw();
    },
  }, robot);
  const had = wears();
  if (had) solo.hat = HAT + had;
  const inset = (): Inset => {
    const all: Inset = { top: EDGE, right: WIDE.matches ? BESIDE : 0, bottom: 0, left: 0 };
    const k = plays ? Math.min(1, (performance.now() - startedAt) / WIDENS_MS) : 0;
    if (k >= 1) return all;
    const { top, right, bottom, left } = host.free();
    const ground = groundOf();
    const free = { top: ground ? top - AIR : top, right, bottom: ground ? bottom - ground + 6 : bottom, left };
    const soft = k * k * (3 - 2 * k);
    const at = (side: keyof Inset): number => Math.round(free[side] + (all[side] - free[side]) * soft);
    return { top: at("top"), right: at("right"), bottom: at("bottom"), left: at("left") };
  };
  limitFrames(frameOrigins());
  const frame = new GameFrame({
    src: `/addons/${manifest.id}/${manifest.version}/${manifest.frontend}`,
    title: strings.title!,
    open: { me: "p1", lang: locale, strings },
    maxHeight: () => 0,
    world: () => ({ inset: inset(), volume: plays && host.sound() ? LOUD : 0 }),
    face: (address) => (address.startsWith(HAT) ? createImageBitmap(hatPicture(address.slice(HAT.length) as Hat)) : address === ROBOT.address ? createImageBitmap(robotFace()) : Promise.resolve(picture)),
    onReady: () => {
      frame.view(true);
      // Two pictures, so that it is there before it comes up.
      setTimeout(() => (drawn = true), 60);
    },
    onBack: () => end(),
    onCall: (fn, args) => solo.call(fn, plays ? args : alone(fn, args)),
    onBroken: () => {
      broken = true;
      if (plays) host.leave();
    },
  });
  /** What they need to be told depends on how high they ever got. */
  function place(): void {
    // The other way to play it is for whoever comes back.
    const { modes: _, ...s } = solo.state();
    frame.place(plays ? { ...s, marks: marks() } : { ...s, best: { ...s.best, ever: KNOWS } });
  }
  root.append(frame.el, best, exit, corner, levels.pop, gifts.found.pop, over.root);
  root.classList.toggle("is-behind", behind);
  host.parent.append(root);
  place();

  /** Nobody presses anything behind the card. So that they get a little higher there, each landing counts as one after a turn. */
  function alone(fn: string, args: unknown): unknown {
    const me = (solo.state().game as { people: Array<Jump> }).people[0];
    if (fn !== "bounce.land" || !me || me.v > HIGH_V) return args;
    const held = [120, 120 + ((360 - me.from) / (430 + 17 * Math.max(0, me.v - 11))) * 1000].map(Math.round);
    return land(me, held, 0, false).how === "crash" ? args : { ...(args as object), held };
  }
  function draw(): void {
    const mine = solo.best[solo.way];
    const { now, people } = solo.state().game as { now: number; people: Array<{ n: number; at: number; v: number; rests: boolean }> };
    high = people[0] && !people[0].rests ? peak(people[0].v) : 0;
    if (plays && people[0]) {
      levels.flies(people[0], now);
      gifts.flies(people[0], now);
    }
    points.textContent = text(mine);
    best.hidden = !plays || over.open;
    if (!plays || corner.firstChild || !(levels.done >= KNOWN_LEVEL || (mine >= WORTH && solo.low))) return;
    const one = host.other();
    if (one) corner.append(one);
  }
  const focus = (): void => frame.el.focus({ preventScroll: true });
  function end(): void {
    if (!plays || over.open) return;
    const mine = solo.best[solo.way];
    if (!mine) return host.leave();
    solo.look(false);
    exit.hidden = best.hidden = corner.hidden = true;
    const record = before > 0 && mine > before;
    const facts = [record && t("hall.over.record"), levels.done && t("guest.level", { n: levels.done })].filter((f): f is string => !!f);
    levels.clear();
    gifts.clear();
    host.ended(mine, { together: false, rows: [], trail: [], dropped: false, record, honour: record ? 1 : 0, title: text(mine), facts, said: [text(mine), ...facts].join(". ") });
    before = Math.max(before, mine);
  }

  const timer = setInterval(() => solo.tick(), TICK_MS);
  const resize = (): void => frame.resize();
  const key = (e: KeyboardEvent): void => {
    // A key that came here while the game should have had it.
    if (plays && !over.open && e.target === document.body) focus();
  };
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", key);

  return {
    id: "big-bounce",
    root,
    over,
    start() {
      over.leave();
      if (!plays) startedAt = performance.now();
      plays = true;
      solo.best[solo.way] = 0;
      levels.clear();
      gifts.clear();
      root.classList.remove("is-behind");
      exit.hidden = corner.hidden = false;
      solo.look(true);
      place();
      draw();
      focus();
    },
    frame() {
      if (broken && !plays) return false;
      solo.step();
      if (!plays || performance.now() - startedAt < WIDENS_MS + 100) frame.resize();
      return drawn;
    },
    dispose() {
      levels.clear();
      gifts.clear();
      ear.dispose();
      clearInterval(timer);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", key);
      frame.close();
      root.remove();
    },
  };
}
