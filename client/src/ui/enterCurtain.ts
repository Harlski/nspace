import { prefersReducedMotion, type SceneView } from "../game/Game.js";
import type { LoginScene } from "./loginScene.js";

/**
 * From the login screen into the game without a cut. The login screen stays up over the game
 * while that loads; only its card goes. Then, if the player arrives in the room behind the card,
 * the view glides to them and the game takes over in the same spot; the login screen fades
 * straight into any other room.
 */
export type EnterCurtain = {
  isUp: () => boolean;
  /** Whether the room behind the card is the one the player arrives in. */
  shows: (roomId: string) => boolean;
  sky: LoginScene["sky"];
  framed: boolean;
  turn: LoginScene["turn"];
  /** Resolves when the card is gone, so a fast load does not cut its exit short. */
  cardGone: Promise<void>;
  /** Reveal the game. `glideTo`: the game's view, continued over the whole window. */
  lower: (o?: { glideTo?: () => SceneView | null; onFadeStart?: () => void }) => Promise<void>;
  /** Take it away at once. */
  drop: () => void;
};

export const CARD_EXIT_MS = 300;
const GLIDE_MS = 600;
const FADE_MS = 450;
/** Shorter when both pictures are the same and only the game's buttons appear. */
const SAME_ROOM_FADE_MS = 280;
/** Not even that much between two games that draw the same: the face shows its back for no longer. */
const SAME_PICTURE_FADE_MS = 90;

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export function raiseEnterCurtain(o: {
  /** The login screen, or null when the game starts without one. */
  menu: HTMLElement | null;
  scene: LoginScene;
  /** Once it is down. */
  onGone: () => void;
}): EnterCurtain {
  const { scene } = o;
  const calm = prefersReducedMotion();
  const el = document.createElement("div");
  el.className = "enter-curtain";
  let menu = o.menu;
  if (!menu) {
    menu = document.createElement("div");
    menu.className = "main-menu";
    menu.append(scene.el);
    // Nothing covers a room that is there already.
    if (!scene.el.classList.contains("login-scene--on")) menu.append(Object.assign(document.createElement("div"), { className: "main-menu__backdrop" }));
  }
  const top = menu.getBoundingClientRect().top;
  // The card is on its way out: no second press on Enter.
  menu.inert = true;
  el.append(menu);
  document.body.append(el);
  // A login screen taller than the window may have been scrolled.
  if (o.menu) menu.style.marginTop = `${Math.min(0, top)}px`;
  // Styles have to be in place once before they can change smoothly.
  void el.offsetWidth;
  menu.classList.add("main-menu--entering");

  let up = true;
  let lowering: Promise<void> | null = null;

  function drop(): void {
    if (!up) return;
    up = false;
    el.remove();
    scene.dispose();
    o.onGone();
  }

  return {
    isUp: () => up,
    shows: (roomId) => up && scene.shows(roomId),
    get sky() {
      return scene.sky;
    },
    framed: scene.framed === true,
    turn: scene.turn,
    cardGone: wait(calm || !o.menu ? 0 : CARD_EXIT_MS),
    lower(l) {
      if (!up) return Promise.resolve();
      return (lowering ??= (async () => {
        if (l?.glideTo) await scene.glideTo(l.glideTo, GLIDE_MS);
        l?.onFadeStart?.();
        const ms = calm ? 200 : l?.glideTo && scene.turn ? SAME_PICTURE_FADE_MS : l?.glideTo ? SAME_ROOM_FADE_MS : FADE_MS;
        el.style.transitionDuration = `${ms}ms`;
        el.classList.add("enter-curtain--down");
        await wait(ms);
        drop();
      })());
    },
    drop,
  };
}
