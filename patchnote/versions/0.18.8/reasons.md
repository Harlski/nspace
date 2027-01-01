# Reasons — 0.18.8 (patch-notes version)

**Patch-notes version:** `0.18.8` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

A finger whose lift the page never hears about no longer counts as down.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Lost lifts:** `Game.touchPointers` held a finger until its `pointerup` or `pointercancel` reached the window. Neither is certain: a browser sends nothing for a finger whose element was removed, WebKit drops fingers it takes for a gesture of its own, and an app can swallow the lift on its way into its web view. One left-over entry made every later finger the second one: it zoomed and never walked. Seen on an Android phone; with a lift held back on purpose it happens in Chromium just the same. Which of these it was on that phone is not known, so the cure does not depend on it.
- **`util/fingers.ts`:** each finger that lands also decides which others can still be there. None, when it `isPrimary`; otherwise not one that has been quiet for 700 ms, because a browser that missed a lift also counts on wrongly. A finger that was only resting comes back with its next move. `touchend` with no touches left clears the rest. The same class is in the World map, the map of the gold room and the session replay.
- **Joystick on the pitch:** a stick whose finger was lost no longer blocks the next one.
- **`play.html`:** `touch-action: pan-x pan-y`. A pinch on a title screen zoomed the page up to five times, and the world, which takes two fingers for itself, gave no way back.
- Tests: `util/fingers.test.ts`, `game/twoFingerGesture.game.test.ts`.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
