# Reasons — 0.18.5 (patch-notes version)

**Patch-notes version:** `0.18.5` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

A game in a post on X opened the front page in the post, because X writes the address of the page anew.

---

## By area

### Repo / docs

- `docs/games-in-posts.md`: what the website of X does with a player card, as seen on 2027-01-01.

### Client

- `src/post/entry.ts`, `play.html`: an address that cannot be read only leads to the front page outside of a frame. In a post there is a link, and its style is in the page itself.

### Server

- `hall/postLink.ts`: X puts the part after the `?` through a parser and adds `autoplay=1`, so `big-bounce/…` came back as `big-bounce%2F…=` and was no game any more. A dot stays as it is. The old form is still read, for posts that are out. `test/postPages.test.ts` has the ways in which an address can come back.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
