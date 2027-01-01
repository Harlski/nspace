# Reasons — 0.18.6 (patch-notes version)

**Patch-notes version:** `0.18.6` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The Arcade for guests inside a post on X, with its connection, in the whole window.

---

## By area

### Repo / docs

- `docs/games-in-posts.md` has a part about it.

### Client

- `post/arcade.ts`: the page, opened by `post/entry.ts`. `post/inPost.ts`: whether the game is in a post, and whether somebody looks at it. `post/cover.ts`: the picture over it until the room is there.
- `lobby.ts` has a way in of its own for posts, without the login. `guest/front.ts`, `guest/hud.ts` and `guest/signIn.ts` lead to nimiq.space in a new tab where they would ask for an account.
- `ui/hud.ts`: no bars beside the room in a post. `main.ts`: no trap for the back button there, and the place is given up after 45 seconds out of sight. `ui/mobileBrowserPlay.ts` neither takes nor ends the full screen there.

### Server

- `hall/postLink.ts`, `hall/postPages.ts`: `/play/arcade`, open while guests have a game to play.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
