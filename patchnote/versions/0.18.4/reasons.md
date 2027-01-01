# Reasons — 0.18.4 (patch-notes version)

**Patch-notes version:** `0.18.4` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Seven games of the Experience Hall and Big Bounce can be played inside a post on X, as anybody and without a server ([docs/games-in-posts.md](../../../docs/games-in-posts.md)).

---

## By area

### Repo / docs

- `docs/games-in-posts.md` (new), `docs/README.md`, `docs/experience-hall.md`, `docs/guests.md`, `docs/live-service-implementation.md`, `docs/features-checklist.md`.
- Texts `post.*` in all languages.

### Client

- `play.html` and `src/post/`: a page of its own that plays one game. `solo.ts` runs the `GameMaker` of the server in the browser and gives the same `HallRun` as the server would. Reason: in a frame of another site there is no account and often no storage, and a post that many people see must not open a connection for each of them.
- `src/post/bounce.ts` and `bounceSolo.ts`: Big Bounce with the `GameFrame` of Space and the `BouncePlace` of the server, for one player. `faceBitmap` moved from `gameWorld.ts` to `frame.ts` for it. The entry loads either this or a game of the hall, so Big Bounce needs no Three.js.
- `addons/big-bounce` 1.0.1: on a low and narrow screen the hint was half outside.
- It waits for the first press, holds when nobody looks, asks for the keys only after a click, and begins sound with the first press. The picture of the post stays until the first frame.
- `connected/worlds/shell.ts`: `play.waits` and `play.beaten`. `connected/hallMeter.ts`: `tells`. Both are only used by the post.
- `public/post-pictures/`: taken from the games, with the lettering of their titles.

### Server

- `hall/postLink.ts`: the links, shared with the client. `hall/postPages.ts`: the page with the player card for `/play/<game>` and `/play/<game>/<seed>-<points>`, and the header for `/play.html`.
- `connected/access.ts`: `arcadeForAnybody`. With it and the switch of the game, `index.ts` decides whether a game has such a page.
- `communityGames/heights.ts`: meters, kilometers and light years as people read them. The client uses the same. `boot.test.ts` follows imports out of `client/src` now.
- Seeds of a post begin with `post:`, so no layout of a Daily Challenge can be tried out there.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- Both `vercel.json`: rewrite `/play/:path*`, and `Content-Security-Policy: frame-ancestors` for `/play.html`. A test compares the header with the one of Express.
