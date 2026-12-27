# Boards where each player keeps only their newest pieces

**Status:** done

## The problem

Tic-tac-toe between two players who know it is always a draw. In the version where your oldest piece disappears, somebody wins. The kind `board` could not do it: pieces stayed for good.

## The change

An optional setting. Games without it play as before, so `apiVersion` stays `"1"`.

```json
"board": { "keep": 3 }
```

- 3 to 20, and at least `win.line`.
- Only with `place: "any-empty"`. In a column, the piece that goes would leave a hole under the others.

## What the server decides, and what each player sees

A player who has `keep` pieces and places one more loses their oldest. It goes before the line is looked for, so it never counts for one, and its square is free only from the next turn. The state has `leaving`, the piece that goes with the next move, and `grid()` gives it the class `leaving`. Nothing is hidden. The clock and leaving work as before.

A board that never fills has no draw. A game ends with a line, a turn that runs out, or somebody leaving.

## Who else would use it

Any board of the kind `any-empty`, such as five in a row with ten pieces each.

## Tried

Tic-tac-toe 1.1.0 with `keep: 3`, in the lab. Every position was also worked out on a computer: with perfect play the player who starts can win on their 7th piece, by starting on the middle of an edge. After a game the other player starts. With random moves, half the games end within 11 turns and 95 of 100 within 31.

## Decision

Yes. The project owner asked for this version of tic-tac-toe on 2026-12-27.
