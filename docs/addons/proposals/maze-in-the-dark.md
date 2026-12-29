# A kind of game with caves in the dark

**Status:** done

## The problem

Nothing in a game could be hidden from everybody until somebody does something about it. And no game was about helping each other.

## The change

A new kind, `dark`, with a [world of its own](worlds-of-their-own.md), for up to four together. A fire burns down, and crystals from a cave without light keep it alive. A call runs through the ways as a wave and shows them for a moment. Hunters hear it, too, and come. When the fire has had enough the floor gives way into the next cave: larger, with more hunters, and a fire that burns faster. It is over when the fire is out.

```json
"kind": "dark",
"rules": {
  "lobby": { "mode": "rooms", "most": 4 },
  "cave": { "size": 19, "hunters": 5, "fire": 45 }
}
```

| Setting | Values |
|---------|--------|
| `cave.size` | 13 to 27, odd: squares on each side of the largest cave |
| `cave.hunters` | 1 to 6 at most. One in the first cave, and one more in each |
| `cave.fire` | 20 to 120 seconds for a full fire |

A new room begins every minute, and three wait. Before it begins people warm up in a small cave in which nothing is at stake.

What makes it more than running:

- **More at once counts for more.** One crystal is worth 1, three together 6, times the number of the cave. But whoever carries more is slower and louder.
- **Light works both ways.** It shows a hunter in time to turn around. A hunter that was seen and is in the dark again takes another way.
- **More people need more crystals.** The fire asks for 5 in the first cave from one person, and for 10 from four.

## What the server decides, and what each player sees

The server digs the caves and walks everybody. **A page is never told about a way, a crystal or a hunter that nobody has seen or heard**, so reading the messages shows nothing more than the screen. Everybody shares what is known. The page also gets how close the nearest hunter is to each player, to let it be felt.

**Every screen shows the same piece of the cave**, on a phone and on a computer, so that nobody sees more than others.

A page moves its own player at once and says when they turned. The server goes back to that moment, at most 600 milliseconds, and lets them walk on from there. It never takes a place from a page.

Being caught costs what you carry, which stays there for others, a moment, and some of the fire. Nobody is out.

## Who else would use it

A search for something in a dark house, or hide and seek.

## Tried

With tests: every cave can be reached everywhere and has no dead ends, the page walks the same as the server, nobody is told more than was seen or heard, and with nobody at work the fire is out soon. Not on a real phone.

## Decision

Yes. The project owner asked for new games with a world of their own on 2026-12-29.
