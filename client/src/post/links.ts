/** Ways out of a post. They open a tab of their own, because X lets nothing else happen from in there. */
import { postPath, type Dare, type PostGameId } from "../../../server/src/hall/postLink.js";
import { el } from "../connected/coursesDom.js";

export const outside = (href: string, className: string, text: string): HTMLAnchorElement =>
  Object.assign(el("a", className, text), { href, target: "_blank", rel: "noopener" });

/** A post of their own on X, with the game in it and what they got to beat. */
export const challengeHref = (text: string, game: PostGameId, dare: Dare): string =>
  `https://x.com/intent/post?${new URLSearchParams({ text, url: `${location.origin}${postPath(game, dare)}` })}`;
