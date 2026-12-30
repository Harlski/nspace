/**
 * Signing in without leaving: the room stays on screen, in its frame, while the game starts again for the account. The
 * player's face turns meanwhile (`faceTurn.ts`), and what is new then appears over the same picture. To the way into the
 * game this is the room behind a login card like any other (`ui/enterCurtain.ts`), only that it is the running game
 * itself, without the player's hand on it.
 */
import { prefersReducedMotion, type Game } from "../game/Game.js";
import { mixViews, sameView, type LoginScene } from "../ui/loginScene.js";
import { FaceTurn, drawFaceTurn } from "./faceTurn.js";

const LEAVES_MS = 400;

export function keepRoom(o: {
  game: Game;
  /** What the game is drawn in. It leaves the page of the game with it. */
  host: HTMLElement;
  guest: string;
  /** What lies over the room now, as copies (`copyOf`): it fades out. */
  over: HTMLElement;
  sky: LoginScene["sky"];
  /** Takes the game down for good. */
  end: () => void;
}): LoginScene {
  const { game } = o;
  const room = game.getRoomId();
  // Turned round more than once is still the same view.
  const now = game.sceneView();
  let view = { ...now, yaw: Math.atan2(Math.sin(now.yaw), Math.cos(now.yaw)) };

  const el = document.createElement("div");
  el.className = "login-scene login-scene--on login-scene--framed";
  const frame = document.createElement("div");
  frame.className = "login-scene__frame";
  const fit = (box: DOMRect | undefined): void => {
    if (box?.width) Object.assign(frame.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  };
  fit(o.host.getBoundingClientRect());
  // The game that comes has the same frame, and keeps to the window.
  const resized = (): void => void requestAnimationFrame(() => fit(document.querySelector("#app .letterbox")?.getBoundingClientRect()));
  window.addEventListener("resize", resized);
  frame.append(o.host, o.over);
  el.append(frame);
  game.setSceneView(view);
  const calm = prefersReducedMotion();
  o.over.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEAVES_MS, easing: "ease", fill: "forwards" }).onfinish = () => o.over.remove();

  const turn = calm ? undefined : new FaceTurn();
  const face = turn && drawFaceTurn(game, turn, { who: o.guest, arrives: false });

  let gone = false;
  let last = performance.now();
  let glide: ((nowMs: number) => void) | null = null;
  let raf = requestAnimationFrame(function draw(at) {
    if (gone) return;
    raf = requestAnimationFrame(draw);
    glide?.(at);
    game.tick(Math.min(0.05, Math.max(0, (at - last) / 1000)));
    last = at;
  });

  return {
    el,
    sky: o.sky,
    turn,
    framed: true,
    shows: (id) => !gone && id === room,
    async glideTo(to, ms) {
      const from = view;
      const target = to();
      if (!target || sameView(from, target)) ms = 0;
      const start = performance.now();
      await new Promise<void>((done) => {
        glide = (at) => {
          const t = ms > 0 ? Math.min(1, Math.max(0, at - start) / ms) : 1;
          const there = to();
          if (there) game.setSceneView((view = mixViews(from, there, t * t * (3 - 2 * t))));
          if (t >= 1) done();
        };
        // No frames come while the tab is hidden.
        setTimeout(done, ms + 500);
      });
      if (!turn) return;
      // The other game takes over while nobody sees a face.
      const now = performance.now();
      await new Promise((done) => setTimeout(done, turn.nextBack(now + 60) - now));
      turn.handOver(performance.now());
    },
    dispose() {
      if (gone) return;
      gone = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resized);
      face?.dispose();
      o.end();
      el.remove();
    },
  };
}

/** What a guest has on the screen, as a picture that does nothing: the real one goes with its game. */
export function copyOf(hud: HTMLElement, parts: string): HTMLElement {
  const over = hud.cloneNode(false) as HTMLElement;
  over.inert = true;
  over.setAttribute("aria-hidden", "true");
  for (const part of hud.querySelectorAll<HTMLElement>(parts)) if (part.offsetParent !== null || part.getClientRects().length) over.append(part.cloneNode(true));
  for (const e of [over, ...over.querySelectorAll<HTMLElement>("*")]) {
    e.removeAttribute("id");
    e.style.animation = "none";
  }
  // It stays where it is, whatever the bars of the next game measure.
  const { style } = document.documentElement;
  for (const name of style) if (name.startsWith("--")) over.style.setProperty(name, style.getPropertyValue(name));
  return over;
}
