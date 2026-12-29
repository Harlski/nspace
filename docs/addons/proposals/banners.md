# Banners to jump into

**Status:** done

## The problem

Games with a world of their own were symbols in a menu. Nobody who walks through a room sees that they exist, what they look like, or that somebody plays one right now.

## The change

Each game with a [world of its own](worlds-of-their-own.md) has a **banner**: a picture in a golden frame, 4 tiles wide and 3 high, that stands in a room.

- **In it the game moves,** and in it are the people who play it right now, with the best mark of each way to play it.
- **Walk up and press Play** (or the space bar). A tap on the banner from afar walks there.
- **They jump into the picture.** It makes rings like water, a golden hexagon opens at that point, and it grows until the game fills the window. Everybody in the room sees them jump.
- **On the way back** the hexagon closes into the banner, and they jump out of it onto the tile where they stood.
- **There is no card to read, and nobody to wait for.** Jumping in was the yes.

```json
"banner": { "fps": 6, "floor": 0.85 }
```

| New | |
|-----|-|
| `banner.webp` beside `addon.json` | 1536 × 1152 pixels, at most 200 KB: 16 pictures, four in a row, that repeat without a jump |
| `banner.fps` | 1 to 15 pictures a second |
| `banner.floor` | Optional, 0.4 to 1: how far down the picture the people stand |

Every game with a world of its own needs one.

## Who puts them up

Admins, with **Game banner** in the build bar under **Display**. They can be turned, moved, taken away and given another game. A banner is a billboard of a kind of its own: nothing on it can be bought, linked or edited.

## What the server decides

Which game is behind a banner, whether the player stands close enough (4 tiles), and whether the game is switched on. The leap itself is drawn by each device from one message.

A banner shows a name, a picture and points. It never says which room somebody came from.

## Tried

By a player with a watcher beside them: from the front and from behind, from afar, after a reload in the middle, with the game switched off meanwhile, with less motion, and in the sizes of [ui-styling.md](../../ui-styling.md). In a browser that behaves like a phone, not on a real one.

## Decision

Yes. The project owner asked on 2026-12-29 for a banner for each game that one can walk up to and jump into.
