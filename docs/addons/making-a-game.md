# Make a game

Players start your game from the Games Wheel, or by tapping somebody, and play it in a small panel while both stay in the world. You write what the board looks like. Nimiq Space does the rest: invitations, names, turns, clocks, reconnecting, watching, the result and Rematch.

Three games to read first, all made with nothing but what is on this page:

| Game | Kind | Shows |
|------|------|-------|
| [tic-tac-toe](../../addons/tic-tac-toe/) | `board` | The smallest one: settings and a stylesheet |
| [four-in-a-row](../../addons/four-in-a-row/) | `board` | Pieces that drop, and an animation |
| [rock-paper-scissors](../../addons/rock-paper-scissors/) | `sealed` | Secret choices, rounds, and models over the players' heads |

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
| `budgets` | `callsPerSecond` (1 to 5), `bundleKB` (up to 200), `memoryMB` (up to 50) |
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
| `sealed.show` | `"panel"`, or `"rock-paper-scissors"` for the models over the players' heads (usual rules, 5 seconds or more to look) |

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
| `grid(element).draw(s)` | A ready board for the kind `board` |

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
  result: { winners: ["p1"], why: "line" | "full" | "score" | "timeout" | "left" },   // or null; no winners is a draw
  you: { choice: "rock" },        // sealed: what this player chose. Null for board games
  game: { … }                     // of the kind, below
}
```

| `game` in `board` | |
|-|-|
| `cells` | Rows from the top, `.` empty, `1` and `2` the players: `"../12"` |
| `width`, `height`, `place`, `turn`, `next` | `next` is null when the game is over |
| `last`, `line` | The newest piece `{x, y}`, and the winning squares |

| `game` in `sealed` | |
|-|-|
| `stage` | `"choose"` or `"reveal"` |
| `turn`, `rounds`, `options` | `turn` is the round, from 1 |
| `chosen` | Who has chosen, not what |
| `choices`, `roundWinner` | Null until the reveal |

### Calls

| Call | Arguments |
|------|-----------|
| `board.place` | `{ x, y }`, or `{ x }` with `"drop"`. From 0, top left |
| `sealed.submit` | `{ option }`: its place in `options`, from 0 |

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

Version one has no payments and no NIM, no games for more than two, and no quizzes yet.
