# UI styling preferences (Nimiq Space)

Use this when adding HUD, overlays, modals, or in-game chrome so new work matches existing patterns and player expectations.

**Scope:** in-game SPA chrome only. Main-site pages use [main-site-design.md](main-site-design.md).

## Nimiq UI Kit (reference)

For **new** in-game buttons, inputs, notices, and similar controls, treat the **Nimiq UI Kit** as the authoritative design-system reference:

- Live demo: https://nimiqtoolbox.github.io/nimiq-ui-kit/
- Repo: https://github.com/NimiqToolbox/nimiq-ui-kit
- Agent text dump (prefer for lookup without a browser): https://github.com/NimiqToolbox/nimiq-ui-kit/blob/main/llms-full.txt

**How to use it**

- **Reference-first:** match control anatomy (hierarchy, labels, icons, states, spacing rhythm) from the kit. Do **not** add `@nimiq/vue-components` to the game HUD (vanilla TS/DOM).
- **Immersion wins:** keep the dark frosted HUD surfaces below. Do not paste kit marketing-page / light-product chrome onto the world overlay.
- **Reuse what we already ship:** when an existing `@nimiq/style` class fits (`nq-button-pill`, `nq-button-s`, etc.), prefer it over inventing a parallel control.

## Immersion and interaction

- **No accidental text selection** on menus, HUD labels, pill buttons, and overlay actions. Use `user-select: none` and `-webkit-user-select: none` on those surfaces (and on the menu container) so long-press / drag does not highlight label text.
- **Primary game canvas** should remain the focus; chrome should feel lightweight (translucent panels, subtle borders) and not compete with the world.

## Layout and responsive behavior

- **One row** for the top bar and the Bottom Bar. What does not fit gives way in a fixed order (the name, then the balance; labels before buttons). A bar never scrolls and never grows a second row, and no button of it ever leaves the picture.
- Respect **`env(safe-area-inset-*)`** on full-width bars and fixed overlays (notches, home indicator).
- **`--hud-below-top-wrap`** (and similar layout tokens) must stay in sync with **actual** measured chrome height when changing top HUD structure.

## Visual language (current game HUD)

- **Surfaces:** Dark frosted panels `rgba(15, 17, 23, 0.82–0.97)`, `backdrop-filter: blur(8–10px)`, borders `rgba(61, 70, 90, 0.85–0.95)`.
- **Corners:** About **8–12px** `border-radius` on panels, pills, and context menus.
- **Shadows:** Soft elevation `box-shadow: 0 8px 24px` to `0 20px 50px rgba(0,0,0,0.45–0.55)` on overlays.
- **Typography:** **System UI** stack; **monospace** for wallet snippets; **tabular numerals** where numbers align (balances, timers).
- **Nimiq brand:** Title uses **white + orange** split (`main-menu__title-nimiq` / `main-menu__title-space`); keep contrast on busy 3D backgrounds (light text + light text-shadow on dark frosted bars).

## Windows

Every window of the game is a `gameWindow` ([client/src/ui/window.ts](../client/src/ui/window.ts), [window.css](../client/src/ui/window.css)). It brings the frame, the head, the pages and all ways out, so a new window only fills in its content.

- **At most half of the picture**, on every screen. On a phone held upright a window lies above the Bottom Bar, held sideways it takes the left side, on a computer it is a card in the middle. With `dock` it stands at the side on a computer too, for windows you use together with the world (Bag, Forum, My Land, the experience editor, Admin). The bars stay visible and work.
- **Pages, not scrolling.** The body of a window is `paged` ([pages.ts](../client/src/ui/pages.ts)): arrows, swipe, mouse wheel and arrow keys turn it, and nothing is cut in the middle. `data-page-keep` keeps a block together, `data-page-heading` keeps a heading with what follows. What must stay in view (tabs, a search field) goes between head and body. Only text fields, the chat and pages outside of the game scroll.
- **The same way out everywhere:** ✕ at the top right closes, ‹ at the top left goes one step back, a tap beside the window closes it, and so do Escape and the phone's back button, one layer at a time. Only beside a `dock` window the tap is for the world, as it is used together with it. So there is **no** Close, Done or OK button at the bottom. Cancel is only for questions with a yes and a no (`ask()`).
- **One window at a time.** Add an id to `WindowId` in [oneWindow.ts](../client/src/ui/oneWindow.ts); opening one closes the other. Questions (`gw--ask`) lie on top and dim what is below; nothing else dims the game, and nothing blurs it.
- **Menus and popovers without a frame** (a context menu, the action wheel) register with `layerOpened` or `watchLayer`, so that Escape and the back button close them as well. Never add an own Escape listener for that, and never touch `history`: [overlayBackStack.ts](../client/src/ui/overlayBackStack.ts) keeps one entry for every open layer, and a step back takes a moment, so an entry added in between is lost and the next step leaves the game.
- **The world of a game** (`38`, [gameWorld.css](../client/src/communityGames/gameWorld.css)) fills the window, over the bars, the chat and the map, and under questions (`ask()`). It is one layer of the back stack. Its parts are placed with container queries (`cqw`, `cqh`, `@container world`), so the lab and small windows get the same layout as a phone. What Space draws is at the top: the people, or the rooms that wait, and the way out in the right corner. On a phone held sideways the people are at the left side and the way out at the right.
- **Mount inside `.hud`.** `.hud` is its own stacking context: what is mounted beside it lies above every window.
- **Wilds veil:** `2147483647`, the highest there is. It closes over everything on the way into and out of the Overspace and takes the taps while it is closed ([client/src/wilds/veil.ts](../client/src/wilds/veil.ts)). The Overspace's own card (`39`) and phone sheet (`40`) are inside `.hud`, so dialogs open over them.

## Notices

What reports something at the top of the game (a knock at the door, an achievement, a run, whose home this is, a payment to go back to) goes into **one column**: `notes(parent).append(el)` ([notes.ts](../client/src/ui/notes.ts)). The order is in [hud-notes.css](../client/src/ui/hud-notes.css), not in the time they arrive. The column keeps clear of the top bar, the map and the round buttons, so a notice never covers a button. On a computer it is in the middle, and moves to the left while a window is open or somebody waits for an answer, so that it never lies over your own player for long. What has no room left above the chat waits until something before it is gone (`fitNotes`). Don't position a notice yourself.

## Choosing a color

There is one selector for every color: `createColorField` ([colorField.ts](../client/src/ui/colorField.ts)), a square from pale to strong and light to dark, a bar with all hues, and the color code to type. `onInput` runs on every step, `onCommit` now and then while dragging and always at the end; send to the server from `onCommit` only. No color wheels, no fixed lists of colors, no `<input type="color">` in the game.

## Buttons and controls

- Prefer kit patterns for **new** controls (see Nimiq UI Kit above), adapted to the frosted HUD surfaces.
- **Icon buttons** (fullscreen, exit): bordered `1px solid #3d465a`, `border-radius: 6px`.
- **Touch size:** at least **40px**, better 44px, on touch screens. What has to look smaller (in a bar, on the map) gets a larger invisible area in [touch.css](../client/src/ui/touch.css).
- **No doubles:** one action has one button per screen. Before adding one, check the Bottom Bar, the Player Menu and the window itself.
- **Pills** (`nq-button-pill`): Match Nimiq pill usage from `@nimiq/style` where applicable; keep padding readable on mobile.

## References in code

- Global HUD / chrome: `client/src/style.css` (`.hud-*`, overlays, context menus).
- HUD structure: `client/src/ui/hud.ts`.
- Letterbox / scaling: `layoutLetterbox` and `.game-frame` / `.letterbox` in the same stylesheet.

When in doubt, **match an existing component** in `style.css` rather than inventing a new visual system; when inventing, check the UI Kit first.

## Checking a change

Look at a new or changed screen on a phone upright (390x760 and 360x600), a phone sideways (785x362 and 667x320), a tablet and a computer (1280x720 and 1024x600). On each: every button whole and free, no more than half of the picture, closes with ✕, beside it (unless it is a `dock`), Escape and back, and nothing under the keyboard while typing.
