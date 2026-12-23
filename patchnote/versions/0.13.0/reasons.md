# Reasons — 0.13.0 (patch-notes version)

**Patch-notes version:** `0.13.0` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Own-avatar movement on the soccer pitch is smooth while input is re-sent.

---

## By area

### Repo / docs

- _(none in this change set)_

### Client

- **Pitch movement stutter:** the local avatar on the Free Play Field and Match Pitches is drawn at last snapshot + velocity × age. `predictSelfFieldMoveVelocity` reset the age on every tap and every 50 ms stick emit but left the position at the old snapshot, so each input pulled the avatar back and the next snapshot (about every 150 ms) threw it forward. It now carries the position forward before restarting the clock.
- **Shared limits:** the extrapolation in `tick` moved into `selfExtrapOffset` (same maths: age limit, walk goal, offset cap) and the prediction uses it too, so tapping again right at arrival cannot push the avatar past the goal. Callers predict before replacing `pathGoal` for the same reason.
- **Measured** in the running game at 60 fps with 80 ms round trip, speed error against a steady walk: joystick 74% to 2%, rapid taps 51% to 4%. Sharp zigzags on a slow connection are unchanged (a snapshot from before the turn still pulls the avatar briefly), and so is the small snap when stopping.
- **Tests:** `client/src/game/fieldSelfMovement.game.test.ts`.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
