# Open places

A place is always open. People come in one by one, play for themselves among the others, and go when they like. Nobody invites, waits, counts in or reads a result.

Read [Make a game](making-a-game.md) and [A world of its own](worlds.md) first: the window, the banner, `space.js`, the state and the advice for screens are there. This page has the kind `bounce`, and what makes a place good. One game to read: [big-bounce](../../addons/big-bounce/).

## addon.json

| Field | |
|-------|-|
| `rules.lobby` | `{ "mode": "open", "most": 24 }`: 2 to 24 in one hall. **It has to be good with one, too** |
| `banner.floor` | Where people stand in your picture, from the top: 0.4 to 1. There they jump when somebody jumps in the game |

### Kind `bounce`: one great cloth

`capabilities`: `["session", "game.bounce"]`. `calls`: `["bounce.rest", "bounce.air", "bounce.land"]`.

The cloth throws everybody up. Hold to tuck in and turn, let go to fall straight. Who lands on their feet is thrown higher, who does not starts again at the bottom. Whoever lands makes a wave, and others can ride it. Lights hang in the sky: what they do is for players to find out, so do not explain them. The highest point is what counts, in tenths of a meter.

| Setting | Values |
|---------|--------|
| `cloth.width` | 30 to 80 meters |
| `cloth.lights` | 0 to 60, a multiple of 3: they hang in threes, and each moves on after half a minute. Only for `standard` |

There are two [modes](worlds.md#ways-to-play), which every game of this kind has. Name them in `strings`:

| Mode | |
|------|-|
| `standard` | More turns and cleaner landings throw them higher, and each meter takes more than the one before. The best runs are kept for 30 days and shown to others as [earlier runs](worlds.md#the-state) |
| `infinite` | There is no upper limit. They turn faster than can be seen. Just above the cloth time nearly stands still for them, so that they can see how they lie and turn a little further until they are upright. Each clean landing multiplies the height, and the higher they are the straighter they have to land. Only marks are kept, no runs to be shown |

In `infinite` heights lie closer and closer together above 40 meters: each time twice as high is 5 meters further up in the world as it is drawn. Lights hang at every height, and there is another kind of them with each doubling.

## The state

What every world has is in [Games with a world of their own](worlds.md#the-state). `points` and marks are tenths of a meter: 342 is 34.2.

`game` in `bounce`:

| | |
|-|-|
| `now` | The clock of the place in milliseconds: `space.time` goes on from there. All times are on it |
| `mode` | `standard` or `infinite` |
| `width` | The cloth goes from `-width / 2` to `width / 2` |
| `seed`, `lights` | Where the lights are follows from these: `lightAt` in [rules.js](../../addons/big-bounce/frontend/rules.js), and `lightIn` in [endless.js](../../addons/big-bounce/frontend/endless.js) |
| `people` | `{ ref, rests, n, at, v, from, x, glow, best, spun, air }`: the jump they are in, when and where it began, how fast and at which angle, and what they have held in it so far. In `infinite` `v` is the height of the jump in meters. `spun` counts the turns of this run |

In `news`, `game` is `{ now, what }`. `what` is a list, and `k` says what it was:

| `k` | |
|-----|-|
| `here`, `gone` | Somebody came, with everything in `people`, or left: `{ ref }` |
| `rest` | They stopped jumping: `{ ref, x }` |
| `up` | They landed, and were thrown up again: `{ ref, n, at, v, from, x, glow, best, spun }`, and of the landing `how` (`perfect`, `good`, `wobble` or `crash`), `turns` and `wave`. The first jump has no landing |
| `air` | They held or let go: `{ ref, n, ms, on, x, dx }` |

## Calls

| Call | Arguments |
|------|-----------|
| `place.mode` | `{ mode }`: `standard` or `infinite` |
| `bounce.rest` | `{ on }`: 0 begins to jump, 1 stops |
| `bounce.air` | `{ n, ms, on, x, dx }`: `ms` after the throw they held (1) or let go (0), where they are and how fast they drift. Only so that the others see it: it counts for nothing |
| `bounce.land` | `{ n, held, x, lights, wave }`: the jump is over. `held` are the times in it when they held and let go, in turns. `lights` are those they flew through, `wave` is 1 when they rode one. **The server works out the rest** |

`n` is the jump, from `up`. The page works a jump out by itself, with the formulas in the two files above, and the server does it again. They have to be the same, so copy the files and leave the numbers as they are.

## Make it good

- **A first success within three seconds,** and nothing that can go wrong before that.
- **Answer the finger in the next picture,** not when the server has answered.
- **Falling costs the run and nothing else.** Under a second later they play again, without a button.
- **One number, and a mark in sight.** Not a list with ranks.
- **Few words:** at most one at a time, where the player looks already.
- **Choosing how to play is a press on a picture,** not a page to read. Show who is in there and the mark to beat.
- **Others are company.** Nobody can stand in anybody's way or take anything. Draw four of them well and the rest as shapes, and make them a third as loud.
- **Earlier runs are not people.** Draw them so that nobody takes them for somebody who is here.
