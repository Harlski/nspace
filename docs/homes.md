# Homes

A wallet player can have one home: a room of their own with a front door, a guestbook and things on the wall. Guests and stream windows take no part.

| Part | Where |
|------|-------|
| Rules, front door, limits | [`server/src/connected/homes.ts`](../server/src/connected/homes.ts) |
| Starter homes, colours, furniture, pictures | [`server/src/connected/homesLooks.ts`](../server/src/connected/homesLooks.ts) |
| Tables (`homes_*`) | [`server/src/connected/homesStore.ts`](../server/src/connected/homesStore.ts), in the shared `connected` database (`CONNECTED_SQLITE_PATH`) |
| Room code: creating, entering, blocks | [`server/src/rooms.ts`](../server/src/rooms.ts) (search for `homes.` and `homesHost`) |
| Windows, bar and knock cards | [`client/src/connected/homes.ts`](../client/src/connected/homes.ts) |
| Things in the room, pictures | [`client/src/connected/homesDisplay.ts`](../client/src/connected/homesDisplay.ts), [`client/src/connected/homesScene.ts`](../client/src/connected/homesScene.ts) |
| Tests | `server/test/homes.test.ts`, `server/test/homesRooms.test.ts`, `client/src/connected/homes.test.ts` |

## Switch

**Admin → Settings → Together → Homes** has three positions: Off (default), Admins, Everyone. It takes effect at once. When it closes, nobody can set up or visit a home through its door. Private homes stay shut, also for people with the code, unless the owner allowed the code before. The owner keeps the room and enters it like any other.

## Getting a home

- **A new one.** Three layouts in four colour sets. The server builds it as a normal private room, furnished, with a photo, shelves and a guestbook in place, and takes the player there.
- **A room they own.** Any of their rooms can become the home. Nothing in it changes.

A home uses the usual room tools for building, background, music, deleting and gifting. An active home adds one room to the owner's limit. Room creation and the membership overview use the same allowance.

The home is looked up each time: if its room is deleted or gets another owner, the player has no home until they choose one. The guestbook, photos and chosen trophies belong to the player and move along.

## Front door

A private home lets nobody in by its code alone. The room code and link start to work only when the owner turns on **The room code lets people in**. This also counts for a private room that was a home before, until the owner allows its code again.

| Setting | Friends | Others |
|---------|---------|--------|
| Friends knock (default) | knock | no |
| Friends walk in | walk in, also when the owner is away | no |
| Everybody can knock | knock | knock |
| Nobody | no | no |

- The owner, admins and builders of the room always get in. A public home is open to everybody.
- A knock lasts 60 seconds. After a yes the visitor has 2 minutes to go in, and 10 minutes to come back after a lost connection. They can stay until they leave. These passes live in memory: a server restart ends them.
- An owner who is offline, busy or hidden appears away. With friends-only availability, other players also see the owner as away even when the door allows everyone to knock. See [Friends](friends.md).
- Moving home clears outstanding knocks and passes. The server rechecks the door and availability when the owner answers.
- After a knock without a yes the visitor waits 20 seconds, after a no 3 minutes. At most 6 people knock at one home at once.
- The owner can show a guest out or block them. A blocked player cannot knock, sign, or enter a private home, also not with its code. A public home stays open to them, as to everybody.
- A teleporter or a shared link into a private home follows the same door. Whoever may not enter sees the front door instead: with a teleporter they stay where they are, with a link they arrive in the Hub. The same happens to a visitor who was inside when the server restarted.

**No message about a home carries its room id** before the visitor may go in. Front-door messages name the owner, never the room. Once inside, a visitor gets the room id like in any room. It does not let them back in.

`mayEnter` is the one check. It covers joining by code or link, connecting, teleporters, and going back to the last room. A new way to change rooms has to call it too.

## In the home

- **Photo, trophies, souvenirs, guestbook.** Each hangs where the owner stood, on a wall two blocks high. The guestbook can stand anywhere. They are drawn by the client and are not blocks. A tap opens them.
- **Trophies**: up to 5 achievements, the newest or chosen ones.
- **Souvenirs**: up to 6. A key for each home the player visited, and cosmetics they own.
- **Photos**: up to 12. A photo is a small list of floor colours, blocks and where the owner stood. It holds no image file, link, text or other player. The server makes it from the room the owner is in; photos of somebody else's private room are refused.
- **Furniture**: 12 pieces in the four colour sets. The server puts a piece on the nearest free spot within 6 tiles and follows the build rules of the room. The last piece can be undone.

## Guestbook

Visitors sign while they are in the home. Notes have up to 140 characters. Links and bad words are refused, and muted players cannot write. One note per 45 seconds, 5 per home and 30 in total per day. A book keeps the newest 200 notes.

The owner can delete any note, block its writer, or close the book. Writers can delete their own. The Event Log records that a note was written (`home_guestbook`), not its text.

## Messages

Client: `{ type: "homes", a: … }`. Server: `{ type: "homes", op: … }`; the types are in `homes.ts` and mirrored in `client/src/connected/homesTypes.ts`. A player can send 24 at once and 6 per second after that; pictures count for a fifth.
