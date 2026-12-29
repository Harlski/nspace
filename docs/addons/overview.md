# Games on Nimiq Space

Anyone can make a small game that players start in the world, against somebody standing next to them, or that takes them to a world of its own. You make the board. Nimiq Space brings the players, runs the rules and shows the result.

![Two players in a room, with a four in a row board in a panel beside them](../../client/public/assets/docs/four-in-a-row.webp)

## How it works

```flow
A player taps a square | In your game, in a panel beside the world
Your game asks | "May I play here?"
Nimiq Space decides | The server checks the move and keeps the board, the clock and the score
Everybody sees it | Both players and those who watch get the new board, and your game draws it
```

**Your game asks, Nimiq Space decides.** Changing the game in your own browser wins nothing, and you never need a server.

| You make | Nimiq Space does |
|----------|------------------|
| The look: board, pieces, animation | Invitations: from the Games wheel, or by tapping a player |
| A list of settings: size of the board, what wins, seconds per turn | The rules, turns, clocks and score |
| The words, in as many languages as you like | Names, result, rematch, watching, lost connections |

A game is a small folder of web files: a page, a script, a stylesheet and a list of settings. The shortest one has three lines of script.

## What is possible

| Your idea | Today |
|-----------|-------|
| Put pieces on a board and get some in a row, on any board from 3 × 3 to 15 × 15 | Yes |
| Pieces that fall to the bottom of a column | Yes |
| Only your newest pieces stay, and the oldest one goes | Yes |
| Both choose in secret, then see who wins, over several rounds | Yes |
| Hearts and energy: choices that hurt, and choices that you save up for | Yes |
| One piece each that moves, on a floor that falls away behind it | Yes |
| Your own look, pictures and animation | Yes |
| A world of its own: the whole window, entered through a banner, and back to where they stood | Yes, with [two kinds](worlds.md) |
| A place that is always open: jump in, play among up to 24 others, go when you like | Yes, on a [great cloth](open-places.md) |
| Rooms that begin every minute, for up to four together | Yes, in [caves without light](worlds.md#always-open-or-on-the-clock) |
| Several ways to play the same game, each with its own best marks | Yes, in a world of its own |
| The best of today and ever, for everybody | Yes, in a world of its own |
| Other players watch | Yes, not in a world of its own |
| Many pieces that move, or capturing pieces: chess, checkers | Not yet |
| Dice, cards and other chance | Not yet |
| Quizzes | Not yet |
| More than two players in a panel beside the world | Not yet |
| Saved progress, and leaderboards for other games | Not yet |
| Things in the world itself: blocks, zones, walking to a spot | Not yet |
| Playing for NIM | Not yet |
| Fast action games, where every fraction of a second counts | No |
| Your own server, or loading things from another website | No |
| Seeing wallets, chat or sign-ins, or asking for a payment | No |

**Not yet** means that nobody has built it, not that we do not want it. [Propose it](proposing-a-change.md): half a page is enough. **No** keeps players safe and the world smooth.

![Rock smashes scissors, and scissors cut paper, in blocks over the heads of the players](../../client/public/assets/docs/rock-paper-scissors.webp)

## From idea to players

1. **Make it on your computer.** One command copies a starter game, another lets you play it against yourself. No wallet or account needed.
2. **Send it in** as a pull request on GitHub. The source of every game is open.
3. **We review it.** A person reads it and plays it, by [rules](guidelines.md) that are the same for everybody.
4. **It starts in a test room,** then opens for everyone. We can switch a game off at once if something is wrong.

## Start

- **You write code:** [Make a game](making-a-game.md) takes you from nothing to a playable board.
- **Your game needs the whole window:** [Games with a world of their own](worlds.md).
- **Nobody should have to wait in it:** [Open places](open-places.md).
- **You use an AI agent:** [For agents](for-agents.md) has a prompt to copy and everything the agent needs.
- **You miss something:** [Propose a change](proposing-a-change.md).
