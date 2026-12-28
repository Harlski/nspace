# Reasons — 0.15.3 (patch-notes version)

**Patch-notes version:** `0.15.3` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Five fixes: 3D text for players, no building where a walk ends, one start for the maze, one set of rules for prefabs and single blocks, a size limit for client messages.

---

## By area

### Client

- **3D text for players:** `Game.voxelTextSpotAllowed` still called `hubNoBuildTile`, which became `noBuildTile` in 0.12.0. Every click of a player who is not an admin threw an error and placed nothing. Admins skip the check.

### Server

- **Nobody gets locked in:** a block, prefab or billboard could be put on the tile a walk ends on, and the player then stood inside it and could not walk away. Building, moving and removing floor now also count where walks end (`standsOrWalksTo` in `rooms.ts`).
- **Game messages have a size limit** that suits what the game sends: 64 KiB after decompression, the largest real message is about 2 kB (`MAX_CLIENT_MESSAGE_BYTES` in `server/src/index.ts`, test `requestErrors.test.ts`). A larger one closes that connection with `1009`, and the client shows the Reconnect dialog instead of reconnecting by itself.
- **Prefabs follow the rules for deleting single blocks.** Both use `blockRemovalProblem` and `takeOutBlock` in `server/src/rooms.ts`: an area with something the player may not delete is refused as a whole (`protected_block`), and signs, teleporter pairs, billboards, sale displays and unlock pads go with everything that belongs to them. Locked blocks in a prefab are placed as locked for admins only. The ghost is red over such an area (`setPrefabReplaceRule` in `Game.ts`). Test `prefabPlacementRules.test.ts`.

### The Maze (server)

- **Everyone starts the maze at its start** — `teleportPlayer` and `addClient` (`server/src/rooms.ts`) use `MAZE_START`, the tile of the maze's door. When the maze is closed (round running, break) nothing changes.
