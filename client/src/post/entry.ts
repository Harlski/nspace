/**
 * A game inside a post on X (docs/games-in-posts.md). Whoever presses the picture in the post is in the game at once:
 * no title, no sign-in and no connection. On a phone X opens the same page in a window of its own, so it must never
 * need the page around it.
 */
import "../gameFonts.css";
import { createTranslator, loadCatalog, resolveLocale, setSharedTranslator } from "@nspace/i18n";
import { postPath, readPlayer, type Dare, type PostGameId } from "../../../server/src/hall/postLink.js";
import { GAMES } from "./games.js";

/** Only to read: nothing is kept in a post, not even the language. */
async function speak(): Promise<void> {
  const locale = resolveLocale({ preference: null, hints: [...(navigator.languages ?? [])] });
  await loadCatalog(locale).catch(() => {});
  setSharedTranslator(createTranslator(locale));
  document.documentElement.lang = locale;
}

/** All that it needs is asked for at once. */
async function open(game: PostGameId, dare: Dare | null): Promise<void> {
  if (game === "big-bounce") {
    const [{ bounce }] = await Promise.all([import("./bounce.js"), speak()]);
    return bounce(dare);
  }
  const [{ play }] = await Promise.all([import("./hall.js"), speak(), GAMES[game].rules(), GAMES[game].world()]);
  return play(game, dare);
}

/** In place of the game. */
function wayOut(href: string): void {
  const link = Object.assign(document.createElement("a"), { className: "post-failed", textContent: "Nimiq Space", href, target: "_blank", rel: "noopener" });
  document.getElementById("app")!.replaceChildren(link);
  document.getElementById("post-cover")?.classList.add("is-gone");
}

const asked = readPlayer(location.search);
if (asked?.game === "arcade") {
  void import("./arcade.js").then((m) => m.openArcade()).catch((e: unknown) => {
    console.error("[post] the Arcade did not open", e);
    wayOut("/");
  });
} else if (asked) {
  void open(asked.game, asked.dare).catch((e: unknown) => {
    console.error("[post] the game did not start", e);
    wayOut(postPath(asked.game));
  });
} else if (window.top === window) location.replace("/");
// Never all of Space inside a post.
else wayOut("/");
