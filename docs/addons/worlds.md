# Games with a world of their own

Some games need the whole window, more than two players, or a place that looks nothing like Nimiq Space. These have a world of their own. People jump into the banner of the game, a hexagon opens around it, and they are in. They come one by one, without an invitation, and go home the same way, back to the tile where they stood.

Read [Make a game](making-a-game.md) first. This page says what is different. Two games to read:

| Game | Kind | Shows |
|------|------|-------|
| [big-bounce](../../addons/big-bounce/) | `bounce` | A place that is always open, two ways to play it, and moves that are felt before the server has answered |
| [hush](../../addons/hush/) | `dark` | Rooms that begin on the clock, walking with a finger or keys, and something the page itself does not know |

## What Nimiq Space does

| | |
|-|-|
| **In** | Through the banner, from the games menu, or with **Join** beside somebody who is in there. Alone, and at once |
| **The way there** | A hexagon opens into your game. The frame loads behind it |
| **Who meets whom** | People of all rooms, in halls of up to `lobby.most`. A newcomer goes into the fullest hall that has room. When all are full another one opens |
| **At the top** | You and the three who got furthest, with their pictures and points, and how many more there are |
| **Out** | **Back to Nimiq Space** in the top right corner, Escape, and the back button of a phone. It does not ask |
| **A lost connection** | They are kept for 20 seconds, also when the page is loaded again. After that they are back in their room |
| **In the room** | The banner shows who plays right now and the best mark. Who came from the games menu is seen jumping where they stood |

The room of a world cannot be entered in another way, found or built in. What is kept of it: best marks, some earlier runs, and the [recording](#in-a-session-replay) of the room while recording is on.

### Always open, or on the clock

Most kinds are always open. There is nothing to wait for and no end: `bounce` is one of them, see [Open places](open-places.md). **If your game can be one, make it one.**

A kind with **rooms** begins on the clock. In `dark` three rooms wait at any time, and one begins every minute.

- A newcomer waits in the first one that begins in 8 seconds or more. Your page already gets states, so let them warm up.
- At the top are the rooms, each with its clock and the people in it. One press goes into another one.
- Once a room has begun nobody comes in any more. Who leaves can come back into another one.
- When it is over Space shows the result, and in the same card the rooms that begin next. Nobody is sent home.

### Ways to play

A kind can have **modes**, such as `standard` and `infinite` in `bounce`. Each has halls, people and marks of its own. Your page shows them when somebody comes in (`choose` in [the state](#the-state)) and calls `place.mode` with the one they take. They can change it later in the same way. Until they have chosen they stand in the first one.

## The banner

Every game with a world of its own has one, 4 tiles wide and 3 high. Admins put it up in a room.

- **`banner.webp`** beside `addon.json`: 1536 × 1152 pixels, at most 200 KB. It holds 16 pictures of 384 × 288, four in a row, from the top left. After the last one comes the first one again.
- **`"banner": { "fps": 6 }`** in `addon.json`: 1 to 15 pictures a second. Also `floor`, from 0.4 to 1: how far down the picture the people stand who play right now. Without it they stand near the bottom.
- Nimiq Space writes the title into the top left corner, and under it the best mark, one for each mode. **Leave that corner calm,** and put no text into the picture.
- Large shapes. On a phone the whole banner is about as wide as a thumb.
- It is the first thing anybody sees of your game. Show what one does in it, not a logo.

## addon.json

The same as for other games, except:

| Field | |
|-------|-|
| `rules.lobby` | `{ "mode": "open", "most": 24 }`, or `{ "mode": "rooms", "most": 4 }` for a kind with rooms. `most` is how many fit into one hall, from 2 up to what the kind allows. **Every game has to work for one** |
| `banner` | See [above](#the-banner) |
| `strings` | Space shows only `title`. Nobody reads how it is played before it begins, so teach it in the first seconds |
| `budgets.callsPerSecond` | Up to 12. The server takes 12, and bursts of 24 |

### Kind `bounce`: one great cloth

Always open, with two modes, for up to 24 at a time. See [Open places](open-places.md#addonjson).

### Kind `dark`: caves without light

`capabilities`: `["session", "game.dark"]`. `calls`: `["dark.walk", "dark.call"]`. `lobby.mode` is `"rooms"`, and `most` is 2 to 4.

A fire burns down, and crystals keep it alive. A call runs through the ways as a wave and shows them for a moment. Hunters hear it, too, and they cannot be seen in the dark. When the fire has had enough crystals the floor gives way, into the next cave: larger, with more hunters, and a fire that burns faster. It is over when the fire is out.

| Setting | Values |
|---------|--------|
| `cave.size` | 13 to 27, odd: squares on each side of the largest cave. The first one has 13, and each has 2 more |
| `cave.hunters` | 1 to 6: how many there are at most. One in the first cave, and one more in each |
| `cave.fire` | 20 to 120: for how many seconds the fire burns when it is full |

The rules that are the same in every game of this kind:

- **Crystals.** Each somebody carries makes them slower and louder, up to 9. What they carry is thrown in within one square of the fire. The more at once, the more points: one is worth 1, two are worth 3, three are worth 6, times the number of the cave.
- **How many are needed** goes with the cave and with the number of people: 5 in the first cave for one, 10 for four, and never more than 12.
- **Seeing.** Everybody sees 3 squares far without a sound, a hunter from 5 squares, and what a call has reached for a moment. The server sends nothing that nobody has seen. Everybody has to see the same piece of the cave, 5.6 squares around them, whatever screen they have.
- **Hunters** go to what they heard. One that was seen and is in the dark again takes another way. They stay 2 squares away from the fire.
- **Caught:** the crystals are dropped, the fire loses some of its time, and after a moment they are back at the fire.
- **The ember,** from the second cave on: it makes somebody bright for 6 seconds, and hunters run from them. Touching one gives points.
- **Before it begins** people are in a small cave to warm up. Nothing there counts.

## space.js

On top of what every game has:

| | |
|-|-|
| `space.start({ state, news, view, resize, refused, close })` | **`state(s)`** comes when they come in, when they go to another hall, and after a lost connection. **`news(n)`** says what has happened since. **`view(yes)`**: whether players see your game now. `resize()` runs when `space.inset` changes |
| `space.time` | The clock of the place now, in milliseconds. All times in `game` are on it. Use it instead of a clock of your own |
| `space.inView` | The same as `view`, as a value. Begin only when it is true: the hexagon may still be opening |
| `space.me` | Your ref in this hall. In another hall it is another one |
| `space.faces` | Pictures of the people, by `face` in `state.players` and `id` in `state.marks`, for `drawImage`. A picture can come later than the player, so ask for it when you draw |
| `space.inset` | `{ top, right, bottom, left }`: what the bars of Space and the edges of the screen take. In CSS: `var(--top)`, `var(--right)`, `var(--bottom)`, `var(--left)` |
| `space.volume` | 0 to 1, what the player has chosen in Space |
| `space.replay` | See [In a Session Replay](#in-a-session-replay) |
| `stage(canvas, picture)` | A sharp canvas for the whole window. `picture(g, view)` draws one picture in CSS pixels. `view` has `width`, `height`, `now`, `dt`, and `left`, `top`, `right`, `bottom`: the part that no bar covers |
| `tones()` | Sounds without files: `tone()`, `noise()`, `hold()`. They keep to the player's volume |
| `calm`, `touch` | Whether the player asked for less motion, and whether they steer with a finger |

## The state

| | |
|-|-|
| `phase` | Always `"playing"` |
| `players` | `{ ref, name, here, points, face }`: the people in this hall. `ref` is `p1`, `p2` and so on. The numbers go on rising, and nobody gets one that somebody had before. `here` is false while the connection is lost |
| `game` | Of the kind, below |
| `marks` | The best of today and the best ever, for this mode: `{ id, name, points, ever, ref }`. `ref` when they are in this hall right now |
| `earlier` | Up to four runs of people who are not here now: `{ id, name, points, days, run }`. Empty when the kind keeps none |
| `best` | Yours: `{ today, ever }` |
| `visitors` | How many people were here today |
| `modes` | Only for a kind with modes: `{ id, mine, people, best }`. `people` are `{ name, face }`, `best` is a mark or null |
| `choose` | Only with `modes`: true until this player has chosen one |

`news` has `game`, `players`, `marks` and `modes`, each only when there is something new. The last three are whole, and `space.state` already has them. News comes up to ten times a second.

Space shows the rooms, their clocks and the result itself, so your page is not told about them.

`game` in `bounce`: see [Open places](open-places.md#the-state).

`game` in `dark`. News has `now` and the parts that are not as they were:

| | |
|-|-|
| `now`, `startsAt` | The clock of the place, and when the game begins on it. Count in by yourself |
| `depth` | The number of the cave. 0 is the small one before it begins |
| `size`, `map` | Squares on each side, and one character for each square, row by row from the top: `.` seen, `?` the way goes on there, `#` a wall or not known. **Draw `#` as nothing: the page is never told which one it is** |
| `fire` | `{ x, y }` |
| `fuel` | `{ ms, at, burns, most }`: it had `ms` left at `at`, and burns `burns` times as fast as the clock goes. `most` is a full fire |
| `need`, `got` | Crystals that the fire needs in this cave, and has |
| `nextAt` | 0, or when the floor has given way and the next cave begins |
| `crystals`, `ember` | `{ x, y }`: only those that somebody has seen. `ember` can be null |
| `people` | `{ ref, color, x, y, dir, want, at, step, carry, out, bright, near }`. On their way from `x, y` in the direction `dir` since `at`, in `step` milliseconds. `want` is where they turn next. `color` is 0 to 3. `out` (caught) and `bright` are 0, or until when. `near` is how many squares away the nearest hunter is, at most 9 |
| `hunters` | `{ id, x, y, dir, want, at, step, hunts }`: only those that somebody sees right now |
| `waves` | `{ id, x, y, at, reach, by }`: from `x, y` since `at`, 55 milliseconds for each square. `by` is null for the growl of a hunter |
| `over` | The fire is out |

## Calls

| Call | Arguments |
|------|-----------|
| `place.mode` | `{ mode }`: one of `modes`. For every kind with modes, and not named in `calls` |
| `dark.walk` | `{ dir, t }`: 0 stand, 1 up, 2 right, 3 down, 4 left. It goes on until you send another one. Walls don't matter: they turn at the next corner where it is possible |
| `dark.call` | `{ t }`. Again after 0.9 seconds |

`t` is `space.time` as a whole number, at the moment of the press. The server goes back to that moment, up to 600 milliseconds, so that nobody has a disadvantage from a slow connection. Your page moves its own player at once, by the same rules: see [rules.js](../../addons/hush/frontend/rules.js).

For the calls of `bounce` see [Open places](open-places.md#calls).

## In a Session Replay

Admins can look at what a player saw when something went wrong. Your page is opened again for that and gets the states and news of then. For most games it works when you do these three things:

- Take the time from `space.time`, `view.now` or `performance.now()`, never from `Date.now()`. In a replay the clock can stand still, go faster and jump.
- When `space.replay` is true take nothing from fingers and keys, and draw `space.me` from the news like everybody else.
- Do not ask for a mode. `choose` and `modes` are missing, `earlier` is empty, and every call is answered with `not-now`.

## Make it work on every screen

- **Draw to the edge, and put nothing that matters outside `view.left` to `view.right` and `view.top` to `view.bottom`.** On a phone held upright the bars are at the top. On one held sideways people are at the left and the way out at the right.
- Try 390 × 844, 360 × 600, 785 × 362, 667 × 320 and 1280 × 720, and turn the phone in the middle of a game.
- **When it matters how much somebody sees, show the same piece of the world on every screen,** and fill the rest with what helps nobody.
- Buttons of 44 pixels or more, where thumbs are. Everything that a finger does also works with keys.
- A finger can come down anywhere, and a second one while the first is still there. Use `pointerdown`, `pointermove`, `pointerup`, `pointercancel` and `setPointerCapture`.
- Draw between two messages, and show your own player where they will be: 200 milliseconds feel like glue.
- What moves fast, shakes or flashes: not with `calm`.
- Don't draw the list of people, the rooms, the result, or anything that looks like a way back. Space does.
