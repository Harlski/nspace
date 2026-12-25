# Music and sound effects

Quiet music in every room and twelve sound effects. Client only: the server and the wire did not change.

Players set both under **Player menu → Sound** (a switch and a volume each, kept in `localStorage` as `nspace_sound`). Music starts at 40, effects at 60. Switched off, music is not downloaded.

## Music

Five loops in one style, chosen by `trackForRoom` in `client/src/sound/rules.ts`:

| Track | Rooms |
|-------|-------|
| `commons` | Everything not listed below |
| `night` | The same rooms while their sky is dark ([day-night.md](day-night.md)) |
| `pixel` | Pixel and Canvas |
| `field` | Play Field and Match Pitches |
| `wilds` | All zones of The Wilds |

All tracks run at 75 BPM (one tile walked is a sixteenth note) and are whole 25.6 s cycles over the same chords. They share one clock, so the next track comes in at the same bar and beat while the old one fades, as long as a Room Warp takes. A new track must keep to that, and have 0.2 s of its own loop repeated at both ends to hide the MP3 padding.

A track is 1.2 to 2.5 MB. It is downloaded when the player heads for its room; until it is there the old one keeps playing.

## Effects

| Effect | When | Who hears it, at most |
|--------|------|-----------------------|
| Room Warp | The new room starts to grow in | You, once per change |
| NIM received | A block claim or a goal reward pays | You |
| Block placed | The server placed your block | You, five a second |
| Whisper | Someone whispers to you | You, once every 3 s per sender, also in a background tab |
| Goal | A goal on the Play Field or in a Match | Everyone in the room |
| Achievement | You unlock one | You, once every 3 s |
| Countdown and go | Last 3 s before a match, a kickoff or a Mosquito Tag round | Players taking part |
| Wilds warning | An attack is coming down on your tile | You |
| Wilds hit | Your swing lands | You |
| Wilds level up | You reach a new level | You |
| Mosquito passed | The Mosquito has a new Holder | Players in the round |
| Ball kick | A ball near you is kicked | Everyone, quieter with distance, silent from 16 tiles |

No sound on purpose: footsteps, room chat, emotes, other people building, painting pixels, joining and leaving, buttons and menus.

## Parts

- `client/src/sound/index.ts`: what the game calls (`sound.goal()`), with the limits. `rules.ts`: the pure decisions. `engine.ts`: Web Audio. `settings.ts` and `soundModal.ts`: volumes.
- Browsers allow no sound before a tap or key press, so it starts with the press on Enter, or with the first tap after a reload.
- Stream observers (`?stream`) are silent.
- In a dev build: `__nspaceDev.sound.try("goal")` plays an effect, `__nspaceDev.sound.status()` says what plays. The names are in `ClipId` (`engine.ts`).

The files are synthesised by our own scripts. There are no samples and no licences to keep.
