# World map

The world map shows every public room as an island: who is there, which games are on, what was built
lately, where you have not been, and the rooms you saved. Choose an island to see it, and go there.

**It is off until an admin turns it on**: **Admin → Settings → Together → World map** (`atlasMode`: `off`, `admins`,
`on`). While it is off for somebody, the player menu has no entry, their `atlas…` messages are not answered, and
visits are not written down. Turning it off while people look at it closes their map at once. Nothing kept is deleted.

| Part | Where |
|------|-------|
| Server: what is on the map, visits, bookmarks, messages | [server/src/connected/atlas.ts](../server/src/connected/atlas.ts) |
| Server: what a room tells the map (`atlasRooms`, `atlasLinks`, `atlasActivities`) | [server/src/rooms.ts](../server/src/rooms.ts), search for `atlas` |
| Window, list, camera and hands | [client/src/connected/atlas.ts](../client/src/connected/atlas.ts), [atlas.css](../client/src/connected/atlas.css) |
| Places of islands, routes, camera math (no DOM) | [client/src/connected/atlasLayout.ts](../client/src/connected/atlasLayout.ts) |
| Drawing on the canvas | [client/src/connected/atlasDraw.ts](../client/src/connected/atlasDraw.ts) |
| Pictures of rooms | [client/src/connected/atlasPreviews.ts](../client/src/connected/atlasPreviews.ts) |

## What is on it

- The same rooms as the Rooms menu shows to somebody who owns nothing, **also for admins and owners**:
  public rooms that are not deleted. Private rooms, the tutorial, the Wilds, The Shaper, Match Pitches, Play Spaces and a
  closed hall of public rooms are not on it. Land is only shown to wallets that may enter it.
- The Hub and the Commons are always on it, like in the Online menu. While one of them is kept off the
  room list it has a drawn island instead of a picture, because its preview is not public either.
- A private room's id is its join code. So a room that is not on the map is not mentioned anywhere: not
  as the end of a teleporter, not in the numbers, and not as "you are here".
- **Go there** sends the ordinary `joinRoom`. The map gives no access that was not there before.

Games that anybody can walk into appear under **With games**: Mosquito Tag, soccer matches, community games, the maze,
gold rooms, and published [experiences](experiences.md) while their switch is on for everyone. Their activity phase is
`open` while players are wanted, `live` during play, and `available` for a game that is there to be started. A game that
is only `available` is offered in its room, and does not count as happening now.

## The window

It is a [`gameWindow`](ui-styling.md) like all others, opened from the player menu, and has three steps:

| Step | Phones | Wide screens (900 px and more, with a mouse) |
|---|---|---|
| Map | The whole window. ☰ in the head goes to the list, a tap on an island names it at the bottom with **Go there** | Always there, on the left |
| List | Search, filter and pages, in place of the map | Beside the map |
| Room | Picture, facts, what it leads to, **Save** and **Go there** | Beside the map, in place of the list |

‹, Escape and the phone's back go one step back, and close the window on the first step. A filter chosen in the list
also dims the other islands; on phones the map then shows the filter, and a tap on it clears it.

## Places

A new public room gets the free place nearest the middle and keeps it, also after a restart. A place is
only given away again when its room is deleted. Core rooms have fixed places in `atlasLayout.ts`.
Seven places make a region; the regions have names (`atlas.region.1` to `18`, then "Far Isles").

A solid line is a real way: a door or a teleporter between two rooms on the map. The hall of public
rooms leads to everything, so only its door counts. A dotted line only ties an island to its nearest neighbour.

## Messages

| From the client | |
|---|---|
| `atlasOpen` | Sends the whole map, then news until `atlasClose`, a new connection or the end of the session |
| `atlasClose` | No more news |
| `atlasSave { roomId, saved }` | Bookmark on or off |

| From the server | |
|---|---|
| `atlas` | Rooms, places, links, visits, bookmarks and what is live. Again when the list changes |
| `atlasLive` | People and games of the rooms that are not empty, and where you are. Only when it changed |
| `atlasSaved` | The bookmark as it is now, and why it was not changed: `gone`, `full`, `guest`, `busy` |

A new kind of event goes into `atlasActivities` in `rooms.ts`: use kind `event` with `titles` by
language, and the client needs no change. Only add what everybody who walks into the room can see.

The read-only `/api/rooms/:id/preview` endpoint omits teleporter destinations, private door targets and gate access lists before caching the picture data. The map draws connections from the filtered links in its own response.

## Kept data

In the connected world database (`server/data/connected.sqlite`, or `CONNECTED_SQLITE_PATH`):

| Table | |
|---|---|
| `atlas_rooms` | Place of a room, and when somebody last built there |
| `atlas_visits` | Per wallet: public rooms it has been in, with the first time. The first time a wallet opens the map, the rooms it visited before are taken over from its achievements |
| `atlas_saved` | Per wallet: bookmarks |

Guests can be served the map to look at, but nothing is kept for them. "Last built" starts when this
feature is released: rooms nobody built in since have no date. Mining, gates that close and other changes that
are not building do not count. 3D texts are saved elsewhere and do not count either.

## Limits

| | |
|---|---|
| Rooms on the map | 600, core and official rooms first, then by likes. The list says how many are missing |
| Bookmarks | 200 per wallet |
| News | One shared pass every 2.5 seconds, and none while nobody has the map open |
| Rooms, names and links | Looked up again every 15 seconds, at once when the room list changes; the links of one room at most every 30 seconds, and only after a change |
| Whole map per player | At most once a second; opening faster is answered by the next pass |
| Pictures | One request at a time with a pause in between, only for islands in view and large enough. 110 are kept (48 on touch screens) |
| WebGL | One hidden renderer for all pictures, gone 30 seconds after the map is closed. Without WebGL the islands are drawn plain |

The address of a picture carries the time somebody last built there, so an unchanged room comes from the
browser's cache. Once a day it is asked for again, for the changes the map is not told about.

## Tests

`server/test/atlas.test.ts`, `server/test/atlasRooms.test.ts` (through `rooms.ts`),
`client/src/connected/atlas*.test.ts`.
