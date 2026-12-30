---
status: accepted
---

# Rooms are recorded by keeping what the server told them

Session replay ([ADR 0031](0031-session-replay.md)) follows one player through a room drawn **as it is now**. Gold blocks never change during playback, so somebody mines a block that is drawn as Spent, or finishes one that stays gold. The cause is wider than gold blocks. The Event Log is written per player, by hand, at each place that thought of it. It has no line for a block coming back, for a gold room starting or for what a removed block looked like, and every new feature has to remember to add its own.

We want to look back on a room as it was, with everyone in it.

## Decision

**Record.** The game keeps the messages it already sends to a room, once per room, before they are cut down per viewer. Playback starts from a **Keyframe** and applies the messages after it. Whatever players could see is recorded, including features that do not exist yet. The Event Log stays as it is: what one player did and tried, for analytics and Snags.

**Every kind of room.** A room is more than its blocks and players: a ball, a match clock, trees and enemies in the Wilds, land zones, a maze countdown, mannequins, a game over two heads. A Keyframe holds these in `also`, as the messages a player who came in now would get (`recordingAlso` in `server/src/rooms.ts`). The Wilds send each player their own view, so `server/src/replay/wildsTold.ts` puts these together into one for the room and keeps apart what only one player sees, such as which gates are open for them. The viewer has one part per kind of room (`client/src/replay/rooms/`) that draws it with the game's own code.

**Worlds of games.** In a [community game with a world of its own](../process.md#community-games) each player gets messages for themselves: a state when they come in, and news. So the server writes two lines for the recording that nobody is sent (`HallMsg` in `server/src/communityGames/places.ts`): `addonHall` has all of a hall (who is in it, points, marks and the state of the game), when somebody comes in, every 10 seconds and when a recording begins. `addonHallNews` has what changed since. A replay starts from the last whole hall before the moment and applies the news after it. The state is the one that every page gets, so a hunter that nobody saw is not in it. Names are written as `displayName`, where the code that takes names out looks for them. After 90 days nothing of these lines goes to `history/`: they say nothing about how a room changed.

**Games in the Experience Hall** are the one kind of room that is recorded whatever the switch says. Nothing else in the log shows what is played there, and it is only ever a few people in a room. A run is told to each player on its own, so the server writes lines for the recording that nobody is sent (`server/src/hall/kept.ts`): all of the run once, and then what is new in it, with what only one player was told. We keep those states and not the seed with the inputs, for the reason below. The viewer feeds them to the game itself ([experience-hall.md](../experience-hall.md#in-session-replay)).

**What players did.** Goals, matches, fights, things gathered, achievements and purchases are **Deeds**. They are read from the messages the game sends anyway, in one place (`server/src/replay/deeds.ts`), and go into the Event Log. So a visit says "Beat a green slime" even where no room was recorded.

**Play.** The Analytics Service turns a recording into spans per player and per block ("Spent from here to there"). The viewer looks up any moment in them, so it can still jump anywhere. The recording is kept as written; the spans can be made again when we learn a better way.

**Play goes on.** Writing is buffered and off the tick. When it cannot keep up, the recording gets a marked gap and the game is left alone.

**Old visits** are rebuilt from the Event Log as today, now with Spent blocks and Co-presence worked out from everybody's lines. The viewer says which it shows: *recorded* or *rebuilt*.

**Pointer Trail and Player View.** The client also sends, every five seconds, where the mouse was over the room, which part of the room was on screen, which windows were opened, whether the tab was in front, and how smoothly the game ran (`client/src/playTrace.ts`). Points are thinned out to tenths of a tile before they leave the browser. This goes into its own file, not into the Event Log: only replay reads it, and it is deleted much sooner. Nothing is collected unless the server asks for it in `welcome`.

**How long.** Everything lies below the Event Log folder, so the Analytics Service can read it without a new volume. `server/src/replay/retention.ts` runs every six hours:

| What | Where | Kept |
|---|---|---|
| Pointer Trail, Player View | `trace/` | 30 days |
| Room Recording | `recordings/<day>/` | 90 days, then rewritten to `history/`: how the room changed, without who did it |
| Moment | `moments/<id>/` | until an admin deletes it; after 90 days without the names, wallets and messages of everybody who did not agree to be in videos |

The Privacy Policy states these times. Change both together.

**Moments and Clips.** A Moment copies its part of the recording, so it stays when the recording goes. A Clip is made in the admin's browser: the viewer draws the Moment picture by picture on a clock of its own and WebCodecs turns it into an MP4. Players who did not agree to be in videos (`/api/player/choices`) get another picture, no name and no messages. Admins who were invisible are not in it.

## Considered options

- **Log more kinds in the Event Log.** Rejected as the way to a complete world: it is what produced the gap, one forgotten line at a time. Still right for attempts and refusals.
- **Positions every tick.** Still rejected (ADR 0031). One message per walk says the same.
- **Record inputs and run the game again.** Rejected: timers, chance and balance checks make a second run end differently.
- **Record the screen.** Still rejected. One view, large files, and more about a person than we need.

## Consequences

- A recording holds everyone in a room, so it is system admins only, like replay. Whispers are not room messages and are never in it. Invisible admins are marked and left out of Clips.
- Messages need a version, because old recordings outlive the message shapes.
- A test must hold a recording against what a connected client ended up with. That is the only thing that proves it is complete.
- A new thing in a room records itself from the first message about it, but a recording that starts later only has it if it is also in `recordingAlso`.
- Not in a recording: menus and other windows, what is in a player's Wilds bag, the story text and small picture after a knockout, and anything sent to one player that is not about the room. Damage numbers are in the viewer but not in Clips.
- A Clip is made of the picture of the room, so there are none of the worlds of games.
- What a player did in the Experience Hall is drawn by the game as it is now. A change to the shape of its view must still read recordings of the last 90 days.
- Without a recording, the Wilds are an empty map and a match has no ball. The viewer says so.
- Rooms with nobody in them are not recorded. A Keyframe is written when somebody enters.
- Off by default until its cost on the live server is known, except for the Experience Hall (at most 1.9 MB for an hour of play with four): `roomRecordingEnabled` and `playTraceEnabled` on `/admin/settings`. Recording also stops by itself when less than 2 GB of disk is free.
- `data/` grows, and every deploy copies it. Backups keep a recording longer than the folder does; the Privacy Policy says so.
- `history/` is written but nothing shows it yet.
- Recordings are personal data until names, wallets and chat are taken out. Only then may they join the permanent world history the Privacy Policy describes.
