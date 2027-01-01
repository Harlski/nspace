# Reasons — 0.18.9 (patch-notes version)

**Patch-notes version:** `0.18.9` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

A game in a post is higher in the app of X: 532 pixels instead of 460 on the phone it was measured on, and 648 with the post pulled down.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **72 pixels too many were given away.** `play.html` left out the lower 230 pixels and the safe area. The 230 was measured from the end of the window, but the page ends 24 pixels above that, and the safe area (48) is the bar of the phone, which lies below the page. The height of the page (788) was found by drawing the blurred picture behind the game at every height and comparing it with a screenshot. Now it is 206 and no safe area on Android. An iPhone keeps the old, careful numbers, because nobody has measured one.
- **The post can be pulled down**, which was not known. The page is not told, and its size does not change. **Bigger** lies where the post was, so only whoever has pulled it down can press it. From then on the game ends above the buttons of X in their lower place.
- Text `post.bigger` in six languages.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
