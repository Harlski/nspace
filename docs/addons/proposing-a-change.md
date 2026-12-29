# Proposing a change to the rules or the platform

The [guidelines](guidelines.md) and the kinds of games are a first version. **If one of them stands in the way of a good game, propose a change.** Every rule is open to it, including limits, the closed frame and the review itself. You need no finished game to do so.

## What to propose, and what it needs

| You want | Example | Say |
|----------|---------|-----|
| A new setting | Boards that wrap around the edge | Which game needs it, its allowed values, and what the server decides with it |
| A new kind of game | Quizzes, battleships, a new world | One round step by step, what each player sees and when, what happens on a timeout or when somebody leaves |
| More in `space.js` | A card hand like `grid()` | Two games that would use it |
| Another limit | 200 KB is too small | What you measured, on what device |
| A looser or different rule | "No library, ever" | What the rule protects, and how that stays protected without it |

An easier rule for one game only is not possible: change it for everybody, or not at all.

## How it goes

1. **Copy [proposals/template.md](proposals/template.md)** to `docs/addons/proposals/<short-name>.md` and fill it in. Half a page is enough.
2. **Open a pull request** with that file. Not sure yet? Open an issue and ask first.
3. **Anyone may comment. A maintainer decides**, and writes the reason in the file. A declined proposal is merged as well, so that the next person finds the answer.
4. **Accepted:** the change to the platform or the guidelines is a pull request of its own, by you or by us. The game that uses it comes after that.

Keep the three apart: **proposal, platform change, game**. A game's pull request that also changes the platform or these rules is sent back (SEC-12), whatever the change is.

## Try it before you ask

The lab runs the server's own engine from [server/src/communityGames/kinds/](../../server/src/communityGames/kinds/). Add a setting to `board.ts` or `sealed.ts`, or a new kind next to them in `index.ts`, and `npm run addon:dev` plays it. A recording of that says more than a page of text.

A kind is one file with an interface of a few functions, in `types.ts`. A game for two is a `RoundKind`: check a move, name who is next, say what each player may see. A [world of its own](worlds.md) is a `PlaceKind`: let people in and out, check what they do, say what has happened. Tests go in `server/test/`, beside `communityGames.test.ts` and `openPlaces.test.ts`.

## What we look at

- **Does the server still decide?** A setting that lets a page report a score or a winner will not pass.
- **Is it a setting, not a program?** Named values, no formulas or conditions. That is what keeps games quick to review.
- **Would a second game use it?**
- **Do games that exist keep working?** What breaks them needs a new `apiVersion`, and the old one stays for a while.
- **What can somebody do with it to annoy another player?**
