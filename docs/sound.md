# Music and sound effects

Quiet music in every room and fifteen sound effects. The game server and the wire know nothing about them; only [feedback](#feedback-from-players) is stored on the server.

Players set both under **Player menu → Sound** (a switch and a volume each, kept in `localStorage` as `nspace_sound`). Music starts at 40, effects at 60. Switched off, music is not downloaded.

## Music

Five loops in one style, chosen by `trackForRoom` in `client/src/sound/rules.ts`:

| Track | Rooms |
|-------|-------|
| `commons` | Everything not listed below |
| `night` | The same rooms while their sky is dark ([day-night.md](day-night.md)), and the Overspace |
| `pixel` | Pixel and Canvas |
| `field` | Play Field and Match Pitches |
| `wilds` | All zones of The Wilds |

All tracks run at 75 BPM (one tile walked is a sixteenth note) and are whole 25.6 s cycles over the same chords. They share one clock, so the next track comes in at the same bar and beat while the old one fades, as long as a Room Warp takes. A new track must keep to that, and have 0.2 s of its own loop repeated at both ends to hide the MP3 padding.

Music plays for about five minutes, two rounds of the longest track, and then rests for three. It comes back by itself, or at once when the player goes to a place with other music or touches its setting; nightfall alone does not wake it. For players in a round of Mosquito Tag the music draws back for the last 8 s (half as loud, nothing below about 200 Hz), is silent when time is up, and returns within one bar, 0.8 s after the result (`roundEndsIn`, `roundOver`). The beat runs on through a rest and with the music off, so what moves to it (knocks on gold, hops) keeps its pace.

A track is 1.2 to 2.5 MB. It is downloaded when the player heads for its room; until it is there the old one keeps playing.

## Effects

| Effect | When | Who hears it, at most |
|--------|------|-----------------------|
| Room Warp | The new room starts to grow in | You, once per change |
| NIM received | A block claim or a goal reward pays | You |
| Block placed | Your block lands, once the server has placed it. A little higher for small blocks and higher levels | You, each block, stepping back while you build many |
| Block removed | The server took away a block you removed | You, each block |
| Knock on gold | You knock on a gold block while you claim it, once per beat (0.8 s) | You, a little quieter with each block in a row |
| Whisper | Someone whispers to you | You, once every 3 s per sender, also in a background tab |
| Goal | A goal on the Play Field or in a Match | Everyone in the room |
| Achievement | You unlock one | You, once every 3 s |
| Countdown and go | Last 3 s before a match, a kickoff or a Mosquito Tag round | Players taking part |
| Wilds warning | An attack is coming down on your tile | You |
| Wilds hit | Your swing lands | You |
| Wilds level up | You reach a new level | You |
| Wilds portal | You leave the Overspace: a hum that strains and shudders with each pull, louder and higher as it pulls harder, then a pop. Coming down in the Meadow is the Block placed sound | You |
| Mosquito passed | The Mosquito has a new Holder | Players in the round |
| Ball kick | A ball near you is kicked. A nudge is soft, sending the ball back is louder and deeper | Everyone, quieter with distance, silent from 16 tiles |
| Dice (the Block placed sound, higher) | A die near you hits the floor as it rolls | Everyone, quieter with distance, silent from 16 tiles |

No sound on purpose: footsteps, room chat, emotes, waves, likes, other people building, painting pixels, joining and leaving, buttons and menus.

## Feedback from players

**Player menu → Sound → Give feedback on the sounds** lists every track and effect. A player listens (also with that channel switched off), rates it (Love it, It is fine, Change it), picks reasons (too loud, too often, ...) and can write up to 500 characters. **Ideas** takes a comment about anything else. One opinion per player, sound and version; sending again replaces it. Guests can listen but not send, because feedback is credited to a wallet. A red dot on the avatar, the Sound entry and the button leads there until the player has opened it once (kept in `localStorage` as `nspace_sound_feedback_found`; not shown to guests).

**`/admin/sound`** (system admins) shows the ratings per sound, the single answers, and:

- **For AI:** a brief to copy, for all sounds or for one. It holds ratings, reasons and quoted comments, with players only as P1, P2, ... and no names or wallets.
- **New / Used / Skip** on each answer. *Used* marks that it shaped a sound. *Skip* leaves it out of the ratings and the brief.
- **Contributors:** who gave feedback, with the same P numbers, used first, and names to copy. Credit is shown nowhere else.

Each answer keeps the version of the sound it was about. **When a sound file changes, set its new `version` in `server/src/sound/catalog.ts`** (a test fails and names the value): the ratings then start again for the new sound, and the old answers and the credit stay. A new sound also needs an entry in `client/src/sound/feedbackCatalog.ts` and a `sound.item.<id>` text in every language.

Routes: `GET /api/sound-feedback/mine`, `PUT /api/sound-feedback/:sound` (40 per player in 10 minutes), `GET /api/admin/sound`, `GET /api/admin/sound/:sound`, `POST /api/admin/sound/feedback/:id/review`. Stored in `server/data/sound-feedback.sqlite` (`SOUND_FEEDBACK_SQLITE_PATH`).

## Parts

- `client/src/sound/index.ts`: what the game calls (`sound.goal()`), with the limits. `rules.ts`: the pure decisions. `engine.ts`: Web Audio. `settings.ts` and `soundModal.ts`: volumes. `feedbackView.ts` and `feedbackApi.ts`: feedback; the server side is `server/src/sound/`.
- Browsers allow no sound before a tap or key press, so it starts with the press on Enter, or with the first tap after a reload.
- Stream observers (`?stream`) are silent.
- In a dev build: `__nspaceDev.sound.try("goal")` plays an effect, `__nspaceDev.sound.status()` says what plays. The names are in `ClipId` (`engine.ts`).

The files are synthesised by our own scripts. There are no samples and no licences to keep.
