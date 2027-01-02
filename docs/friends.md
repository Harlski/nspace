# Friends and parties

Wallet players can be friends, see which friends are online, and meet in a party. Guests and stream windows take no part.

| Part | Where |
|------|-------|
| Rules, parties, limits | [`server/src/connected/friends.ts`](../server/src/connected/friends.ts) |
| Tables (`friends_*`) | [`server/src/connected/friendsStore.ts`](../server/src/connected/friendsStore.ts), in the shared `connected` database (`CONNECTED_SQLITE_PATH`) |
| Room code: presence, sending, going along | [`server/src/rooms.ts`](../server/src/rooms.ts) (search for `friends.`) |
| Window and cards | [`client/src/connected/friends.ts`](../client/src/connected/friends.ts) |
| Tests | `server/test/connectedFriends.test.ts`, `server/test/connectedFriendsRooms.test.ts`, `client/src/connected/friends.test.ts` |

## Switch

**Admin → Settings → Together → Friends** has three positions: Off (default), Admins, Everyone. It takes effect at once. When it closes, parties end and nobody can ask, invite or travel along. Friend lists and settings are kept, and who chose to be hidden stays hidden.

## Rules

- **Nobody is moved by somebody else.** The leader of a party can only ask. A member goes when they press the button themselves, and only to the room name that button showed: if the leader went on meanwhile, the server refuses and the member can choose again.
- **Both sides agree.** A friendship starts when the request is accepted, or when both ask each other. Either one ends it for both.
- **A no is quiet.** After a decline, or after being removed, that player cannot ask again for 7 days. They get the same answer as for a player who takes no requests.
- **Private rooms stay private.** No message carries a room id (for a private room that is the join code). Friends and party members only get the name of a public room they may enter. This also holds when the viewer owns the room or is an admin.
- **Going to the leader is free.** It does not use one of the daily visits of the Online menu. Going to a friend with **Go** does: it is the same `joinPlayer` as in the Online menu.
- **All usual checks apply** to both: Mosquito Tag rounds, fights in the Wilds, closed rooms, and places you must reach yourself (maze, tutorial, Overspace, later Wilds zones).

## Into a game with friends

- A friend who is in a game of the [Experience Hall](experience-hall.md#the-lobby) has it below their name: "Playing Crossfire", or "Waiting for others in Crossfire". **Join** leads to them (`hall` message `to`).
- **Play together** (behind ⋯) is there for a friend who is online and can be asked. Choose a game: this player is in it at once, and the friend gets a card with **Join**. Nobody is moved by it.
- In a game, friends who are online stand in the list behind the count at the upper edge, also when they are somewhere else in Space.
- Only what the friend allows is shown (`game` and `waits` in `friendsState`, from `gameOf` in `hall.ts`), as for the name of their room. `between(viewer, other)` in `friends.ts` is the one place that says whether somebody may be asked, only seen, or neither.

## Availability

One setting per player, `open` by default. It also applies to the Online menu and to `joinPlayer`.

| Setting | Shown as online to | Who may go to them | Invites, cards and arrivals |
|---------|--------------------|--------------------|-----------------------------|
| `open` | everyone | everyone | yes |
| `friends` | friends | friends, and their party | yes |
| `busy` | everyone | nobody | no, also none to games |
| `hidden` | nobody | nobody | no invites; requests still arrive |

Players in the same room always see each other, and party members always see who of the party is online. A refused visit to a hidden player looks the same as to somebody who is offline. `hidden` covers the lists, not everything: the total number of online players still counts them, and a whisper still reaches them.

Two more settings: take friend requests or not, and arrival messages for favourites, all friends, or never (default). An arrival is announced once per 10 minutes at most, only after 5 minutes away, and not in the first 2 minutes after a server start.

## Parties

- Live in memory only; a server restart ends them.
- Only friends can be invited, by the leader. The first invite starts the party. An invite is open for 2 minutes.
- A lost connection keeps its place for 2 minutes. After that, or when the leader leaves, the longest member who is online leads.
- A party of one without open invites is over.
- Members see the name of the public room their leader is in. A leader who is `busy` or `hidden` cannot be visited.

## Limits

| What | Limit |
|------|-------|
| Messages per player | 12 at once, then 2 per second |
| Friends | 200 |
| Open requests | 20 sent, 100 received; they end after 30 days |
| New requests | 20 per hour; the same player gets a card at most once per hour |
| Party | 8, open invites included |
| Open invites to one player | 5; the same friend at most once per minute |
| Asking the party to come | every 20 seconds |
| Players in **Find players** | 100 |

## Messages

From the client, all with `type` first: `friendsList`, `friendsPeople`, `friendsAdd` / `friendsAccept` / `friendsDecline` / `friendsCancel` / `friendsRemove` / `friendsInvite` / `friendsInviteCancel` / `friendsKick` `{ address }`, `friendsFavourite` `{ address, on }`, `friendsSettings` `{ availability?, requests?, arrivals? }`, `friendsInviteAccept` / `friendsInviteDecline` `{ id }`, `friendsLeave`, `friendsMeet`, `friendsTravel` `{ place, destination }`. The server changes the opaque destination token on every leader move or change of leader, including moves between rooms with identical names.

From the server: `friendsState` (everything the window shows; sent on connect, on request and after a change), `friendsPeople`, `friendsNotice` `{ key, tone, name? }` (`key` is a Message Catalog key), `friendsRequest`, `friendsArrival`, `friendsMeet`. A refused `friendsTravel` also gets `joinRoomFailed`.

The Player Menu shows the number of pending friend requests. Choose a friend’s extra actions to visit their home. The window asks for the list every 5 seconds while it is open. Changes of a friend's room are not pushed.

## For other features

`areFriends(a, b)` from `server/src/connected/friends.ts` takes addresses in any form and is false for guests.
