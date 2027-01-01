/**
 * The page of a game that X reads when somebody posts its link (docs/games-in-posts.md). It says where the picture
 * is, and which page to load into the post when somebody presses it. People who open the link go on to that page.
 */
import type { Express } from "express";
import { createTranslator } from "@nspace/i18n/all";
import { heightText } from "../communityGames/heights.js";
import { isPostGame, playerPath, POST_ARCADE, postPath, readDare, type Dare, type PostPlaceId } from "./postLink.js";

/** Only X may put the game into a page of its own. `frame-ancestors` counts in a header alone. The same is in both `vercel.json`. */
export const POST_FRAME_CSP = "frame-ancestors 'self' https://x.com https://*.x.com https://twitter.com https://*.twitter.com";
/** Square, like the picture. X makes it as wide as the post. */
const SIDE = 600;
const HANDLE = "@nimiqspace";
/** The page is in English. The games of the hall have their texts with us, this one brings its own. */
const BOUNCE = { name: "Big Bounce", about: "Hold to turn, and let go to land on your feet. The better you land, the higher you fly." };

const ARCADE = { name: "Nimiq Space X Arcade", about: "Walk around with everybody who is here, and jump into a game. Right in this post." };

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** What it is called, and what it is about without the part for games with others. */
function named(game: PostPlaceId): { name: string; about: string } {
  if (game === POST_ARCADE) return ARCADE;
  if (game === "big-bounce") return BOUNCE;
  const { t } = createTranslator("en");
  return { name: t(`hall.game.${game}`), about: t(game === "blend-in" ? "hall.how.blend-in.1" : `hall.about.${game}`) };
}

export function postPageHtml(site: string, game: PostPlaceId, dare: Dare | null): string {
  const { t } = createTranslator("en");
  const { name, about } = named(game);
  const title = dare ? `${name}: ${t("post.toBeat", { points: game === "big-bounce" ? heightText(dare.points, "en", t("games.lightYears")) : dare.points.toLocaleString("en") })}` : name;
  const player = `${site}${playerPath(game, dare)}`;
  const picture = `${site}/post-pictures/${game}.jpg`;
  const meta = (kind: "name" | "property", entries: Record<string, string | number>): string =>
    Object.entries(entries).map(([k, v]) => `<meta ${kind}="${k}" content="${esc(String(v))}">`).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Nimiq Space</title>
${meta("name", {
    description: about,
    "twitter:card": "player",
    "twitter:site": HANDLE,
    "twitter:title": title,
    "twitter:description": about,
    "twitter:image": picture,
    "twitter:image:alt": about,
    "twitter:player": player,
    "twitter:player:width": SIDE,
    "twitter:player:height": SIDE,
  })}
${meta("property", { "og:type": "website", "og:site_name": "Nimiq Space", "og:title": title, "og:description": about, "og:image": picture, "og:url": `${site}${postPath(game, dare)}` })}
<style>html{background:#0e1322;color:#fff;font:600 18px system-ui,sans-serif}body{display:grid;place-items:center;min-height:100vh;margin:0}a{color:inherit}</style>
</head>
<body>
<a id="play" href="${esc(playerPath(game, dare))}">${esc(title)}</a>
<script>location.replace(document.getElementById("play").href)</script>
</body>
</html>
`;
}

/** `open`: everybody can play it without an account, so it can have a banner in the Arcade. The Arcade itself: there is such a game. */
export function registerPostRoutes(app: Express, site: string, open: (game: PostPlaceId) => boolean): void {
  app.use("/play.html", (_req, res, next) => {
    res.set("Content-Security-Policy", POST_FRAME_CSP);
    next();
  });
  app.get("/play/:game/:dare?", (req, res) => {
    const { game, dare: code } = req.params as { game: string; dare?: string };
    if (!(isPostGame(game) || game === POST_ARCADE) || !open(game)) return void res.set("Cache-Control", "no-store").redirect(302, "/");
    const dare = game === POST_ARCADE ? null : readDare(game, code);
    if (code !== undefined && !dare) return void res.redirect(302, postPath(game));
    res.set("Cache-Control", "public, max-age=300").type("html").send(postPageHtml(site, game, dare));
  });
}
