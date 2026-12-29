# Day and Night

A sky for the Hub (`chamber`) and the Commons (`hub`) that goes through day, sunset, night and sunrise. One day takes 48 minutes and every player sees the same time.

**Only drawn.** Rooms, blocks and saved background colors do not change. Other rooms keep their own plain sky, except the [Experience Hall](experience-hall.md), which has a violet one of its own, and the rooms of its games, which have a dark and calm one. The switch below does not change these two.

## Turning it on and off

In-game **Admin → Effects → Day and night** (`dayNightMode`). Players in those rooms see a change right away.

| Mode | Shows |
|------|-------|
| `auto` | The 48 minute day |
| `fast` | A 1 minute day, for testing |
| `day`, `sunset`, `night`, `sunrise` | That moment, standing still |
| `off` | The room's own plain sky |

Until an admin picks a mode it is `off` in production and `auto` everywhere else.

To try a look in your own browser only, add `?sky=day`, `sunset`, `night`, `sunrise`, `fast` or `off` to the game address.

## Parts

- `client/src/dayNight/sky.ts`: colors and the timeline. `layer.ts`: the sky with stars, the clouds, and one see-through sheet over the room that tints it. No scene lights are used. Clouds and stars have a place in the world and the wind has a fixed direction, so turning the camera swings them round with the ground. They keep their size and place on screen when the camera zooms, so holding the Telescope doesn't make them rush past. `index.ts` loads the drawing code only in a room that has a sky, and blends the colors when somebody goes from one sky to another.
- `server/src/dayNight.ts`: the clock.
- Wire: `welcome.dayNight` (`null` = off, omitted = this room never has it) as `{ phase, cycleMs }`, and `dayNightState` when an admin changes it. `cycleMs: null` means the time stands still. `look: "violet"` or `"dusk"` asks for other colors than those of the day, and then it is never night (for the music). An older client ignores all of it, except that it shows the colors of the day for a `look`.

Name labels, payout numbers and fairy lights are drawn after the tint, so they stay bright at night.

## Removing it

Delete `client/src/dayNight/`, `server/src/dayNight.ts` and `server/test/dayNight.test.ts`, then follow the compiler or search for `dayNight`. There is no room data to clean up.
