# Reasons — 0.10.2 (patch-notes version)

**Patch-notes version:** `0.10.2` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

_Add a one-line roll-up here when the buffer gets long._

---

## By area

### Repo / docs

- _(none yet)_

### Client

- _(none in this change set)_

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_

## Wilds: ranked run, camp stone, cleared free play

- **Why:** the Wilds needed a reason to come back daily and something to compare between players, without making a speedrun unfair in shared zones by time of day - one opt-in ranked try per UTC day, ranked by depth then time. Players who reach the summit keep everything open instead of starting over; a knockout still costs the walk back to the bag (toggle `WILDS_GRAVE_FAST_TRAVEL`).
- `server/src/wilds/ranked.ts` (new): `RankedBoard`, `compareResults`, `utcDay`, 30-day result window, all-time best per wallet.
- `server/src/wilds/run.ts`: profile `cleared`, `rankedDay`, `ranked { day, startedAt, reachedAt, stash }`.
- `server/src/wilds/world.ts`: `endRun(address, why, now)`, `clearSummit`, `startRanked`, `noteZoneReached`, `travelZones` / `travelLock`, `freePassage`, `sweepRanked` (abandoned after 2 h); snapshot adds `ranked` board.
- `server/src/wilds/engine.ts`: camp stone engage + `wildsTravel` / `wildsRankedStart` / `wildsBoard`; summit keeps the run; free barriers / attunement when cleared.
- `server/src/wilds/layout.ts`: `WILDS_CAMP_STONE` (−12,2) in every camp, No-Walk.
- `server/src/rooms.ts`, `server/src/index.ts`: notify ranked results to the wallet's connection, sweep on the Wilds tick, `GET /api/wilds/leaderboard`.
- Client: camp stone mesh (`scene.ts`), camp panel / board / result cards and ranked clock chip (`hud.ts`), wiring (`controller.ts`, `types.ts`).
- Tests: `server/test/wilds-engine.test.ts` (camp stone layout, travel, cleared, grave lock + toggle, ranked start / knockout / summit / once a day / abandoned, board order, persistence).
