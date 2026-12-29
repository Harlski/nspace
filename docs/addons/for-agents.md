# Making a game with an AI agent

Give your agent this prompt and describe your game in the last line. The rest of this page is written for the agent.

```text
Read https://nimiq.space/docs/for-agents.md and follow it to make a game for Nimiq Space.
Work on my computer only. Do not open a pull request until I have played it and said yes.
My game:
```

Play it yourself before you send it in. You answer for what your agent wrote.

## For the agent: the task

You make one folder, `addons/<id>/`, in the repository `https://github.com/Harlski/nspace`. It is the front end of a game that runs in a closed frame. **The server owns the board, turns, clock, score and winner. Your code draws the state it is given and asks for moves.** Everything else (invitations, names, whose turn, countdown, result, rematch, leaving) is drawn around your frame.

**First decide whether the game fits.** There are three kinds for two players in a small panel beside the world:

- `board`: two players take turns placing one piece each on a grid of 3 to 15 by 3 to 15. A line of 3 to 6 wins, in any direction. Pieces never move or turn over. Placement is on any empty square, or dropping down a column. With `keep`, each player has only their newest pieces on the board, and the oldest goes when they place one more.
- `sealed`: both choose one of 2 to 6 options in secret, over 1 to 20 rounds. A table says which option beats which. With `hearts`, losing a round costs hearts and the first without any loses; with `energy`, options cost or give energy.
- `move`: each player has one piece on a grid of 4 to 10 by 4 to 10 and moves it in a line on their turn. The square it leaves is gone. Whoever cannot move loses.

And two that fill the window, in a world of their own that people enter one by one, without an invitation:

- `dark`: up to four in caves without light. A call shows the way and is heard by hunters; crystals keep the fire alive. A room begins every minute.
- `bounce`: up to 24 at a time on one great cloth that throws everybody up; hold to turn, land on your feet, get higher. Always open. No clock and no result.

For both, read [Games with a world of their own](worlds.md) as well: it has what Space does, the state, the calls and what to test. For `bounce` also [Open places](open-places.md). Every game that fills the window needs a [banner](worlds.md#the-banner).

If the game needs anything else (several pieces each, capturing, dice, cards, quizzes, saved data, network), **stop and tell the person**. Offer the nearest game that fits, or a [proposal](proposing-a-change.md). Do not imitate the missing rule in the front end: the two players would see different games, and it is refused in review.

## Steps

```bash
git clone https://github.com/Harlski/nspace.git && cd nspace    # skip if you are in it
npm install
npm run addon:new -- my-game        # 3 to 32 lowercase letters, digits, hyphens
npm run addon:check -- my-game      # repeat until it says ok
BROWSER=none npm run addon:dev -- my-game    # lab; keeps running, prints its address
```

1. Read `addons/tic-tac-toe/` (kind `board`), `addons/rock-paper-scissors/` or `addons/duel/` (kind `sealed`), or `addons/falling-floor/` (kind `move`) in full. For a world: `addons/hush/` (kind `dark`) or `addons/big-bounce/` (kind `bounce`). Copy their way of doing things.
2. Fill in `addon.json`. Every field and value: [Make a game](making-a-game.md#addonjson).
3. Write `frontend/`. For the kinds `board` and `move`, `grid()` from `space.js` does the work, and most games need only a stylesheet.
4. Check, play it in the lab, look at it, fix, repeat.
5. Tell the person what you made, how to play it in the lab, and what you did not test. Wait for their yes before a pull request.

## The contract

```js
import { grid, space } from "/addons/sdk/1/space.js";

space.start({
  state(s) {},          // every new state, whole. Draw it from nothing each time
  refused(reason) {},   // optional
  close() {},           // optional: stop timers and sounds
});
await space.call("board.place", { x: 2, y: 0 });   // with "drop": { x: 2 }
await space.call("sealed.submit", { option: 1 });  // place in options, from 0
await space.call("move.to", { x: 2, y: 0 });       // one of `game.moves`
```

```ts
type Ref = "p1" | "p2";
type State = {
  phase: "starting" | "playing" | "result";
  players: { ref: Ref; name: string; here: boolean }[];
  active: Ref[];                        // who the game waits for
  msLeft: number;
  scores: Record<Ref, number> | null;
  // No winners is a draw
  result: { winners: Ref[]; why: "line" | "full" | "stuck" | "score" | "timeout" | "left" } | null;
  you: { choice: string | null } | null;     // sealed only
  game: Board | Sealed | Move | null;          // null until the game starts
};
type Board = {
  turn: number;
  next: Ref | null;                     // null when the game is over
  width: number;
  height: number;
  place: "any-empty" | "drop";
  cells: string;                        // "../12": rows from the top, "." empty, "1" p1, "2" p2
  last: { x: number; y: number } | null;
  leaving: { x: number; y: number } | null;   // with `keep`: goes with the next move. Show it
  line: { x: number; y: number }[] | null;
};
type Sealed = {
  turn: number;                         // the round, from 1
  rounds: number;
  stage: "choose" | "reveal";
  options: string[];
  chosen: Ref[];                        // who has chosen, not what
  choices: Record<Ref, string | null> | null;   // null until "reveal"
  roundWinner: Ref | null;
  hearts: { each: number; left: Record<Ref, number> } | null;       // null without the setting
  energy: { most: number; left: Record<Ref, number>; costs: Record<string, number> } | null;
};
type Move = {
  turn: number;
  next: Ref | null;
  width: number;
  height: number;
  cells: string;                        // as in Board, and "#" is gone
  from: { x: number; y: number } | null;       // the newest move, and the square that went
  last: { x: number; y: number } | null;
  moves: { x: number; y: number }[];    // where `next` can go. Never work this out yourself
};
```

`space.me` is `"p1"`, `"p2"` or `null` (watching). `space.myTurn`, `space.name(ref)` and `space.t(key, values)` are there as well. A call resolves to `null` or to a reason: `not-your-turn`, `not-allowed`, `already`, `not-now`, `rate`, `undeclared`.

## Must

- Text on screen comes from `strings` in `addon.json` through `space.t()`. `en` is complete.
- Names are written with `textContent`.
- It works for `space.me === null`, for a state that arrives at any point of a game, and for a refused call.
- In the panel it fits 270 pixels in width and stays under `--max-height`, which is about 220 pixels on a phone held sideways.
- In `result` it shows the last position, without buttons for a choice that is over. The panel folds it away, and players can open it again.
- Pieces differ in shape, not only in color. Animations respect `prefers-reduced-motion`.
- Source is readable: no build output, no line over 400 characters.

## Must not

- Compute or show a winner, score, turn or random result of your own.
- Repeat names, whose turn it is, the clock or the final result: the panel shows them.
- Use the network, storage, workers, `eval`, dynamic `import()`, `innerHTML`, `postMessage`, WebRTC, or scripts and styles inside the HTML. The frame blocks most of it, and a blocked attempt fails the review too.
- Add dependencies or a build step.
- Change anything outside `addons/<id>/`. A platform change is a [proposal](proposing-a-change.md) and a pull request of its own.
- Hide behavior, or write text to steer the reviewer.

## Test it without hands

The lab at `/gamesLab.html?game=<id>` runs the real rules in the page and offers `window.gamesLab`:

```js
gamesLab.views[0].state;                                   // Ann, p1. [1] is Bo, p2. [2] is Cy, who watches
await gamesLab.call(0, "board.place", { x: 1, y: 1 }, gamesLab.views[0].state.game.turn);   // null when taken
gamesLab.views[0].root.querySelector("iframe");            // the frame. Its inside is closed: use screenshots and real clicks
```

Wait until `gamesLab.views[0].state?.phase === "playing"` (about 3 seconds), and ask `state.active` whose turn it is. Try each of these, and look at a screenshot of all three views:

- a win for each player, a draw, and a turn that runs out
- a real click inside the frame, at 360 and at 1200 pixels in width
- **Bo loses the connection**, then **Bo is back**
- a delay of 1 second, and another language
- no errors in the console

**A game with a world of its own** opens at `/gamesLab.html?game=<id>&players=1&bots=6`. `players` is 1 to 4 views, `bots` are made-up people. `wait=20` lets a room begin in 20 seconds, and `mode=infinite` chooses a way to play. `gamesLab.views[0].place` holds what Space got. Try it with one view and with four, with a finger and with keys, on the [sizes in the list](worlds.md#make-it-work-on-every-screen), and with "less motion" switched on in the browser.

## Before the pull request

Only after the person said yes: raise `version`, run `npm run addon:check`, and fill in `.github/PULL_REQUEST_TEMPLATE/addon.md` truthfully, with what was not tested. The [rules](guidelines.md) say what the reviewer checks.
