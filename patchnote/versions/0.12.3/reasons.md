# Reasons — 0.12.3 (patch-notes version)

**Patch-notes version:** `0.12.3` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Mined blocks burst into NIM hexagons sized by the payout, with a Jackpot at the top, and the Hub and the Commons get a day and night sky (off in production until an admin turns it on).

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Mining:** `client/src/miningFx/` draws a burst in four sizes from `blockClaimResult.mineTier`. `Game.showSelfPlayerMiningReward` takes a size, a duration and a title line, and is drawn above glass blocks. Mined blocks shrink to a stub and grow back (`poseRegrowingBlock`).
- **Day and night:** `client/src/dayNight/`, loaded only in rooms that have it. `?sky=` tries a look in one browser.
- **Admin:** new Effects tab (`effectsAdminControl.ts`) with the day and night setting and a preview of each burst.

### Server

- **Mining:** `mineTier.ts` sorts the paid amount into a tier. `blockClaimResult` gains `y` and `mineTier`; `mineBurst` tells others in the room about great and jackpot mines, without the amount, and not for invisible admins. Payout amounts are unchanged.
- **Day and night:** `dayNight.ts` clock, `dayNightMode` admin setting, `welcome.dayNight` and `dayNightState`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
