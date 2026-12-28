# Reasons — 0.15.6 (patch-notes version)

**Patch-notes version:** `0.15.6` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Dice that players can build and roll by walking into them, and the board of a community game folds away when the game is over, so that the players see each other and who won.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Dice:** `client/src/dice/die.ts` holds the shared shape, the resting pose (`dieAtRest`) and the tumble (`rollPose`), tested in `die.test.ts`. `Game.applyObstaclesDelta` starts a roll when a tile carries `die.roll.from`, and `stepDieRolls` moves the mesh from the frame loop. With reduced motion the die is there at once. It pops once as it lands.
- **Who rolled what:** `client/src/dice/signs.ts` puts a sign above the die with the identicon in a ring, and the number. The ring and the number are CSS animations started with one delay (`--wait`), so nothing is written per frame but the position. HTML and not a sprite, because the identicon is a button that opens the profile. The sign stays inside the screen while the die rolls to the edge, and below the bar at the top.
- Build tool `dice` in `hud.ts` (Interactive, all builders), `sendPlaceDie`, a panel with only Move and Delete, texts `dice.title`, `dice.limit` and `dice.rolledBy` in all languages, knocks through `sound.diceRolled`.
- **The board folds away when a game is over** (`communityGames/panel.ts`, `style.css`): the panel covered the two players on small phones, and with them the show over their heads that says who won. Now the names, the score, the result and Rematch stay, about half as high. A last move on a board can be seen for 1.5 s first; choices in secret were shown already, so these fold at once. The same for all games, on all screens, also for those who watch.
- **Show game** opens it again. The server forgets a finished game after 15 s; a board that somebody opened stays until they close it, start another game or change the room (`communityGames/index.ts`).
- **Duel 1.0.1** (`addons/duel`): the four choices are gone once the game is over. Hearts, energy and the last two choices stay.
- **Build categories on a phone held sideways** (`hud.ts` `renderBhbCatMenu`, `style.css`): the menu grew up from the bar and past the top of the screen, so Blocks and Interactive could not be reached. Objects and Room now stand side by side there, and it is never higher than the room there is (`setBhbCatMenuOpen`).
- **Button to leave a game** (`style.css`): it no longer looks pressed after a tap.

### Server

- **Dice:** a die is a passable placed block with `die: {face, homeX, homeZ}` (`TerrainProps`). That way select, move, delete, Land rules, saving, previews and replay needed nothing of their own. `server/src/dice/index.ts` decides where it rolls; `tickDieContact` in `rooms.ts` looks at the one tile ahead of each walking player, so its cost does not grow with the room.
- After a roll the result stands for 5 seconds once the die lies still (`DIE_REST_MS`), or players running over it would wipe each other's result before anyone has read it. Who rolled it and until when is kept in a `WeakMap` next to the block, so it is never saved and never in a room preview. Moving a die does not cut the time short. On the wire the roller is `address` and `displayName`, the fields that `replay/scrub.ts` already takes out of old recordings and hides in a Moment.
- The tile lists in a small room's welcome are kept as text for the next joiner, so a running time cannot be in them. `sendWelcome` sends those dice in a delta right after it.
- A roll schedules no save: saving writes the whole room, and a player running around would do that every second. After a crash a die may lie where it was at the last save.
- `homeX`/`homeZ` keep a die within 5 tiles of where it was put, or a busy room would carry it off. They are not sent to clients. Moving a die sets them again; `land/roomCopy.ts` shifts them with the room.
- Nothing goes on top of a die (`nextOpenStackLevel`, `moveObstacle`, `canPlaceTeleporterAt`, `placeSignboard`), because it would be left in the air. Prefabs and gold rooms leave dice out.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
