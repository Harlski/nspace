# A kind of game with a piece that moves

**Status:** done

## The problem

Pieces of the kind `board` stay where they are placed. No game could be about where you stand and where you can still go.

## The change

A new kind, `move`. Each player has one piece. On your turn you move it in a line, and the square it leaves is gone for good.

```json
"kind": "move",
"rules": {
  "lobby": { "mode": "1v1" },
  "move": { "width": 6, "height": 6, "directions": "all", "reach": 5, "behind": "gone", "win": "last-to-move" },
  "turns": { "first": "random", "seconds": 20, "timeout": "forfeit" }
}
```

`behind` and `win` have one value each for now. They are written out so that another one can be added without changing the games that exist.

## What the server decides, and what each player sees

One turn: the player asks for a square with `move.to`. The server takes it when it is in one of the directions, within `reach`, with nothing in the way. Then the other player is next, and loses at once if they cannot go anywhere (`"stuck"`).

Nothing is hidden. The state has `moves`, the squares the next player can go to, so that a page never works out the rules itself. A turn that runs out, and leaving, lose the game, as in `board`. One square goes with each turn, so every game ends, and there is no draw.

## Who else would use it

The same game with single steps, or in four directions only. Later kinds of games with more pieces could start from it.

## Tried

Falling floor, in the lab and in the game. On 6 × 6 a program played against itself: the player who starts wins about half of the games, a program that looks further ahead wins about 8 of 10, and half of the games between equal ones end within 22 to 29 turns. On 7 × 7 the squares get too small for a finger on a low phone screen. On 6 × 6 they are 46 pixels wide on a phone of 390 by 844.

## Decision

Yes. The project owner asked for the game on 2026-12-27.
