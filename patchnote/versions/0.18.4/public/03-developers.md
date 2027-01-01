# Public patch notes — developers (`0.18.4`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

## Games in a post on X

- `client/play.html` is an entry of its own in the client. It runs a `GameMaker` of the hall in the browser (`client/src/post/solo.ts`) and shows it with the same `WorldShell`. There is no connection and no request.
- Big Bounce runs in the same frame as in Space, and `client/src/post/bounceSolo.ts` answers it with the `BouncePlace` of the server.
- Big Bounce is version 1.0.1: in a small, narrow window the hint what to press is in view as a whole.
- `server/src/hall/postLink.ts` has the links and is shared. `postPages.ts` makes the page with the player card.
- `WorldShell` takes two new functions from whoever plays: `waits` (it stands still until the first press) and `beaten` (what to say when they get past the points they were given). Without them nothing changes.
- A new game with a world of its own needs an entry in `HALL_POST_GAMES` and `client/src/post/games.ts`, and a picture. See `docs/games-in-posts.md`.
