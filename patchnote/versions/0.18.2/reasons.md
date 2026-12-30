# Reasons — 0.18.2 (patch-notes version)

**Patch-notes version:** `0.18.2` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

A new best and the first place are celebrated in all games of the Experience Hall, the X counts with a second finger and answers at once, and the run of the day in Slide is 90 seconds.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **The X.** With one finger on the glass that steers, a browser sends no `click` for a second one, so the button did nothing. A mouse let go a little beside it did nothing either. When it worked, nothing was seen for 0.5 to 1.2 seconds, one of them a wait for a portal that nobody sees behind the world of a game. `connected/press.ts` counts the press itself, `WorldShell.leaves()` darkens at once and ignores a second press, and `main.ts` skips the wait for the portal (`connected.hidesRoom()`). Big Bounce and Hush use the same button.
- **A new best.** `hallClimb.ts` (rows), `worlds/glory.ts` (what flies), `HallMeter` (gold, crown and a word during the run), `Ending.honour`, and `Fresh` in `hall.ts` for a run that was left. A guest who leaves with the X keeps the best as well, which was lost before.
- **Slide, run of the day.** `hallWorth.ts` says rooms and moves wherever there were points.

### Server

- `hall/store.ts`: `bestAround`, `dailyAround`, and `moves` in `hall_daily`. Order: points, fewer moves, earlier. Slide's new run of the day is kept as `slide-90`, so that points and rooms never stand on one board.
- `hall/slide.ts`: `TIME_MS` for the run of the day too, one point for each room, no crystals. Only moves in finished rooms count (`movesOf`): otherwise it would be better to stop than to try one more room.
- `hall/hall.ts`: `run.beat` and `results.climb`. In a recording the rows have no names, because those people did not play there.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
