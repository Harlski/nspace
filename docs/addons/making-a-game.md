# Make a game

Players start your game from the Games Wheel, or by tapping somebody, and play it in a small panel while both stay in the world. You write what the board looks like. Nimiq Space does the rest: invitations, names, turns, clocks, reconnecting, watching, the result, showing the room who won, and Rematch.

Does your game need the whole window, more than two players or one alone? Read this page, then [Games with a world of their own](worlds.md). People go there one by one, without an invitation. If everybody plays for themselves among the others, make it an [open place](open-places.md): nobody has to wait there.

Five games to read first, all made with nothing but what is on this page:

| Game | Kind | Shows |
|------|------|-------|
| [tic-tac-toe](../../addons/tic-tac-toe/) | `board` | The smallest one: settings and a stylesheet. Each player keeps three pieces |
| [four-in-a-row](../../addons/four-in-a-row/) | `board` | Pieces that drop, and an animation |
| [rock-paper-scissors](../../addons/rock-paper-scissors/) | `sealed` | Secret choices, rounds, and models over the players' heads |
| [duel](../../addons/duel/) | `sealed` | Hearts and energy, pictures, and words that explain a round |
| [falling-floor](../../addons/falling-floor/) | `move` | A piece that moves, and a floor that falls away |

## Start

You need git and [Node.js](https://nodejs.org/) 20 to 26. No wallet, account or server.

```bash
git clone https://github.com/Harlski/nspace.git && cd nspace
npm install
npm run addon:new -- my-game      # copies the template to addons/my-game/
npm run addon:dev -- my-game      # opens the lab: play against yourself
npm run addon:check -- my-game    # the checks a reviewer runs first
```

The lab runs the **real rules engine and the real frame**, so a game that works there works in Nimiq Space. It can also add delay, change the language, drop a player's connection and switch the game off. For a phone, use the device view of your browser.

## What is in a game

```
addons/my-game/
  addon.json            what it is, and its rules
  frontend/index.html   your page
  frontend/game.js      draws what the server says, asks for moves
  frontend/style.css
```

The whole script of a board game:

```js
import { grid, space } from "/addons/sdk/1/space.js";

const board = grid(document.getElementById("board"));
space.start({ state: (s) => board.draw(s) });
```

**Your page never decides anything.** A player can change what their own browser does, so the server keeps the board, the clock and the score. Your page draws the state it gets, and asks.

## addon.json

Start from the template. `npm run addon:check` names every field that is wrong.

| Field | |
|-------|-|
| `id`, `version` | The folder name, and `1.2.3`. Raise the version with every change |
| `icon` | One emoji, for the wheel and the panel |
| `kind`, `rules` | The kind of game and its settings, below |
| `capabilities`, `calls` | What the kind uses. Fixed for each kind |
| `strings` | All text, by language. `en` with a `title` (at most 24 characters) is needed; other languages fall back to it |
| `budgets` | `callsPerSecond` (1 to 5; up to 12 with a [world](worlds.md#addonjson)), `bundleKB` (up to 200), `memoryMB` (up to 50) |
| `apiVersion`, `frontend`, `storage`, `dependencies` | `"1"`, your page, `"none"`, `{}` |

### Kind `board`: take turns placing pieces

`capabilities`: `["session", "board"]`. `calls`: `["board.place"]`.

| Setting | Values |
|---------|--------|
| `lobby.mode` | `"1v1"` |
| `board.width`, `board.height` | 3 to 15 |
| `board.place` | `"any-empty"`, or `"drop"` (falls to the lowest free square of the column) |
| `board.win.line` | 3 to 6 in a row, in any direction |
| `board.full` | `"draw"` |
| `board.keep` | Optional, 3 to 20: how many pieces each player keeps. One more takes their oldest off the board, before the line is looked for. Its square is free from the next turn. At least `win.line`, and only with `"any-empty"` |
| `turns.first` | `"random"` or `"inviter"`. After a game the other player starts |
| `turns.seconds` | 10 to 120 |
| `turns.timeout` | `"forfeit"` |

### Kind `sealed`: both choose in secret, then see both choices

`capabilities`: `["session", "sealed"]`. `calls`: `["sealed.submit"]`.

| Setting | Values |
|---------|--------|
| `lobby.mode` | `"1v1"` |
| `sealed.options` | 2 to 6 names in lowercase letters |
| `sealed.rounds` | 1 to 20. Ends early when nobody can catch up |
| `sealed.seconds`, `sealed.revealSeconds` | 5 to 60 to choose, 2 to 10 to look |
| `sealed.score` | `{ "by": "beats", "beats": { "rock": ["scissors"] } }`: what each option beats |
| `sealed.show` | `"panel"`, or `"rock-paper-scissors"` for the models over the players' heads (usual rules, 5 seconds or more to look). They also show who won |
| `sealed.hearts` | Optional: `{ "each": 3, "takes": { "smash": 2 } }`. Losing a round costs a heart, or what `takes` says for the option that won it. The first without hearts loses the game; after the last round, whoever has fewer. There are no points then |
| `sealed.energy` | Optional: `{ "start": 1, "most": 3, "gives": { "charge": 1 }, "costs": { "strike": 1 } }`. An option that costs more than a player has is refused. One option must be free. It is paid when both choices are shown |

An option beats only what `beats` lists. To make a block stop a strike, leave the block out of what the strike beats. Any choice beats no choice.

### Kind `move`: one piece each, and the floor goes

`capabilities`: `["session", "move"]`. `calls`: `["move.to"]`.

| Setting | Values |
|---------|--------|
| `lobby.mode` | `"1v1"` |
| `move.width`, `move.height` | 4 to 10. The pieces start opposite each other, in the middle of the bottom and the top row |
| `move.directions` | `"all"` (8), or `"straight"` (4) |
| `move.reach` | 1 to 9: how far a piece goes in one move. It cannot pass the other piece or a square that is gone |
| `move.behind` | `"gone"`: nobody can use the square again |
| `move.win` | `"last-to-move"`: whoever cannot move on their turn loses. There is no draw |
| `turns` | As for `board` |

### Kinds with a world of their own

- **`dark`:** caves without light, for up to four together. A new room begins every minute. [Games with a world of their own](worlds.md#addonjson)
- **`bounce`:** one great cloth that throws everybody up, always open, for up to 24 at a time. [Open places](open-places.md#addonjson)

**Need a setting or a kind that is not here?** [Propose it](proposing-a-change.md). You can build and try it in the lab first.

## space.js

| | |
|-|-|
| `space.start({ state, refused, close })` | Call once. `state(s)` runs for every new state; the other two are optional |
| `space.call(fn, args)` | Ask for a move. Resolves to `null`, or to why not |
| `space.me` | `"p1"`, `"p2"`, or `null` for somebody who watches |
| `space.myTurn` | Whether the game waits for this player |
| `space.name(ref)` | A player's name. Write it with `textContent` |
| `space.t(key, values)` | Text from `strings`, in the player's language |
| `grid(element).draw(s)` | A ready board for the kinds `board` and `move` |

`space.css` has the colors as variables: `--p1`, `--p2`, `--text`, `--muted`, `--surface`, `--edge`, `--radius`, `--font`, and `--max-height`, the most your page may take up.

### The state

Every state is whole. Draw it and forget the one before; that way reconnecting and watching need no code of yours.

```js
{
  phase: "starting" | "playing" | "result",
  players: [{ ref: "p1", name: "Ann", here: true }, { ref: "p2", … }],
  active: ["p1"],                 // who the game waits for
  msLeft: 21000,                  // on the clock that runs now
  scores: { p1: 1, p2: 0 },       // or null
  result: { winners: ["p1"], why: "line" | "full" | "stuck" | "score" | "timeout" | "left" },   // or null; no winners is a draw
  you: { choice: "rock" },        // sealed: what this player chose. Null for board games
  game: { … }                     // of the kind, below
}
```

In `result` your page folds away, so that players see each other and who won. When the last move ended the game it stays for a moment first. **Show game** opens it again: leave the last position there, and hide buttons that have nothing to do any more.

| `game` in `board` | |
|-|-|
| `cells` | Rows from the top, `.` empty, `1` and `2` the players: `"../12"` |
| `width`, `height`, `place`, `turn`, `next` | `next` is null when the game is over |
| `last`, `line` | The newest piece `{x, y}`, and the winning squares |
| `leaving` | With `keep`: the piece `{x, y}` that the next move takes off the board, or null. Show it, for example faded: `grid()` gives it the class `leaving` |

| `game` in `sealed` | |
|-|-|
| `stage` | `"choose"` or `"reveal"` |
| `turn`, `rounds`, `options` | `turn` is the round, from 1 |
| `chosen` | Who has chosen, not what |
| `choices`, `roundWinner` | Null until the reveal |
| `hearts` | `{ each, left: { p1, p2 } }`, or null without the setting |
| `energy` | `{ most, left: { p1, p2 }, costs }`, or null without the setting |

| `game` in `move` | |
|-|-|
| `cells` | As in `board`, and `#` for a square that is gone: `grid()` gives it the class `gone` |
| `width`, `height`, `turn`, `next` | As in `board` |
| `from`, `last` | The newest move `{x, y}`: the square it left, and where the piece is. Classes `from` and `last` |
| `moves` | Where the player in `next` can go. `grid()` gives them the class `can`, for that player only |

### Calls

| Call | Arguments |
|------|-----------|
| `board.place` | `{ x, y }`, or `{ x }` with `"drop"`. From 0, top left |
| `sealed.submit` | `{ option }`: its place in `options`, from 0 |
| `move.to` | `{ x, y }`: one of `moves` |

Refusals: `not-your-turn`, `not-allowed`, `already`, `not-now`, `rate`, `undeclared`. Expect them: the other player or the clock can be faster. The next state shows how things stand.

## The frame

Your page runs closed in, which is why we can take games from anyone:

- **No network** and nothing from other addresses. Put images and sounds in your folder. Browsers play sound only after the player's first tap in your game.
- **No scripts or styles inside the HTML.** Use files. No `eval`, no `innerHTML`.
- **No storage, cookies, popups, camera or clipboard.**
- **No wallets.** You get names, never addresses.

Files that are served: `.html .js .css .json .svg .png .webp .mp3 .woff2`. No build step is needed, and source must be readable.

## Make it feel like Nimiq Space

- The world stays the focus. The panel is small, and a game is over in a few minutes.
- Do not repeat what the panel shows: names, whose turn it is, the clock, who won.
- As few words as possible. Pieces need a shape as well as a color.
- Try a phone first. Targets of 40 pixels or more where the board allows it.

## Send it in

1. `npm run addon:check -- my-game` says `ok`.
2. Open a pull request with `?template=addon.md` in the address. It asks what your game does; the [rules](guidelines.md) say what we check.
3. A person reviews and merges it. Your game arrives switched off, runs in a test room first, and then for everyone.

There are no payments, no NIM and no quizzes yet. More than two can play in a [world of its own](worlds.md).
