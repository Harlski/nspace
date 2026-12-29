# Places that are always open

**Status:** done

## The problem

A game that begins for everybody together has to gather them first. Somebody calls, others join or do not, everybody reads a card, it counts in, a clock runs, a result shows, and all of that begins again. Whoever is alone waits for people who do not come. Whoever plays badly waits for the clock.

What we wanted was simpler: jump in, see the others who are already playing, try to get further than before, go when you like.

## The change

A kind with a [world of its own](worlds-of-their-own.md) can be a **place that is always open**. There is one world for each game, for the people of all rooms together.

- **No invitation, no countdown, no clock, no result.** A run ends when the player fails, and the next one begins at once.
- **Everybody is seen while they play.** Up to 24 people in one hall. When it is full another one opens, and newcomers go where most people are.
- **It feels alive when nobody is there.** The place keeps the best run of a player for 30 days, and shows a few of them as thin outlines, marked as earlier runs. Whoever is there in person is never shown as a recording.
- **One number.** The best of today, the best ever, and your own.
- **The room sees it.** Who went in from the games menu is seen jumping, small, where they stood.

```json
"kind": "bounce",
"capabilities": ["session", "game.bounce"],
"rules": {
  "lobby": { "mode": "open", "most": 24 },
  "cloth": { "width": 48, "lights": 30 }
}
```

## Two ways to play

On the cloth there are two modes, and everybody chooses one when they come in: `standard`, in which each meter takes more than the one before, and `infinite`, in which there is no end to how high somebody can get. In that one they turn faster than can be seen, and time nearly stands still just above the cloth, so that landing stays something one can see and do. Each has halls, people and marks of its own. No runs are kept of `infinite`.

## What the server decides, and what each player sees

The player's own jumps are worked out on their device, so that the finger gets its answer at once. When a jump is over, the page sends when they held and let go, where they came down and what they flew through. The server works the jump out again. **The page never says how many points it was**, and a jump that cannot be true is refused.

A page gets pictures and names, never an address. People who blocked each other do not see each other's marks and runs.

## What is kept

For each game and each way to play it: the best of today and ever, for at most 3,000 players, and for the 40 newest of them one run, which is shown for 30 days. That also gives how many people were here today. Of guests without a wallet no points and no run are kept.

## Who else would use it

Every game in which one plays for oneself among others: gliding, digging, climbing. A new one is one file with rules, as for the other kinds.

## Tried

By simulated players of four strengths, by scripts in four browsers at once, on a phone's window in both directions, with a lost connection, a page loaded again, a slow line, the game switched off in the middle. `infinite` by tests that jump until a number can hardly hold the height. In a browser that behaves like a phone, not on a real one.

## Decision

Yes. The project owner asked on 2026-12-29 for a game that one can just join, with others seen playing for a high score, and that feels live also when somebody is alone.
