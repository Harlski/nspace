/**
 * The front page for somebody who has never been here: the Arcade as it is right now, who they are in it, and one
 * button. Nothing about them is kept before they press it, as that is where they say yes to the terms.
 */
import { t } from "@nspace/i18n";
import { identiconDataUrl } from "../game/identiconDataUrl.js";
import { inPost } from "../post/inPost.js";
import type { FirstGame } from "./firstGame.js";
import type { StartGame } from "./gameTiles.js";
import type { Guest } from "./session.js";
import "../ui/front.css";

export type GuestFrontOptions = {
  app: HTMLElement;
  /** Nobody, while there is no place for them: then the button asks again (only in a post on X). */
  you: Guest | null;
  notice?: string;
  /** The game that Play starts, in `host` behind the card. `free`: what the card leaves of the window. Without one, Play leads into the Arcade. */
  first?: (host: HTMLElement, free: () => { top: number; right: number; bottom: number; left: number }) => Promise<FirstGame | null>;
  /** That game is on the screen, and nobody sees the room below it. */
  onFirst?: (covers: boolean) => void;
  /** Rejects with a text for the player. */
  onPlay: () => Promise<void>;
  onSignIn: () => void;
};

export function mountGuestFront(o: GuestFrontOptions): () => void {
  o.app.innerHTML = "";
  const root = document.createElement("div");
  root.className = "main-menu front";
  root.innerHTML = `
    <div class="main-menu__scene-host" aria-hidden="true"></div>
    <div class="main-menu__backdrop" aria-hidden="true"></div>
    <div class="main-menu__content front__content">
      <h1 class="main-menu__title front__title"><span class="main-menu__title-nimiq">NIMIQ</span><span class="main-menu__title-space">SPACE</span></h1>
      <div class="front__card">
        <p class="main-menu__notice" role="status" hidden></p>
        <div class="front__you">
          <img class="front__face" alt="" width="64" height="64" />
          <div class="front__who"><span class="front__lead"></span><strong class="front__name"></strong></div>
        </div>
        <button type="button" class="front__play"></button>
        <p class="front__terms"></p>
        <button type="button" class="front__link"></button>
      </div>
    </div>`;
  const at = <T extends HTMLElement>(cls: string): T => root.querySelector<T>(`.${cls}`)!;
  at("front__lead").textContent = t("guest.youAre");
  if (o.you) {
    at("front__name").textContent = o.you.name;
    const face = at<HTMLImageElement>("front__face");
    void identiconDataUrl(o.you.address).then((url) => (face.src = url), () => (face.hidden = true));
  } else root.classList.add("front--nobody");

  const notice = at("main-menu__notice");
  const say = (text: string): void => {
    notice.textContent = text;
    notice.hidden = !text;
  };
  say(o.notice ?? "");

  at("front__terms").append(...sentence(t("guest.terms"), {
    terms: ["/tacs", t("guest.terms.terms")],
    privacy: ["/privacy", t("guest.terms.privacy")],
  }));

  const play = at<HTMLButtonElement>("front__play");
  const signIn = at<HTMLButtonElement>("front__link");
  play.textContent = t(o.you ? "guest.play" : "post.again");
  signIn.textContent = t("guest.haveAccount");
  let first: Promise<FirstGame | null> | null = null;
  async function go(way?: Parameters<StartGame>): Promise<void> {
    const game = first && (await first);
    if (game) {
      play.blur();
      root.classList.add("front--playing");
      // Before it fades: the Arcade is what comes to light.
      await game.play(() => o.onFirst?.(false), way);
      root.querySelector(".main-menu__first")?.remove();
    }
    await o.onPlay();
  }
  const begin = (way?: Parameters<StartGame>): void => {
    if (play.disabled) return;
    play.disabled = signIn.disabled = true;
    say("");
    go(way).catch((e: unknown) => {
      if (!root.isConnected) return;
      first = null;
      root.classList.remove("front--playing");
      say(e instanceof Error ? e.message : t("mainMenu.loadFailed"));
      play.disabled = signIn.disabled = false;
    });
  };
  play.addEventListener("click", () => begin());
  signIn.addEventListener("click", o.onSignIn);
  if (inPost()) {
    // Nobody signs in from inside a post.
    signIn.remove();
    at("front__title").append(Object.assign(document.createElement("span"), { className: "front__arcade", textContent: "X ARCADE" }));
    // This one needs neither a place nor a connection.
    if (!o.you) play.before(Object.assign(document.createElement("a"), { className: "front__second front__meanwhile", href: "/play.html?big-bounce", textContent: "Big Bounce" }));
  }
  o.app.append(root);
  // Only for whoever plays with a keyboard: on a phone nothing should look pressed.
  if (!inPost() && matchMedia("(pointer: fine)").matches) play.focus({ preventScroll: true });
  if (o.first) {
    const host = Object.assign(document.createElement("div"), { className: "main-menu__first" });
    at("front__content").before(host);
    first = o.first(host, () => freeBeside(at("front__content"))).then(
      (game) => {
        if (!game) host.remove();
        else if (root.isConnected) {
          o.onFirst?.(true);
          at("front__card").before(game.tiles((...way) => begin(way)));
        }
        return game;
      },
      (e: unknown) => {
        console.warn("[front] no first game", e);
        host.remove();
        return null;
      }
    );
  }
  return () => {
    void first?.then((game) => game?.dispose());
    root.remove();
  };
}

/** The card is below the game, or beside it in a wide window (`front.css`). The tiles of the games are below both, or above the card on a phone. */
function freeBeside(content: HTMLElement): { top: number; right: number; bottom: number; left: number } {
  const edges = (cls: string): DOMRect | undefined => content.querySelector(`.${cls}`)?.getBoundingClientRect();
  const card = edges("front__card")!;
  const tiles = edges("front-games");
  if (card.left > innerWidth * 0.4) return { top: 24, right: innerWidth - card.left + 24, bottom: tiles ? innerHeight - tiles.top + 12 : 24, left: 24 };
  return { top: edges("front__title")!.bottom + 8, right: 12, bottom: innerHeight - (tiles ?? card).top + 12, left: 12 };
}

/** A sentence with links where `<terms>` and `<privacy>` stand, in whatever order a language has them. */
export function sentence(text: string, links: Record<string, readonly [href: string, label: string]>): Node[] {
  return text.split(/<(\w+)>/).map((part, i) => {
    const link = i % 2 ? links[part] : undefined;
    if (!link) return document.createTextNode(part);
    const a = document.createElement("a");
    [a.href, a.textContent] = link;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  });
}
