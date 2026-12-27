# Hearts and energy in games with secret choices

**Status:** done

## The problem

In the kind `sealed`, every round stands alone: what you chose before changes nothing. A duel, in which you save up for a strong move and the other player can see that you have, was not possible.

## The change

Two optional settings. Games without them play as before, so `apiVersion` stays `"1"`.

```json
"sealed": {
  "hearts": { "each": 3, "takes": { "smash": 2 } },
  "energy": { "start": 1, "most": 3, "gives": { "charge": 1 }, "costs": { "strike": 1, "smash": 2 } }
}
```

- `hearts`: losing a round costs one heart, or what `takes` says for the option that won it. The first without hearts loses. After the last round, whoever has fewer hearts loses; the same number is a draw.
- `energy`: an option that costs more than a player has is refused. At least one option must be free, so that nobody is ever stuck.
- Each works without the other. All numbers are 1 to 9 (`start` from 0).

## What the server decides, and what each player sees

The server keeps both. Everybody sees the hearts and energy of both players. **Energy changes only when both choices are shown**, because a change before that would give a choice away. That an option was refused is told only to the player who asked for it.

Whoever does not choose loses the round to any choice, as before, and so a heart. Two rounds in a row without any choice end the game. Leaving works as before.

## Who else would use it

Rock paper scissors with hearts in place of points. Any game of attack and defense.

## Tried

Duel, in the lab and in the game. Many thousands of games were also played by a program that knows the best mix of choices:

- With one heart for a smash it was hardly worth its price. With two, a usual game takes about 9 rounds, and about 1 in 100 is a draw after 20 rounds.
- No single choice is always best. The program beat random choices in about 8 of 10 games.

## Decision

Yes. The project owner asked for the game on 2026-12-27.
