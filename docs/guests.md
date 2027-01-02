# Playing without an account

Somebody who opens nimiq.space for the first time is one button away from playing. They get a picture and a name, press **Play**, and are in a game: [the first games](#the-first-games) need no room, no banner and no title before them. Out of these they come into the **Arcade**: a room with a banner for every game that is open. They walk up to one, or press it, and jump in. At the top of the Arcade is a gateway to the rest of Nimiq Space, and that takes an account.

The games they can play can also be played [in a post on X](games-in-posts.md), without even coming here, and so can [the Arcade itself](games-in-posts.md#nimiq-space-x-arcade): people in a post stand in the same room as people on the website.

Guests of a **Play Space** (`/join/…`) are something else and work as before. They come by a link and stay in the room they were invited to. In code, `isArcadeGuest` is only true for guests of the Arcade.

| Part | Where |
|------|-------|
| Who is a guest, and which kind | [`server/src/guests/ids.ts`](../server/src/guests/ids.ts) |
| Sessions: `/api/guest/status`, `/api/guest/start` | [`server/src/guests/sessions.ts`](../server/src/guests/sessions.ts) |
| What a guest may do, and where they may be | [`server/src/guests/rules.ts`](../server/src/guests/rules.ts) |
| Names | [`server/src/guests/names.ts`](../server/src/guests/names.ts) |
| How the Arcade is laid | [`server/src/guests/arcadeRoom.ts`](../server/src/guests/arcadeRoom.ts) |
| Room code | [`server/src/rooms.ts`](../server/src/rooms.ts) (search for `guests:`) |
| What the browser knows about its guest | [`client/src/guest/session.ts`](../client/src/guest/session.ts), and [`bests.ts`](../client/src/guest/bests.ts) for their results |
| The front page | [`client/src/guest/front.ts`](../client/src/guest/front.ts), with [`client/src/ui/front.css`](../client/src/ui/front.css), which the login has as well |
| The first games | [`client/src/guest/firstGame.ts`](../client/src/guest/firstGame.ts), with [`bounceTable.ts`](../client/src/guest/bounceTable.ts) for Big Bounce, [`hallTable.ts`](../client/src/guest/hallTable.ts) for the games of the hall, and `firstGame.css` |
| Their pictures on the front page, beside a game and after it | [`client/src/guest/gameTiles.ts`](../client/src/guest/gameTiles.ts), [`posters.ts`](../client/src/guest/posters.ts) |
| Levels, presents and hats | [`levels.ts`](../client/src/guest/levels.ts), [`gifts.ts`](../client/src/guest/gifts.ts), [`found.ts`](../client/src/guest/found.ts), [`hats.ts`](../client/src/guest/hats.ts) in `client/src/guest/` |
| Rusty, the robot | [`robot.ts`](../client/src/guest/robot.ts) on the cloth, [`slideRobot.ts`](../client/src/guest/slideRobot.ts) on the ice |
| The gateway | [`client/src/guest/gateway.ts`](../client/src/guest/gateway.ts), and [`swirl.ts`](../client/src/guest/swirl.ts) for how it looks |
| What is on the screen of a guest | [`client/src/guest/hud.ts`](../client/src/guest/hud.ts), `visitor.css` |
| Signing in from the game | [`client/src/guest/signIn.ts`](../client/src/guest/signIn.ts), and [`stay.ts`](../client/src/guest/stay.ts), which keeps the room on the screen |
| Names in a crowd | [`client/src/guest/crowd.ts`](../client/src/guest/crowd.ts) |
| Tests | `server/test/guests.test.ts`, `guestRooms.test.ts`, the end of `hall.test.ts`; `client/src/guest/*.test.ts` |

## The switch

**Admin → Settings → Together → Guests** (`guestMode`): Off (default), Admins, Everyone.

- **Off:** the front page is the login, as before. There is no Arcade.
- **Admins:** `/?play=guest` lets an admin who is signed in try it as a guest. That guest sees games that are open to admins, too. Everybody else notices nothing.
- **Everyone:** the front page leads into the Arcade.

Only games that everybody can play have a banner there: the switches of the [Experience Hall](experience-hall.md#switches) and of the community games count here as well. When none is open, guests cannot come in, and the front page is the login.

Turning it off ends the visits of guests, with a message on the front page. Players who are in the Arcade go to the Hub.

## The front page

| Who comes | What they see |
|-----------|---------------|
| Somebody new | A game that already goes on behind a card, with their face in it: their picture and name, **Play**, what they agree to, and **I have an account**. Beside it are the other games as pictures |
| A guest who has been here and agreed to the terms as they are now | The game, without a card |
| Somebody with an account in this browser | The login, with **Play without an account** below it |
| Nimiq Pay, `/join/…`, `?room=`, `?stream` | As before |

The page waits 2.5 seconds at most for the answer whether guests can play. Without one it shows the login.

**Nothing is recorded before Play.** Play is where they agree to the Terms and the Privacy Policy, so nobody is in the game, and nothing is written about them, before that. The first games come before the server knows them at all: these run in the page alone, and `/api/guest/start` is only asked when they go on into the Arcade. `/api/guest/start` refuses whoever has not agreed to the version that is live (`428`). The version is in their session, and with each of their visits in the event log (`session_start`, `terms`). When the documents change, guests see the card again.

## The first games

Play leads into a game, and not into a room with games. The one that goes on behind the card is the one they are in after the press: it is the same jump, so nothing begins anew. A press on one of the pictures leads into that game instead.

- **Which ones, and in which order,** the server says: `first` in the answer of `/api/guest/status?new=1`. Big Bounce is first, then Slide, Overboard, Crossfire, Skid, Paint Rush, The Vault, Blend In, Hidden Path and The Long Run (`FIRST_GAMES` in `rooms.ts`). Only those with a banner in the Arcade are in it, so a game comes and goes with its switch. When it is empty, or the first one cannot be shown, the Arcade is behind the card and Play leads there.
- **They run in the page,** as [in a post](games-in-posts.md), with the same rules as everywhere. No connection is needed and nothing is sent. Their best results are kept like those of every guest.
- **The Arcade gets ready below them,** so **More games** leads into it without a wait.
- **On the front page** are the first eight besides the one behind the card, in two rows on a phone. Where there is no room for eight (a phone held sideways, a narrow window on a computer) it is six.
- **Something else is always in sight:** five pictures beside the game in a wide window, and one in the corner of Big Bounce from the fourth level on, or after a fall from ten meters. After a run the next game is there, large and moving, with four more. What they have not seen yet comes first. What comes next is loaded while they play.
- **The small pictures are posters** with themselves in the middle of them. They are drawn in the browser. A new game needs one in `posters.ts`, and its rules and its world in `GAMES` of [`post/games.ts`](../client/src/post/games.ts).
- **The end of a run** is drawn in what the pictures below it leave free (`foot` in `worlds/world.ts`).
- **No rules before the first run.** In games with a way to move that has to be told, one line says it until they move.

A guest who comes back does not see them: they are in the Arcade at once. They are not there in a post on X either, nor for somebody who comes by a link into a game.

### Big Bounce as the first game

The cloth is the one from a post. What is added is only here, for whoever plays alone from the front page:

- **Levels.** At the height of the next level hangs a row of balloons. Whoever gets that high bursts them. There are 19, from 5 to 150 meters (`LEVELS`). The bar beside their height shows how much of it the jump gets.
- **Other places.** Every second level they come out of the balloons somewhere else ([`places.js`](../addons/big-bounce/frontend/places.js)). With others, everybody stays on the meadow.
- **Presents.** One hangs in the sky every few jumps, always at a height that the next jump gets to, with a [hat](#hats) in it.
- **Rusty,** a robot, jumps beside them. He stays near them, and when he is ahead he turns once too often and lands on his head. He jumps by the same rules, has the face of a robot, and is never counted as somebody who plays.

### Slide as the first game

It is a race against Rusty for 60 seconds, by the rules for two. He sees the whole room and still takes a wrong way now and then: more often when he is ahead, hardly when he is behind. Whoever does nothing at all loses, and he is easy enough for somebody who plays for the first time. The points of a race are others than those of a run alone, so they are not kept as a best result.

Presents wait in the doors of the rooms 1, 3, 5, 7, 10, 13 and 17.

### Hats

There are twelve, and they come in one order. The last one they got is on their head at once, in every first game and on the posters. Only Big Bounce and Slide have presents. This browser keeps them (`nspace_guest_hats_v1`), and nobody else knows. They are in the first games only: in the Arcade, and for players with an account, there are no hats.

## Sessions

- The server makes up the id, and with it the picture and the name. `status?new=1` hands out who somebody would be as a session that has already run out, so it is no login. `start` takes it back as `before` and makes a real one, for 12 hours.
- A guest who comes back sends their old session as `before` and is the same guest, however old it is. It is signed, so nobody can say that they are somebody else.
- **To the rest of the HTTP API a guest has not signed in.** `forgetGuestLogin` takes their login off every request that is not to `/api/guest/`, before any other route sees it. A new route needs no check for guests.
- Whoever signs in gets a new session of their own. Nothing moves from the guest to the account.

## What guests can do

They walk, wave, block somebody, say one of the emojis of the wheel over their head, and play. The list is in `rules.ts` and it is a list of what is allowed: **a new message is closed to guests until somebody adds it there.** For what they may not do they get `guest_sign_in`, and the client opens the window to sign in.

They can be in the Arcade, in games of the hall and in worlds of community games. `teleportPlayer` and `addClient` check that once more, so a door, a friend or a command that somebody adds later cannot take them anywhere else.

What they do not have: chat, whispers, a profile, a name of their own, rooms, building, mining, NIM, friends, the forum, a place on a leaderboard. The client hides all of it. On their screen are:

- **Sign in.**
- **How many people are online** (`guest.online`), guests and players together. It is there from three people on, because a smaller number says that nobody is here, and goes when fewer than two are left.
- **The emojis, and a switch for the sound** beside them. Music and effects go off and on with one press.
- **Their picture,** with sound, language and blocked people.

## Games

- **Alone:** every game. Their best results are kept in the browser (`nspace_guest_bests_v1`) and nowhere else. They see the boards of everybody else on the [title of a game](experience-hall.md#the-title-of-a-game), with their own best below. There is no place for guests on them: a guest costs nothing, so nobody could tell who really got there.
- **The Daily Challenge** takes an account, as its one try would be worth nothing.
- **With others:** only people with an account invite. Whoever invites has a switch **Let guests in**, which is off. Only then do guests see that game at all, and can join it. They never see that other games are waiting.
- **For everybody else, games with guests stand apart,** under **With guests** below the others. Pressing **With others** never leads into one.
- **With a link** (`/?join=<code>`) they get into that one game also while **Let guests in** is off. See [A link into it](experience-hall.md#the-lobby).
- **Signing in before the countdown** keeps their place in the invite.
- **A shared replay** (`/?replay=<code>`) is shown before the front page, to anybody. Its **Play** leads to the card for guests and into the Arcade.
- An invite is never passed on to a guest. When the last person with an account leaves, it is over, and the guests are told.
- A win counts when somebody else with an account was in the game.
- **Big Bounce and Hush** have no invites. Guests share halls with other guests, apart from everybody else.

## The Arcade

The server lays it (`arcadeWith`) and never saves it. A way leads down from the gateway, with a banner on each side at every step, so a phone held upright shows two games side by side. It grows and shrinks with the games that are open, also while people are in it.

- 100 people are in one Arcade. After that the next one opens (`arcade-2` to `arcade-4`). They look the same.
- People arrive along the way below the gateway, spread out, with games on both sides.
- With more than eight others in the room, only the four nearest guests have their name on the screen. A press on anybody still says who they are.
- One press on a banner anywhere on the screen walks there and jumps in.
- The gateway is a floor of small golden hexagons that come loose and wind their way up. It looks the same from all four sides that the room can be turned to. The server only lays the four tiles below it and a piece of wall at either end.
- Players with an account can visit it from **Rooms**. Walking into the gateway takes them to the Hub.
- **The login lets them choose where to begin:** a thin switch below **Play** with **Hub** and **Arcade**. It is only there while the Arcade is open for that account. The browser remembers it (`nspace_start_place`), and it goes to the server as `start` when the game connects ([process.md](process.md)). Links to a room, and the way back into a game that goes on, come first.

A guest who walks into the gateway is asked to sign in. Once that has worked they are in the Hub, where they were going. If they close the window, they are where they were.

## Signing in

Whoever presses **Sign in** anywhere else stays where they are. The room does not leave the screen, they stand on the same tile, and the rest of the game appears around them. Out of a game they come to the Arcade.

- The game starts again for the account. The one that ran for the guest goes on as a picture (`keepRoom`) until the new one has drawn the same room. It keeps its frame, so the bars beside it stay as they are.
- Meanwhile the face of the player turns over like a coin with a golden back ([`faceTurn.ts`](../client/src/guest/faceTurn.ts)). The two games change places while the back is in front, and then it turns once more to the new face, and the name appears. Both draw it from the same clock. With reduced motion one picture fades into the other.
- What the guest had on the screen fades out, and the rest of the game fades in once the room is there (`letterbox--arriving`). That is the same for everybody who comes in from the login.
- The client says who it was (`was`, a guest's address), and the server looks up where that guest stood (`placeOfGuest`). It only takes guests of the Arcade and only leads into the Arcade, and only while the Arcade is open for that account.
- Somebody new in Nimiq Pay goes to the first steps, as after any other sign-in.

## Limits

| | |
|---|---|
| `GUESTS_MAX` | So many guests play at once. Default 200. After that the front page says that it is full |
| `GUESTS_PER_IP` | So many of them from one address on the internet. Default 12. It is only checked for the game connection: requests to the website all come from the same addresses |
| Runs | Guests have their own budget of games that run at the same time, so they cannot take the places of players with an account |
| 15 minutes without a touch | Back to the front page |

Measured with 100 guests on one computer who all walk all the time: about a quarter of one processor core on the server, and about 58 KB per second to each of them. That is the same as for 100 players in any other room.

## In the numbers

- Guests are not in the number of players online or in the list of them. `onlineCount` has them apart, as `guests`.
- They are left out of the statistics about players (`isArcadeGuest` in `analytics-service`), or everybody who has a look would be a new player. The hourly message to Telegram has one line about them.
- Session replay and room recordings have them like everybody else. An AI gets their play without a name, as for everybody who has opted out.

## Later

Rooms by category that guests can go to, and games made by players in the Arcade, are ideas and not built. Both start in `guestMayBeIn`.
