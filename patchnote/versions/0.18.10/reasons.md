# Reasons — 0.18.10 (patch-notes version)

**Patch-notes version:** `0.18.10` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

The buttons around a game in the app of X stay where the page puts them.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **0.18.9 looked right everywhere but in the app of X.** There **Bigger** lay over **Open the full site**, and after a press on it that button stayed where it was, over the game. The app goes through the page and gives everything that is fixed to the bottom an offset of at least 192 pixels, once and for good. A test page that does the same shows both pictures to the pixel.
- **`around.ts`** puts its buttons into a shadow root, `absolute` and from the top, so there is nothing for the app to find. A test makes sure that nothing in `around.css` is `fixed` again.
- The area for the finger around **Bigger** is narrower: what reaches past the edges of a page makes a phone show all of it smaller.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
