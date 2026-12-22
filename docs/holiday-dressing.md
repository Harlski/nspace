# Holiday Dressing

Temporary seasonal decorations in the Hub (`chamber`) and the Commons (`hub`): snow, fairy lights, stars and presents for Christmas; gold and white lights for New Year, with fireworks on Dec 31 and Jan 1.

**Nothing is placed in a room.** The client draws the decorations over trees and walls that are already there. They are not saved, not solid and not clickable. When a season ends the room looks exactly as before, because it never changed.

## Turning it on and off

In-game **Admin → Holiday**, or `/admin/settings` → **Holiday decorations** (`holidayMode`). Players in those rooms see a change right away.

| Mode | Shows |
|------|-------|
| `auto` (default) | Christmas Dec 1 - 27, New Year Dec 28 - Jan 3, fireworks Dec 31 and Jan 1. Every year, UTC. Nothing otherwise. |
| `off` | Nothing, whatever the date |
| `christmas`, `new-year` | That look on any date (`new-year` includes fireworks) |

To try a look in your own browser only, add `?holiday=christmas`, `new-year`, `fireworks` or `off` to the game address.

## How it decides what to decorate

`client/src/holiday/plan.ts` reads the placed blocks, so it follows the room as it is rebuilt:

- **Trees**: green on top of a non-green trunk. All get snow. Among pines (stacked pyramids), one per 10 tiles gets lights, a star and presents; a group of up to four is lit whole.
- **Walls**: four or more raised cubes in a row get a line of lights along the top.

Choices depend only on blocks nearby, so all players see the same trees lit.

## Parts

- `client/src/holiday/`: everything the client does. The drawing code is a separate download that only happens when there is something to show. An error turns the decorations off and leaves the game running.
- `server/src/holidayCalendar.ts`: dates and themes.
- Wire: `welcome.holiday` (`null` = none now, omitted = this room never dresses up) and the `holidayState` message when it changes. An older client ignores both.

With reduced motion turned on in the system settings there is no snowfall, twinkling or fireworks.

## Adding a season

1. Add the look to `HOLIDAY_LOOKS` in `client/src/holiday/theme.ts` and the theme name to `HolidayTheme` there.
2. Add the theme name and dates in `server/src/holidayCalendar.ts`, and the mode in `adminRuntimeSettingsStore.ts`.
3. Add the mode to the two admin lists (`client/src/holiday/adminControl.ts`, `server/src/adminSettingsPage.ts`).

## Removing it

Off in the Admin menu is enough to stop it. To take the code out:

1. Delete `client/src/holiday/`, `server/src/holidayCalendar.ts` and `server/test/holidayCalendar.test.ts`.
2. Follow the compiler, or search for `holiday`, and delete the lines that used them: `main.ts`, `roomPreview.ts`, `net/ws.ts`, `ui/adminOverlay.ts`, and on the server `rooms.ts`, `index.ts`, `adminRuntimeSettingsStore.ts`, `adminSettingsPage.ts`.

There is no room data to clean up. A leftover `holidayMode` in the settings file is ignored. `Game.overlayView()` is generic and can stay.
