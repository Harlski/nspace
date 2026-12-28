# Reasons — 0.15.5 (patch-notes version)

**Patch-notes version:** `0.15.5` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Nine fixes: entering a room at its door, only rooms that exist, targets of teleporters to private rooms, limits that belong to the player, uploads, one login per tab.

---

## By area

### Repo / docs

- getting-started says which wallets the admin routes need.

### Client

- **Login per tab:** once the game has started, `loadCachedSession` answers with the login this tab plays with (`useSessionInThisTab`, called by `startGame`), and with none for a guest. Wardrobe, shop, membership, unlock pads and achievements ask with it. The saved logins stay shared: the menu and the other pages use them as before. Test `auth/session.test.ts`.

### Server

- **The room list goes out at most once a second**, however many likes come in that second (`broadcastRoomCatalogSoon` in `rooms.ts`). The player who pressed still gets the answer at once. Test `likesInOneGo.test.ts`.
- **You enter a room at its door.** The server decides where a player appears: behind the door they went through (`arrivesThroughDoor` in `server/src/rooms.ts`, the only use of `sx`/`sz`), at the room's start, or in some rooms where they were in the last 10 minutes. `joinRoom` and `joinPlayer` for the room a player is in answer `same_room` and move nobody. Test `startAtTheDoor.test.ts`.
- **Only rooms that exist can be entered** (`isEnterableRoom`, used for connections, teleporters and the ways back from a Match and a Play Space). A Match Pitch takes in its two players and, through its portal, Spectators; watching ends when they leave the pitch (`teleportPlayer`). A room change that is refused no longer ends a Match.
- **Teleporters to private rooms:** players get the block with an empty `targetRoomId`; the target and its saved name go to the room's owner, its builders and admins (`dressed`, `withPrivateTargets` in `rooms.ts`). Who can use a teleporter does not change. The button says "Enter", the object panel "Private". Test `teleporterTarget.test.ts`.
- **Chat pace per player:** one line or whisper per 800 ms counts per player instead of per connection (`takeChatTurn` in `rooms.ts`). After a lost connection the first line waits for its turn, so it is not lost. Test `chatPace.test.ts`.
- **Pictures for advertising campaigns:** `POST /api/advertise/campaigns/upload-image` settles who asks and how often before it reads the picture. It needs a wallet session (not a guest one) and takes 10 uploads per wallet in 10 minutes, then answers 429 `rate_limited` with `retryAfterMs`. The pages say to try again in a few minutes.
- **Deleted rooms:** `GET /api/rooms/:id/layout` answers for a deleted room only to admins, who can restore it (`canTeleporterDestinationRoom`). Test `deletedRoomLayout.test.ts`.
- **Limits carry over:** the pace for building, prefabs, 3D text, land and gold rooms belongs to the player. `keepPace` in `rooms.ts` keeps it when a connection ends, `takePaceBack` gives it to the next one. Test `limitsCarryOver.test.ts`.
- **Blocks from old saves:** `setObstacleProps` renames the key of a ground block (`x,z` to `x,z,0`) without taking the block out, so a refused change leaves the room as it is. Test `refusedChange.test.ts`.
