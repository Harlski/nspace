# Reasons — 0.18.7 (patch-notes version)

**Patch-notes version:** `0.18.7` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Games in a post are above the post in the app of X on a phone.

---

## By area

### Repo / docs

- `docs/games-in-posts.md`: a part about the app of X on a phone, with the sizes and where they come from.

### Client

- `play.html`, `post/entry.ts`, `post/around.ts`, `post/around.css`: the game in a frame above the post, and the way to the full site. Seen in the app of X on Android: the card with Play was below the post. A frame, and not a margin for each button, because the games, their closed frames and their windows all measure the screen themselves.
- `ui/front.css`, `ui/loginScene.ts`, `post/arcade.css`: no card beside the room below a width of 480 pixels.
- `main.ts`: the button at the top of the Arcade in a post is a link like all the others (`openSpace`).

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
