# Games with a world of their own

**Status:** done

## The problem

Every game so far is a small panel beside the room, for two. Some games cannot live there: a cave that is dark, a cloth under a wide sky. They need the whole window, more people or only one, and a picture that has nothing to do with blocks.

## The change

A kind can have a **world of its own**. It is there for the people of all rooms together, and each of them goes there alone:

1. **In** through a [banner](banners.md) that stands in a room, from the games menu, or with **Join** beside somebody who is in there. Nobody is invited or waited for.
2. **A hexagon opens** into the game, which has the whole window.
3. **They play with whoever is there,** in halls of a limited size. Some kinds are [always open](open-places.md), others begin on the clock.
4. **Back to Nimiq Space** is in the same corner the whole time, and so is Escape and the back button of a phone. Everybody comes back to the tile they stood on.

```json
"kind": "dark",
"rules": {
  "lobby": { "mode": "rooms", "most": 4 }
}
```

| New | |
|-----|-|
| `lobby.mode`: `"open"` or `"rooms"`, `lobby.most` | Always open, or on the clock, and how many fit into one hall. Only for kinds with a world |
| Refs `p1`, `p2`, … | As many as there are people. A ref is never given to somebody else in the same hall |
| `news(n)` in `space.start` | What has happened since. The whole state comes only when somebody comes in |
| `stage()`, `tones()` in `space.js` | A sharp canvas for the whole window, and sounds without files |
| `space.inset`, `space.volume`, `space.faces`, `space.time` | What the bars of Space cover, how loud this player wants sounds, the pictures of the people, and the clock of the server |
| `callsPerSecond` up to 12 | Only for these kinds. A player who walks sends more than one who places a piece |

Three things came with it for every kind of this sort:

- **Rooms on the clock.** Three wait at any time and one begins every minute, so that nobody has to gather people. Who waits sees who is in each of them and goes into another one with one press.
- **Ways to play.** A kind can have several, each with people and marks of its own. Everybody chooses when they come in.
- **Replay.** The game's own page shows again what a player had on their screen, from what the server said then.

## What the server decides, and what each player sees

Who is in the world and in which hall, when a room begins and ends, and every point. Nobody can enter the room of a world in another way, and nobody can build in it. Of guests without a wallet nothing is kept.

Somebody whose connection is lost for more than 20 seconds is brought back. The others play on. Another player's game is never ended by that.

## What the old rule protected

*Games stay in the room they were started in* (FTH-05) keeps players from being moved without wanting it, and from being lost to the others. That stays so for games for two. For a world:

- Only somebody who pressed the name of the game, **Play** at a banner or **Join** goes.
- The way back is drawn by Space, over the game, and cannot be covered by it.
- The frame is as closed as before: no network, no storage, no wallets.
- The room they came from sees where they are.

## Who else would use it

Two kinds have it: [a cloth that is always open](open-places.md) and [caves without light](maze-in-the-dark.md).

## Tried

With tests for halls, rooms on the clock, ways to play, a lost connection, a page loaded again and the way back to the same tile. In a browser that behaves like a phone, not on a real one.

## Decision

Yes. The project owner asked for games that take players to a world of their own on 2026-12-29.
