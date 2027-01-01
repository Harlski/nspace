/**
 * Big Bounce inside a post on X. The game is the one of `addons/`, in the same closed frame as in Space. It begins in the usual way to play, and there is no end: after a fall the next run begins,
 * so what the others have at the end is beside the game here, while there is nothing to lose.
 */
import "../connected/shared.css";
import { getSharedTranslator, t } from "@nspace/i18n";
import manifest from "../../../addons/big-bounce/addon.json";
import { heightText } from "../../../server/src/communityGames/heights.js";
import type { Dare } from "../../../server/src/hall/postLink.js";
import { GameFrame, faceBitmap, limitFrames, type Inset } from "../communityGames/frame.js";
import { localized } from "../communityGames/types.js";
import { el } from "../connected/coursesDom.js";
import { identiconDataUrl } from "../game/identiconTexture.js";
import { BounceSolo, RIVAL } from "./bounceSolo.js";
import { challengeHref, outside } from "./links.js";
import { newSeed } from "./solo.js";
import { SoundButton } from "./speaker.js";
import "./post.css";

const LOUD = 0.7;
/** With less of it on screen, nobody looks at it any more. */
const SEEN = 0.35;
const TICK_MS = 200;
/** From ten meters on they know how it goes, and have something to show. */
const WORTH = 100;
/** Two pictures of the game, so that it is there before the cover goes. */
const DRAWN_MS = 60;

export async function bounce(dare: Dare | null): Promise<void> {
  const locale = getSharedTranslator().getLocale();
  const strings: Record<string, string> = { ...manifest.strings.en, ...localized<Record<string, string>>(manifest.strings, locale), alone: "" };
  const title = strings.title!;
  document.title = `${title} | Nimiq Space`;
  const text = (points: number): string => heightText(points, locale, t("games.lightYears"));

  const me = `post-${newSeed()}`;
  const face = await identiconDataUrl(me);
  const faces: Record<string, Promise<ImageBitmap>> = { [me]: faceBitmap(face) };
  if (dare) faces[RIVAL] = identiconDataUrl(`post-${dare.seed}`).then(faceBitmap);

  /* ---------------- what stands over the game ---------------- */

  const root = el("section", "post-bounce");
  root.setAttribute("aria-label", title);
  const picture = Object.assign(el("img", ""), { src: face, alt: "" });
  const points = el("b", "", "");
  const best = el("p", "post-best", picture, points);
  const goal = el("p", "post-goal", dare && t("post.toBeat", { points: text(dare.points) }));
  goal.hidden = !dare;
  const challenge = outside("", "cw-btn", t("post.dare"));
  const ways = el("div", "post-ways is-away", outside("/", "cw-btn", t("guest.gateway")), challenge);
  const top = el("div", "post-top", best, goal, ways);
  const sound = new SoundButton(() => {
    frame.resize();
    focus();
  });
  root.append(top, sound.el);

  /* ---------------- the game ---------------- */

  const solo = new BounceSolo(me, dare?.seed ?? newSeed(), dare, () => performance.now(), t("post.dare"), {
    state: (s) => {
      frame.place(s);
      draw();
    },
    news: (n) => {
      frame.news(n);
      draw();
    },
  });
  /** They were in the game, and press something else now. It goes on without a sound. */
  let elsewhere = false;
  let here = false;
  const inset = (): Inset => {
    const [all, left, right] = [root, best, sound.el].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
    // A phone on its side: all of the height is for the game.
    if (all.height <= 480 && all.width >= 560) return { top: 0, right: all.right - right.left, bottom: 0, left: left.right };
    return { top: right.bottom, right: 0, bottom: 0, left: 0 };
  };
  const frame = new GameFrame({
    src: `/addons/${manifest.id}/${manifest.version}/${manifest.frontend}`,
    title,
    open: { me: "p1", lang: locale, strings },
    maxHeight: () => 0,
    world: () => ({ inset: inset(), volume: sound.on && !elsewhere ? LOUD : 0 }),
    face: (address) => faces[address]!,
    onReady: () => void show(),
    onCall: (fn, args) => solo.call(fn, args),
    onBroken: () => root.replaceChildren(outside("/", "post-failed", "Nimiq Space")),
  });
  const focus = (): void => frame.el.focus({ preventScroll: true });
  limitFrames();
  root.prepend(frame.el);
  document.getElementById("app")!.append(root);
  frame.place(solo.state());
  draw();

  async function show(): Promise<void> {
    await Promise.allSettled(Object.values(faces));
    await new Promise((go) => setTimeout(go, DRAWN_MS));
    // They fall onto the cloth while the picture fades.
    frame.view(true);
    document.getElementById("post-cover")?.classList.add("is-gone");
    focus();
  }

  function draw(): void {
    const mine = solo.best[solo.way];
    points.textContent = text(mine);
    best.classList.toggle("is-away", mine === 0);
    best.setAttribute("aria-label", t("games.best", { points: text(mine) }));
    if (dare && solo.beaten && !goal.classList.contains("is-done")) {
      goal.classList.add("is-done");
      goal.textContent = t("post.beaten", { points: text(dare.points) });
    }
    const offers = mine >= WORTH && solo.low;
    ways.classList.toggle("is-away", !offers);
    ways.inert = !offers;
    if (offers) challenge.href = challengeHref(t("post.saysHigh", { height: text(mine), game: title }), "big-bounce", { seed: solo.seed, points: mine, ...(solo.way === "infinite" ? { infinite: true as const } : {}) });
  }

  /* ---------------- whether somebody is there ---------------- */

  new IntersectionObserver(([e]) => e && solo.look(e.intersectionRatio >= SEEN), { threshold: [0, SEEN, 1] }).observe(root);
  // A press in the game cannot be heard out here, but the page has the focus then.
  setInterval(() => {
    solo.tick();
    const was = here;
    here = document.hasFocus();
    if (elsewhere === (!here && (was || elsewhere))) return;
    elsewhere = !here;
    frame.resize();
  }, TICK_MS);
  addEventListener("resize", () => frame.resize());
  // A key that came here while the game should have had it.
  addEventListener("keydown", (e) => e.target === document.body && focus());
}
