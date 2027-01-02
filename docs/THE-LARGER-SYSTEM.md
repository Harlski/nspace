# The larger system — Nimiq Space

This document collects **design principles** and **important design decisions** for Nimiq Space (`nspace`). It is intentionally allowed to be **incomplete**: the goal is to record what matters for a coherent, evolvable product and codebase, and to refine it over time.

**How to use it**

- Before substantial design or implementation work, **read this file** and check whether existing principles apply or conflict.
- When you make or confirm a cross-cutting decision (world model, sync, extensibility, UX philosophy, monetization boundaries, etc.), **update this document** with a short, durable note rather than relying only on chat or one-off PR descriptions.
- **Whenever you intentionally change this file** (add, remove, or materially reword principles or recorded decisions), you **must** also create a new companion file at **`docs/reasons/reason_{unique_6digit_id}.md`** (six digits, unique among existing `docs/reasons/reason_*.md` names). That file should explain **why** `THE-LARGER-SYSTEM` was updated and **how** the change better supports the goals of the larger system (coherence, evolvability, and clear direction). Typos and formatting-only fixes do not require a reason file.

**Relationship to other docs**

- [features-checklist.md](features-checklist.md) and implementation docs describe **current behavior**.
- [brainstorm/README.md](brainstorm/README.md) holds **non-normative** exploration; do not treat it as product truth.
- **This file** sits in between: it is **normative for direction and principles** where we have agreed them, without replacing detailed specs.

---

## Principles (living)

_Add sections here as the system matures. Keep each bullet concrete enough that a future implementer knows what “good” looks like._

- Prefer designs that **scale from simple to rich** without rewriting core contracts (e.g. identifiers, message shapes, room authority) unless there is a deliberate migration story.

- **In-room mini-games vs isolated Matches** — A mini-game whose sport *is* the shared social space stays in the current room: no teleport, no Match Pitch, no pitch free-move. Isolation onto an ephemeral Match Pitch is for sports that need a private pitch, ball, or stands (soccer 1v1). Do not fold new mini-games into the seasonal World Cup module just because they share a Games Wheel; do not extend pitch free-move into rooms with placed obstacles (see **Per-room movement variant (pitch)** under *Recorded decisions*).

- **Community games are a face on platform rules** — A community addon is only a front end in a closed frame. Its game is a platform-owned kind (turn-based board, sealed choice, caves in the dark) with **named settings** in `addon.json`, never conditions, formulas or code; the server decides every outcome. When a game needs a new rule, the platform adds a named setting. Invitations, watching, leaving and results are drawn by the game, so community code cannot enter a player into anything and does not run for Bystanders. No payments, sign-in, moderation or chat. No first-version link to NIM. **What the platform cannot do yet, and any rule that is too strict, is open to proposals** ([addons/proposing-a-change.md](addons/proposing-a-change.md)); a change holds for every game, never for one, and the games we make ourselves use nothing that others cannot.

- **Quick 1v1 games stay in the world** — Anyone may invite somebody in the same room to a small 1v1 (four in a row, rock paper scissors). Nobody is teleported or locked, and walking and chat keep working. These games use no floor, zone or marker, so many run in one room, beside Mosquito Tag; a player is in one game at a time. Games that do use the shared room, or are hosted for it, stay at one per room. **Challenge** and **Match** remain soccer names.

- **A world of its own is chosen, private and temporary, and the way back is ours** — A game that needs the whole window may take players out of the room, and may look like nothing else in Space. They go one by one: whoever jumped into a banner, chose the game in the menu or pressed Join. Nobody is taken along by somebody else. The way back is drawn by the platform, always in sight, the same as Escape and the back button, and ends at the tile where they stood, also after a lost connection or an operator's switch. The room it is played in exists for this game only: not listed, entered, built in, saved or counted as a visit. It pays nothing. It is recorded like other rooms, while recording is on and with the same end dates, so that a problem in a game can be looked at. Every such game works for one player, and one who leaves does not end it for the others.

- **Playing comes before the account, and what a guest does binds nobody else.** Somebody new sees who they are and one button, and is in a game after it. They agree to the terms with that button, and nothing is recorded before. They are asked to sign in when they reach for something that takes an account, where they stand, and closing the question costs nothing. A guest is free to make, so nothing depends on one: they cannot write, they earn nothing, a win against them alone does not count, and they are in no number about players. The server lists what a guest may do, never what they may not, so whatever is added later is closed to them until somebody opens it. Players with an account decide whether guests come into their game, and are not mixed with them unasked.

- **A place that is always open asks nobody to wait, and the room sees that it is lived in** — A game in which everybody plays for themselves is a place: no invitation, countdown, clock or result, one place for the people of all rooms, and one number to beat. Failing costs the run and nothing else. A game that people have to begin together begins on the clock, often, and shows who waits where, so that nobody has to gather anybody and a wait has an end one can see. Where how much somebody sees decides who does well, every screen shows the same. Several ways to play one game keep their marks apart. Who is there is shown, on the banner and in the room they left, but never which room somebody came from, and nobody who is hidden or blocked. When nobody is there, real runs from earlier may keep somebody company, drawn so that nobody takes them for people who are here. A banner in a room is a door, not an advertisement: it shows the game itself, sells nothing, and is dark while its game is off.

- **Finding a place, entering it and joining a game are separate choices.** A friendship or a party does not grant a room key. A party offer belongs to one stay by its leader and each traveller accepts for themselves. Check the current door policy at entry, including after a reconnect. The owner can showcase a home without revealing its private join code. The World map only advertises rooms that somebody without any rights may find, to owners and admins too, and going there passes the same checks as any other way in. A private room's id is its join code, so anything that lists, links or pictures rooms leaves it out.

- **Experiences use the same world as everyday play.** A room owner places parts and connects what opens what. The server evaluates them from its own movement and clock. A draft, a test and a published run have different audiences. Trial results stay off the leaderboard. Only participants get the rules of a run applied to their movement. Keep scripts, payment and authority over bystanders out of the builder.

- **Games of the server run in rooms that do not stay, and pictures explain them.** A run of an Experience Hall game has a room of its own that is laid for it, never saved, in no list, and gone afterwards. Everybody comes back to where they were. The server draws every layout from a seed, so a run is new each time, and the layout of the day is the same for everybody. A win needs somebody who was beaten: when the others only lost their connection, the game does not count. How a game goes is shown with a small moving picture and marks, with as little text as possible. These games pay no NIM.

- **Whoever is in a game is somewhere else, until they come back.** While a game fills the screen, nothing of Space is in it: no bar, chat, balance, message, offer or music, and no reload for a new version. One X in the same corner leads out at once, without a question. What came up meanwhile waits and is shown afterwards; only a lost connection may break in. A new feature that shows something by itself has to ask whether the player is elsewhere (`goneElsewhere` in `client/src/main.ts`). The end of a run is made of what the player has just done, not of a table: no place on an almost empty board, no zero, and nothing about how close the best was.

- **People who want to play together find each other, and nobody is left to guess.** Two people who want the same game are in one, and never each in their own, waiting. Every screen says who it waits for and what happens next, in the same words for all of them. Somebody can be asked from wherever they are seen, and only they decide whether to come; they return to the spot they left. After a game, going again is a wish that the others see, not a way out of the picture, and whoever leaves is seen to go. What one player must not know yet is not sent to their screen, so a race can run at everybody's own pace.

- **The game answers in the world, and the same for every amount.** What a player does is answered by the thing they touched: the block, the gold, the identicon. Not by a flash over the screen or another window. It is shown as done only once the server says so. A payout looks and sounds the same whatever it pays, and nothing hints at a larger one: the amount in plain figures is enough. Sounds answer the player's own actions, never those of others, and step back when repeated. A reaction of the room needs people who really reacted.

- **What a player has done here only grows.** Days here, longest run, blocks placed: show first what cannot be lost. A run that ended is not shown as a loss, nothing asks for it back, and nobody is told what they missed. The end of something (the gold of the day, a round, a visit) is said in one calm line that asks for nothing.

- **Player-adjacent durable state** — For account-scoped data that will **grow**, be **queried**, or need **consistent updates**, default to a **bounded persistence layer** (shared DB or equivalent) with explicit migrations — not a new whole-file JSON store for every feature. JSON-on-disk remains acceptable for small, cold, or transitional data; see **Player-adjacent persistence** under *Recorded decisions*.

- **Client-only visuals on authoritative world objects** — Sparkles, auras, and similar **non-gameplay** overlays on server-owned geometry (e.g. placed obstacles) stay **client render only**: they do not change server state. They must **not** participate in block ray picks or build-mode selection **bounds** unless they are intentionally part of the solid body. Mark decorative children explicitly (e.g. `userData.skipBlockPickAndBounds` in [client/src/game/Game.ts](../client/src/game/Game.ts)) and derive selection outlines from solid `THREE.Mesh` descendants only (`blockGroupWorldBoundsForSelectionOutline`).

- **In-world UI copy stays idiomatic** — Context actions, tool labels, and short prompts should read like **controls** (a few words), not tutorials. Prefer **one clear verb phrase** per menu row; put explanations in docs, patch notes, or optional help surfaces—not stacked lines on every right-click. Unauthorized or irrelevant actions belong as **no menu**, a disabled control, or a terse system line—not a paragraph in the menu.

- **Objects vs Room (authoring UI)** — Treat **placeable world content** (blocks, props, billboards, teleporters, etc.) under an **Objects** affordance. Treat **room-level configuration** that is not a placed obstacle—**ambient presentation** (e.g. background hue), **topology affordances** (extra floor where supported), **guest entry spawn**, and similar—under a **Room** affordance. Keep new features on the matching side so players and implementers share one mental model and we avoid overloading the object tool list with room settings. In the **client HUD**, keep **Objects** and **Room** as the two groups of the **one build category switcher** (Blocks / Interactive / Display / Prefabs · Floor / Room settings)—not a second disconnected “edit menu” beside **Build** that duplicates the same choice.

- **Reposition ghost previews (authoring)** — When the player is **moving** or **repositioning** a placeable obstacle in build/edit flows, the client should show a **semi-transparent preview (“ghost”)** at a **valid** hover destination so intent is obvious before commit. That preview is **client-only** and must **not** be treated as authoritative world state until the server accepts the move. Prefer **one visual language** across object kinds: block-shaped props use the same translucent material path as **new-block placement preview** (`makeBlockMesh` with `ghost: true` on the client); gates and billboards may add their own cues (e.g. exit/front floor tints, footprint highlights, billboard-specific ghost mesh) on top. **New** reposition or drag-to-move flows should ship **with** an appropriate ghost or equivalent footprint preview in the same change, not as a follow-up polish item.

- **Mini Apps discovery via in-world links** — Billboards that promote Nimiq Mini Apps store a canonical **HTTPS** `miniappTargetUrl` on the server; the client navigates to that URL at **visit** time (in Nimiq Pay this loads the other mini-app in the same WebView). Reserve `nimiqpay://miniapp?url=…` for **external** entry (share links that open Pay from outside), not for hops between mini-apps already running in Pay. **Paid** campaign slots are fulfilled server-side after payment-intent verify (`/advertise` dashboard → Hub placement); do not store custom URL schemes in authoritative world state.

- **New routed surfaces ship with split-host routing** — Production serves the **client SPA** from a static host (Vercel) and the **game/API server** separately, and the SPA host has **no catch-all fallback**. So any **new server-rendered HTML route** (e.g. another `/admin/*` page) or **new clean-path client route** must add its rewrite to **both** [`vercel.json`](../vercel.json) and [`client/vercel.json`](../client/vercel.json) **in the same change** — otherwise it works on the all-in-one server but **404s on Vercel**. JSON under `/api/*` is already covered by the `/api/:path*` rewrite; static build artifacts referenced with their extension (e.g. `roomPreview.html`) are served directly and need none. See **Split SPA hosting: route parity for new pages** under *Recorded decisions*.

- **Player-visible product strings use Message Catalog keys** — New player-facing **product** chrome (labels, buttons, system UI) must go through Message Catalog keys in [`packages/i18n`](../packages/i18n/) (`@nspace/i18n`) in the **same change** as the UI. **`en` is required** (complete for keys the code references); **alternate locales may lag** and fall back to English. Exempt: **`/admin/*`** and admin-only overlays; **user-authored** content (chat, usernames, signboards, voxels, player campaign fields); **third-party** chrome (Nimiq Hub, Pay SDK); legal **page bodies** (English in v1 — chrome may still use catalogs). See [localization.md](localization.md) and `docs/reasons/reason_746291.md`.

- **Login-gated HTML pages name the missing session** - When a standalone `/*` page needs a signed-in wallet and the session is missing or expired, show a **Sign-in Gate**: the viewer must be signed in to perform that action. Do not report it as a generic load failure (e.g. "Could not load campaigns"). Real load failures (backend down, forbidden, not found) keep their own copy.

---

## Recorded decisions & forward constraints

### Tiles: per-cell customization (future)

**Today:** walkable floor cells support **per-tile solid color** (`colorRgb`) on both **extra** floor and **core/base** grid tiles—authored from **Room → Floor** in the build dock with the shared **color selector** ([colorField.ts](../client/src/ui/colorField.ts)), persisted server-side, and rendered client-side as instanced lit top quads. Default core/extra palette tones remain when no override is stored. Objects, 3D text and the room background use the same selector. See [build_menu.md](build_menu.md) and [features-checklist.md](features-checklist.md).

**Direction:** extend beyond **flat color** to arbitrary per-cell content (meshes, materials, decals, props). When we implement that, favor:

- A clear split between **tile data** (what a cell *is*) and **rendering** (meshes, materials, decals, props).
- A path for **persistence and authority** if tile state is shared or player-owned (server as source of truth where gameplay or fairness matters).

Update this subsection when the data model or sync story is chosen.

### Player-adjacent persistence: beyond one-off JSON files

**Today:** several features persist **per-wallet or global** data as **JSON documents on disk** (e.g. profiles, moderation flags, optional streaks / admin banner settings, allowlists). That is fine for **early scale** and simple ops (copy a file, inspect in an editor).

**Risk as the product grows:** each new `{thing}.json` tends to imply **full-file read / parse / rewrite** on change, weak **concurrency** story under parallel requests, ad hoc **schema evolution**, and **N unrelated silos** that are hard to query, migrate, or reason about together. Player-facing features that accumulate history (streaks, cosmetics, entitlements) especially deserve a **clear home**, not an endless sprawl of flat files.

**Direction (for future design — migrate gradually):**

- Prefer **one bounded persistence layer** for “player-adjacent” state over time — e.g. a **single-process embedded DB** (SQLite is already a precedent in this repo for the payment-intent sidecar) or a **small set of well-named tables/services**, not a new root-level JSON store for every feature by default.
- Treat **normalized wallet id** (or another stable account key) as the **primary key** where the data is account-scoped; keep **migrations and versioning** explicit when the shape changes.
- When adding a feature, ask: **does this need transactional updates, indexed queries, or growth in row count?** If yes, **wire it against the shared persistence path** (or introduce one) rather than bolting on another whole-file JSON lifecycle.
- **Migration** can be incremental: backfill from existing JSON into tables, run dual-write or read-fallback during a transition, then retire the file. Old files can remain as **export / disaster-recovery** snapshots if useful, but should not be the long-term source of truth for hot paths.

Update this subsection when the first consolidated store is chosen and named in implementation docs.

### Public HUD messaging (header marquee)

**Today:** The in-game **header marquee** combines an optional **login-streak leaderboard** ticker with rotating **`newsMessages[]`** when admins enable it. The **server** is the source of truth for **visibility**, **copy**, **leaderboard rows** (including label disambiguation and wallet dedupe), **`marqueeMessageSeconds`** dwell, and a clamped **`marqueeStreakSeconds`** safety window if the client never observes a horizontal loop end. The **client** owns **layout and motion**: a duplicated horizontal strip, CSS **`animationiteration`** to advance streak → message rotation in sync with **one full seamless loop**, **`ResizeObserver`** and image **load/error** hooks to remeasure when identicons decode, and—when natural text width is **shorter than the ticker viewport**—per-chunk invisible padding so **one loop still traverses at least the visible width** on large screens without breaking the duplicate seam.

**Direction:** Keep the public **`GET /api/header-marquee`** payload JSON-safe and bounded; do not move scroll timing to the server unless there is a deliberate product reason (e.g. synchronized broadcast across clients). If copy or rows grow substantially later, prefer explicit limits, truncation, or composition rules over ad hoc growth in the hot response.

Update this subsection if the API shape, authority split, or rotation contract changes.

### Login streak credits a UTC day of wallet presence

**Today:** A login-streak day is a UTC calendar day with at least one **wallet session in a room** (WebSocket enter, including reconnect on a still-valid JWT) **or** a successful Hub/Pay **`/api/auth/verify`**. The 12-hour JWT must not skip the day: being in-world is what players mean by signing in. Guests and stream observers do not credit. Same UTC day never increments twice. A gap of one UTC day resets the count to 1.

**Direction:** Keep the credit rule aligned with presence, not with cryptographic re-sign. Do not require a fresh Hub/Pay signature each UTC day. Do not credit guests.

Update this subsection if credit moves off `onPlayerEnteredRoom` / verify, or if the day key leaves UTC.

### Authoring UX: reposition ghost previews

**Norm:** See the principle **Reposition ghost previews (authoring)** above: valid-hover **ghost** before commit; **server** remains source of truth for placed obstacles until a move succeeds.

**Concrete paths today (client):** **New-block placement** uses a translucent block mesh at the hover stack slot. **Gate** reposition adds a gate-shaped ghost, exit/front **floor tints**, and optionally **freezes** the source mesh’s rendered opening until the move ends. **Billboard** reposition uses **footprint tile highlights** plus a **translucent billboard** proxy. **Other obstacles** (shapes rendered via `makeBlockMesh`) use the same ghost material path at the hover tile when move targets are valid.

**Forward constraint:** Adding a new placeable type with a reposition or drag-to-move interaction should include its ghost (or an equivalent clear preview), reusing shared helpers where possible.

Update this subsection if preview ownership, materials, or which interactions require a ghost changes materially.

### Authoring HUD: bottom build dock (compact placement)

**Today (supersedes the paragraph below for layout):** build mode uses a **build hotbar** — one compact strip (category switcher, icon slots, recent slots, color dot, options) with parameters in an **on-demand options popover** and object actions on a **selection toolbar anchored to the selected object**. Principle: the build UI should cover as little of the world as possible; show options when asked for (or when the current tab *is* settings) and don't show tools or tabs the player can't use in this room at all. There is **one** Build button per screen, and on a phone the hotbar takes the place of the Bottom Bar over the full width: what doesn't fit is left out (labels and recent slots first, never a tool of the open category), it does not grow another row. See [build_menu.md](build_menu.md).

**Before the hotbar:** Build mode used a **compact bottom-right strip** (primarily the **Build** toggle; top toolbar holds **Feedback** and other global actions per [docs/features-checklist.md](features-checklist.md)) plus a **bottom build dock** (dark glass chrome): **Terrain / Props / Buildings** category tabs, tool cards (optional **cached PNG thumbnails** from a shared off-DOM WebGL bake in [client/src/game/Game.ts](../client/src/game/Game.ts)), a **two-column context** strip (modifiers + **hue ring** sized to the column), and **live GL previews** for placement/selection docked in the tools column **across** dock tabs. **Objects vs Room** (when the room allows both block placement and room/floor editing) is chosen from the **right of the dock tab row**—**`<select>` on desktop**; on **coarse-pointer mobile** a **button + fixed overlay list** replaces the native device picker. **Room** scope uses **Floor** / **Room settings** tabs (not Terrain/Props/Buildings); **room background hue** (swatch + popover wheel) lives in the **context column** on **Room settings**, not in the tool strip. **Closing build** (e.g. dock **×**) or **opening build again** resets scope to **Objects** and the **Floor** room tab when both caps apply, so authors do not re-enter a stale **Room settings** layout.

**Color:** Authoring uses **`colorRgb`** on the wire (legacy **`colorId`** migrated at server load). There is **one** selector for next placement, selected tile, floor, 3D text and room background: a square (pale to strong, light to dark), a hue bar and the color code ([colorField.ts](../client/src/ui/colorField.ts)). A fixed room background is a `#rrggbb` color; the older `black`, `white` and `gray` still count. Hex prisms and spheres expose **thickness** / **size** steppers in the dock context column (`hexRadiusScale`, `sphereRadiusScale`). Plain **cubes** expose **Rot X/Y/Z** steppers (90° steps; visual only).

**Live preview in the dock:** Partial or in-progress edits (hex typing, hue / SV drag preview) should update **local HUD chrome + client preview meshes** without running a full **`syncBuildHud`** on every tick. **Commit** paths persist: placement → `onBuildPlacementStyle` / `Game.setPlacementBlockStyle`; selection → `emitPanelProps`; room sky → room-bg pick handlers. Refreshing the bar from game state uses **UI-only** sync (`syncPlacementColorRgbUi`) so `setBuildBlockBarState` does not re-enter the placement handler loop.

**Norm:** One **primary** surface for placement density (the dock); avoid parallel stacks of tutorial copy on every tool—brief labels on controls, longer explanation in docs and patch notes (see **In-world UI copy stays idiomatic** and **Public patch notes** elsewhere in this file). Component names: [build_menu.md](build_menu.md).

**Dock height (context vs tool cards):** Context-column controls (color pickers, modifiers, spawn hints, etc.) must **not exceed the height of the tool cards** in the tools strip. The tools row is the height authority for the dock body; taller context chrome creates blank space under the cards and should be treated as a layout bug. Prefer compact inline layouts (e.g. SV field sized to the tool-card canvas, hex/eyedropper beside it) over stacked popovers that grow the dock.

**Forward constraint:** New build-time tools should **hook the same dock contract** (category, thumbnails if card-based, context column, preview host) unless there is an explicit UX reason to split another surface. New **room-level** settings belong in **Room** scope (context column or Room tabs), not the object category tabs. New **color** affordances use `createColorField`; no second kind of color selector. Any new dock context control must respect the **tool-card height** cap above.

Update this subsection when dock tabs, preview ownership, Objects/Room placement, or scope-reset behavior changes materially.

### Windows, menus and notices: one frame for all

**Principle:** the world stays in view and every way out is where you expect it. A window takes at most half of the picture on any screen, turns pages instead of scrolling, and closes the same way everywhere: ✕ at the top right, ‹ for one step back, a tap beside it (not where the window is used together with the world, such as the Bag), Escape, and the phone's back button, one layer at a time. An action has one button per screen; a button that only repeats ✕ is left out. What reports something stands in one column that keeps clear of all buttons.

**How it is kept:** the parts are shared, so a new feature gets this without effort: `gameWindow`, `paged`, `ask`, `layerOpened`, `notes` and `createColorField` in [client/src/ui/](../client/src/ui/). The rules and the screen sizes to check are in [ui-styling.md](ui-styling.md#windows).

**Forward constraint:** a new surface uses these parts. When one doesn't fit, extend the shared part instead of building a frame, a close button, a list with a scrollbar, a toast position or a color selector of its own. Panels of community games stay their own (they are drawn by the game), but the platform closes them with the back button and Escape.

### Teleporters: Landing Hint + cross-room preview

**Today:** A teleporter stores a **Landing Hint** (preferred floor tile in the destination room), not a guaranteed arrival coordinate. The server **configures permissively** (in-bounds walkable hint) and **resolves at warp** (legal feet landing, else owner **Join Spawn**, else room default). Cross-room authoring uses a **room preview overlay** fed by `GET /api/rooms/:id/layout` for wallets with edit rights on that room—not the live map in the source room. Same-room **linked pairs** move **one end at a time** when repositioned; the peer tile stays put and its warp target updates. Hub destinations remain fixed spawn with no tile picker.

**Norm:** Do not require empty destination tiles at configure time or per-player saved spawn as teleporter fallback. Do not gate destination configuration on build radius in the source room.

**Forward constraint:** New teleporter UX should reuse the preview overlay and layout snapshot API unless there is an explicit reason to split another surface.

See [docs/adr/0004-teleporter-landing-hint-with-join-spawn-fallback.md](adr/0004-teleporter-landing-hint-with-join-spawn-fallback.md) and [CONTEXT.md](../CONTEXT.md) (**Teleporter**, **Teleporter Landing Hint**, **Join Spawn**).

### Release line: patch notes + semver on merge

**Intent:** One clear moment ties **shipping semver** (root `package.json`) to **frozen patch notes**, so `main` always carries a coherent “what we just released” **folder and version labels** without hand-renaming drift.

**What “hands off” means here (today):** **`npm run prepare-merge`** automates the **mechanical release line** only—semver bump, renaming `UNRELEASED` → `<next-semver>`, rewriting **structural** `UNRELEASED` references in the frozen markdown (paths, titles), and seeding the **next** `UNRELEASED/` tree. You should not hand-rename version folders or bump `package.json` separately from that freeze.

**What is *not* automated (today):** The script does **not** write or rewrite **audience copy** in `public/*.md`, does **not** remove template lines such as “draft / not published” placeholders, and does **not** pull summaries from `reasons.md` into the public tiers. **Player-, operator-, and developer-facing prose** is still **authored deliberately** under `UNRELEASED` (or edited in the frozen `versions/<semver>/` folder before you ship a client build). Treat “ready to merge” as: **technical + public copy are already what you want frozen**, then run `prepare-merge` so the tree and semver stay honest.

**Human / agent cue:** **“Prepare for merge”** (to `main`) means: run **`npm run prepare-merge`** first (default **patch** bump; use `--minor` or `--major` when the change set warrants it). That command:

1. Renames `patchnote/versions/UNRELEASED/` → `patchnote/versions/<next-semver>/` and rewrites `UNRELEASED` markers inside those markdown files to that version (structure and labels, not editorial pass on body copy).
2. Bumps the **root** `package.json` `version` to the same `<next-semver>`.
3. Creates a fresh `patchnote/versions/UNRELEASED/` with empty starter `reasons.md` and `public/*.md` templates for the next cycle.

After that, the author **reviews diffs**, then **`git add`**, **`git commit`**, **`git push origin main`**. The version is **already in the commit**; there is no separate post-push versioning step unless you add release tagging in CI later.

**Norm:** Do not merge accumulated `UNRELEASED` work to `main` without running `prepare-merge` (or an equivalent manual freeze that keeps folder name and `package.json` in lockstep). Agents assisting with merges should run or insist on this script when the user says they are ready to merge.

### Public patch notes (voice, outline, in-app)

**Intent:** `patchnote/versions/<semver>/public/*.md` is **player- and operator-facing truth** for “what changed in the product,” not a transcript of design discussion. Prefer **few words**, **observable outcomes**, and **impact order**: lead with **new capabilities** (`[NEW]` in lists where tagged), then **fixes** (`[FIX]`), then **intentional behavior changes** (`[CHANGE]`), then **performance** (`[PERF]`), then **deploy/ops** (`[OPS]`) or **security** (`[SEC]`) when relevant. The same ordering helps scanning in Discord or blog paste-outs.

**Relationship to automation:** Filling and cleaning `public/*.md` is **editorial work before merge** (or a follow-up edit on the frozen folder before publishing a build). It is **outside** what `prepare-merge` automates; see **Release line: patch notes + semver on merge** above.

**Tiers (short):** **Brief** — ultra-short, no jargon. **Players** — what you feel or can do in-world. **Operators** — env, Docker, migrations, breaking defaults. **Developers** — integrator-facing deltas (API/WS), still scannable; deep file paths and message inventories stay in **`reasons.md`** for that version. **Hotfix** — optional fifth tier (`public/04-hotfix.md`): urgent corrective narrative (what was wrong, what was patched, why now); **separate** from the normal Brief → Developers story so routine notes stay outcome-focused while hotfixes still get an honest incident-shaped summary. Omit the file for versions that are not hotfix-driven (`npm run prepare-merge` does not create it).

**Hotfix release notes (workflow):** Treat **Hotfix** as a small **form** for pressure releases, not a second copy of `reasons.md`. Authors add **`patchnote/versions/<version>/public/04-hotfix.md`** only when needed; follow **[`.cursor/skills/hotfix-release-notes/SKILL.md`](../.cursor/skills/hotfix-release-notes/SKILL.md)** when drafting (**HRN** / **Use hotfix release notes**). Pre-merge audience polish (**PPA**) should drop or fill this file so frozen trees do not ship placeholder-only Hotfix copy.

**Authoring guide:** [patchnotes-release.md](patchnotes-release.md) — tier-by-tier shape, tag legend, pre-freeze checklist. [MEMORY.md](../MEMORY.md) points here so agents and humans share one outline.

**In-app:** `/patchnotes` bundles frozen semver `public/*.md` at client build time; optional list (and leading-paragraph) tags **`[NEW]`**, **`[FIX]`**, **`[CHANGE]`**, **`[PERF]`**, **`[OPS]`**, **`[SEC]`** render as compact badges (see [client/src/patchnotes/mdToHtml.ts](../client/src/patchnotes/mdToHtml.ts)). The audience dropdown includes **Hotfix** when that version’s `04-hotfix.md` exists and is non-empty.

### Split SPA hosting: route parity for new pages

**Today:** Production hosts the **client SPA** on a static host (Vercel) and the **game/API server** separately (`api.nimiq.space`). Both [`vercel.json`](../vercel.json) (repo root — the active build config: `npm run build --prefix packages/i18n && npm run build --prefix client`, `outputDirectory: client/dist`) and [`client/vercel.json`](../client/vercel.json) (used if the Vercel **Root Directory** is `client`) enumerate **explicit rewrites**; there is **no SPA catch-all**. `/api/:path*` and `/nim-chart-api/:path*` proxy all JSON to the API host. Each **server-rendered HTML page** has a 1:1 rewrite to the API host (`/admin`, `/admin/system`, `/admin/header`, `/admin/settings`, `/admin/feedback`, `/admin/campaign`, `/admin/bans`, `/admin/rooms`, `/analytics`, `/stats`, `/advertise`, …). **Clean-path client routes** rewrite to their built HTML (`/patchnotes` → `/index.html`, `/tacs` → `/tacs.html`, `/privacy` → `/privacy.html`). Static MPA build artifacts referenced **with their extension** (e.g. `roomPreview.html`) are served directly with no rewrite.

**Norm / forward constraint:** Adding a **new server-rendered page** or **new clean-path client route** must include the matching rewrite in **both** `vercel.json` files **in the same change**, and keep the route list in [live-service-implementation.md](live-service-implementation.md) current. New endpoints under `/api/*` need no new rewrite (the catch-all covers them). After editing, verify both files still parse as JSON.

Update this subsection if the hosting split, the catch-all policy, or the API host changes.

### Production VPS deploy: prepare while running, then stop, sync, switch

**Today:** The [GitHub Actions deploy workflow](../.github/workflows/deploy-docker.yml) runs [`scripts/deploy-on-host.sh`](../scripts/deploy-on-host.sh) on the host (order and failure cases: [deploy-github-docker.md](deploy-github-docker.md)). Images are built and **`data/`** is copied while the old stack serves players. Only then does the countdown start. The stack is **stopped** (`docker compose stop`, so `nspace` gets **SIGTERM** and flushes world state, event logs, and related stores), the copy is brought up to date, the version is switched and the stack starts. The copy is compressed afterwards to **`backups/nspace-data-<UTC-timestamp>.tar.gz`** beside the clone.

**Rules:**

- Nothing slow runs while the game is offline. New deploy steps go before the stop or after the start.
- The backup is always the state of `data/` with **every** container stopped, never a live copy.
- Until the switch, the checkout, the `:latest` images and `data/` stay as they were, so any earlier failure leaves the old version running.
- A failed start goes back to the previous commit and images, but **never restores `data/`** by itself: an older payout queue could pay a claim twice.
- The game stops before the payout sidecar, and payout keeps its full grace period.
- A deploy does not depend on the SSH session that started it, and is never cut off by a newer one.

**Operator expectation:** A deploy needs free disk for an uncompressed copy of `data/` and refuses to start without it. Archives are **not** pruned automatically—plan disk retention (delete old tarballs or copy them off-box). Restoring from a tarball is unpack-and-replace `data/` with containers stopped, then start again.

Update this subsection if the workflow name, paths, or backup format change.

### Pixel board: ordered paint history + public snapshot

**Today:** The **Pixel** room (`pixel`) stores **current** floor tints in `roomBaseFloorColors` / `data/rooms/pixel.json` (sparse map — implicit neutral `#d4d4d4` elsewhere). **Forward-only** paint order is appended to **`server/data/pixel/paint-log.jsonl`** (override via **`PIXEL_PAINT_LOG_FILE`**): a one-time **`baseline`** record on first deploy after this feature, then one **`paint`** line per successful tile recolor (`ts`, `x`, `z`, `colorRgb`, painter address). Past paint order before the baseline cannot be reconstructed. A public **`GET /pixels.png`** renders the live board as a **500×500** PNG (1 px per tile), cached in memory and invalidated on each Pixel paint.

**Direction:** Timelapse playback (Phase 2+) should **replay baseline + paint lines by `ts`** onto an RGB buffer — not infer order from persisted map sort order or session-scoped analytics JSONL alone. Optional periodic **snapshots** in the log can accelerate seek for long histories. Keep the paint log **append-only** and room-global (all painters), separate from session replay APIs.

Update this subsection when export APIs, retention, or snapshot cadence ship.

### Server-simulated dynamic objects (seasonal, feature-flagged)

**Today:** The world model holds **static** content (placed obstacles, floors, signboards,
billboards, voxel text) and **pathing NPCs** (which reuse `PlayerState`). The World Cup
soccer feature adds the **first server-simulated dynamic non-player object**: a ball with
continuous position + velocity that the **authoritative 20 Hz tick** integrates (rolling
friction, wall/obstacle bounce) and broadcasts. There is **no new client "kick" intent** —
the server detects player/ball proximity from positions it already has and imparts velocity
along the kicker's travel heading. Ball positions ship as their own **throttled
`ballState`** message (delta-friendly, separate from player `state`), and goals emit
`goalScored`. All of it is gated behind **`WORLDCUP_ENABLED`** (server) / **`VITE_WORLDCUP_ENABLED`**
(client) and isolated under `server/src/worldcup/`, `client/src/worldcup/`, and the
`worldcup/` issues backlog so the seasonal feature can be **disabled with a flag and later
deleted** by removing those folders plus a few `worldcup`-tagged hook lines.

**Direction:** Keep dynamic objects **server-authoritative** and on the same intent-in /
snapshot-out contract as players; give each kind its **own bounded broadcast** rather than
overloading `state`. Do **not** generalize into a shared dynamic-entity registry until a
second long-lived dynamic object justifies it — prefer the deletable, flag-isolated module
shape for experiments so core contracts stay stable. Scoring/tally for this feature uses a
**single small JSON store** (`worldcup-scores.json`), acceptable here as **transitional,
deprecatable** data per *Player-adjacent persistence* above.

**Per-room movement variant (pitch):** Human movement is normally click-to-tile with
**cardinal grid pathfinding** (axis-aligned segments, integer tile waypoints). The soccer
field introduces the **first per-room exception**: a straight-line, **non-pathfinding**
move to an exact float point (clamped to the open rectangle), so the ball can be kicked at
**any angle** rather than only along ±X/±Z. It reuses the existing per-tick follower
(`advanceAlongPathHuman`) and stays **server-authoritative**; only the destination source
changes (no snap, no BFS, drift-snap skipped). This is justified by an obstacle-free room
where straight lines are always safe — **do not** extend free movement to rooms with
placed obstacles without a real collision model. Keep this flag-isolated and reversible
(off ⇒ field reverts to standard grid movement).

**Time-bucketed competitive state (daily UTC):** The soccer tally is the first **periodically
reset** competitive surface. Scoring buckets per **UTC day** and resets at 00:00 UTC, but
**nothing is destroyed**: each completed day is archived to `history` and the most recent
winning day is retained as `prevWinner`. Two invariants make resets safe for long-lived player
expectations: (1) **identity persists across resets** — a player's chosen country lives in
`profiles`, only goal *counts* reset; (2) **rollover is forward-only** (`rolloverIfNeeded`,
keyed by `utcDayKey`) so clock skew or replaying past timestamps can never archive or blank a
live day. The reset is driven in-process from the room tick (no cron) and broadcast to
field clients; the previous day's champion feeds a **purely cosmetic** crowd flag, keeping the
seasonal flourish on the client side. Legacy cumulative stores migrate into a single
`0000-legacy` history entry rather than being discarded. Prefer this pattern (archive +
persistent identity + forward-only rollover) for any future recurring leaderboard before
reaching for destructive resets.

Update this subsection if dynamic objects become permanent, gain client-side prediction, or
are consolidated into a shared registry, or if free movement generalizes beyond the pitch, or
if recurring resets move off the in-process tick (e.g. to a scheduler) or grow finer than
daily.

### First-contact tutorial faucet payouts jump the outgoing queue

**Today:** Outgoing NIM is processed FIFO by the **Payout Service** (one send per tick) after the
game server's **Outbox** delivers Pay-Intents. Under a large backlog, a new Nimiq Pay learner's
**tutorial faucet** (0.01 NIM after the tutorial mine) would wait behind thousands of mining/goal
jobs. Pay-Intents may set optional boolean **`priority: true`**. Both the Outbox drain and
`findNextReadyJob` select the oldest ready priority job **before** any normal job (strict
priority; in-flight sends are not interrupted). The tutorial faucet enqueue path sets this flag;
auto-bulk never triggers on or sweeps priority jobs (they stay on the individual path). End-of-day
flush and admin **Payout in full** still include them. Missing/`false` defaults to normal - no
queue migration.

**Direction:** Reserve `priority` for **first-contact / must-feel-instant** outgoing rewards.
Do not overload it as a general fairness scheduler; abuse controls belong at claim issuance.

Update this subsection if additional producers set `priority` or if a second priority class is needed.

### Admin-only WebSocket side channels stay off the room stream

**Today:** Room sync (`state` / `stateDelta`, optional public `moveOrder`) is shared with every
connected client in the room. Ops tooling that needs authoritative paths, click rejects, or
similar debug payloads must **not** enlarge that public stream. **Movement Watch** is the
pattern: an admin **opts in** over the same game socket (`movementWatch` subscribe), the server
gates with **`isAdmin`**, and fan-out goes only to subscribed admins
(`movementWatchSnapshot` / `movementWatchClick` / `movementWatchClear`). See
[docs/adr/0013-movement-watch-admin-side-channel.md](adr/0013-movement-watch-admin-side-channel.md).

**Direction:** Prefer opt-in admin side channels for operator overlays; do not turn on
room-wide path broadcasts solely to feed admin UI.

Update this subsection if a second admin-only channel is added or if Movement Watch is folded
into another transport.

### Event Log scans stay off the game event loop

**Today:** The game **writes** the append-only Event Log. Overview snapshots, the daily-stats
aggregate, the **hourly activity digest**, the admin dossier **login history**
(`GET /api/admin/player/activity`), and **session replay** with its room heatmaps are
**read scans** of those files (including a long first-time lookback). Those scans run in the **Analytics Service** sidecar, not on the
game Node event loop. The game remains the public HTTP face of `/analytics` and the dossier,
thin-proxies those reads, and sends Telegram. There is **no in-process fallback**. Play continues if the
sidecar is down (that hour's digest is skipped and retried once; the dossier chart says the
history is unavailable and the rest of the page still loads). Wallet identity in these scans
is the **compact NQ key** (spaces removed, uppercase), the same key as player profiles, so a
session address that still carries the spaced user-friendly form is the same wallet. A derived database is a
later plan owned by that service, not a reason to put storage back on the play path. See
[adr/0016-analytics-service-sidecar.md](adr/0016-analytics-service-sidecar.md) and
[adr/0028-hourly-activity-digest.md](adr/0028-hourly-activity-digest.md).

**Direction:** Keep Event Log CPU/IO off the tick. Do not reintroduce JSONL aggregation in the
game process to “make `/analytics` work without the sidecar.” Do not put the hourly digest
scan back on the game.

Update this subsection if the Analytics Service gains a derived store or if further Event Log
scans (the admin dossier last-visit read) move off the game.

### How people play is learned from what the server decided

**Today:** Session replay follows a visit through the Event Log: accepted walks with their route,
arrivals, clicks that led nowhere, refusals, and what was done. When **Room Recording** is on, the
room around it is drawn from the messages the server sent to that room, so blocks, players and chat
are as they were. When **play traces** are on, desktop clients also report where the mouse was over
the room, and every client which part of the room was on screen, coarsely and for 30 days only.
Both are off by default. There is no picture of the screen, no keyboard input and no per-tick
position log. Only system admins can open it, and private messages are never part of it.
A **Snag** marks where the game may have been in the way (a click with no way to it, repeated
clicks, mining left unfinished, a block with no NIM left). See
[adr/0031-session-replay.md](adr/0031-session-replay.md) and
[adr/0032-room-recording.md](adr/0032-room-recording.md).

**Direction:** When a new feature can refuse or ignore what a player tried to do, log that attempt
as well as the successes; a refusal nobody can see looks like a player who lost interest. Log the
decision once, not a stream of frames. Treat a Snag as a place to look, not a verdict about the
player or the feature. Anything that shows one person's play stays admin-only.

A room message that every player in the room gets is recorded by itself. A feature that puts things
into a room also says how they stand (`recordingAlso` in `server/src/rooms.ts`), or a recording that
starts later does not have them. Do not put something private into a room message. Every kind of record has
an end date in one place (`server/src/replay/retention.ts`), and the Privacy Policy states it.

Update this subsection if layouts are kept per day, if replay gains a store of its own, or if any of
it is shown to players.

### What a player keeps back never leaves the server

**Today:** Admins can ask an AI service about visits and mining. Players find their choices under
Privacy in the Player Menu: AI may see their name and messages until they say no, and videos may
show them only once they say yes. What a player keeps back is removed before anything is sent or
drawn. Wallet addresses, whispers and IP addresses are never sent. See
[adr/0033-ai-gets-play-without-the-player.md](adr/0033-ai-gets-play-without-the-player.md).

**Direction:** Data for an outside service goes through one door that refuses what nobody checked
(`server/src/ai/handoff.ts`). Take things out before the hand-off; never send them with a request to
ignore them. An AI may point something out, but only a person decides anything about a player.
Policy first, then the switch: a new use of player data is described in the Privacy Policy, and that
version is live, before the feature is turned on.

### Operator Telegram presence is an hourly digest

**Today:** Operators get **one** Telegram message per UTC hour about who played in the last
24 hours (active time, gameplay NIM earned, online room, joins in the last hour). The Player
column is the custom username. New and Nimiq Pay are separate columns. A world
entry does not send its own ping. Username changes, feedback, campaign approval, and the
end-of-day stats report still send on their own schedule. Gameplay NIM in the digest is the
credited earn (`claim_block` / `gameplay_nim_earned`), not the later on-chain send. See
[adr/0028-hourly-activity-digest.md](adr/0028-hourly-activity-digest.md).

**Direction:** Do not bring back a per-connect or per-door operator ping. Add a column to the
digest instead of a new message. Keep the scan on the Analytics Service.

Update this subsection if operators need a second cadence (for example a quiet-hours suppress)
or if "NIM earned" should follow chain settlement instead of gameplay credit.

### Occupied-room presence is not a full roster pose snapshot

**Today:** Click-to-walk **Path Playback** owns in-flight motion (`moveOrder` / `moveAbort`). Social
presence (chat typing, NIM-send away, Challenge flags, field country, profile rename, and similar
one-player cues) is a **`stateDelta` of the subject player(s) only**. While a grid path is in
flight, those deltas **omit pose**. `moveOrder` start is **analytic pose** at accept time, not a
lagged tick cache, and carries **`walkId`** plus **`serverNowMs`** so clients play on server time.
After a path drains, the client **holds last playback pose** and ignores snapshot pose that is
behind along that path. Join / room change **`welcome` embeds in-flight `moveOrder`s** so late
joiners start mid-path. A **~1 Hz analytic `poseHeartbeat`** (`walkId` + `walking`) covers missed
orders and implicit abort; it is subject to never-rewind. Intentional snaps still win: welcome /
room change, `moveAbort`, Freeze, teleporter, first pose for a new avatar, heartbeat
`walking=false` / increased `walkId`, and off-path jumps (`> 6` xz or `|dy| > 1.5`). World Cup
field-like free-move keeps velocity snapshots.

**The picture of your own avatar may lead, its place may not.** Your avatar walks on the click, along
the route the server will find, and slides over when the server says something else. The server's word
on our own place is kept next to it. Everything the server checks by where a player is (mining, doors,
gates, build range, displays) goes by that place, never by the avatar on screen. Nobody else sees a
walk before the server has it.

**Direction:** New presence features must not call room-wide full `state`. Do not restore 8 Hz tick
pose streaming to paper over lag; poor connections may look slightly late. Snap-back along a walk
is the bug. Compact paths and spatial interest remain later slices.

Update this subsection if presence grows field-level patches, if heartbeat rate or `walkId` rules
change, or if tick pose streaming is re-enabled.

### Tutorial Unlock is a free message sign, not a spend

**Today:** After the tutorial mine, **Unlock** on the Tutorial Path pad asks the learner to
**sign a fixed teaching message** in Nimiq Pay or Hub (`TUTORIAL_DOOR_UNLOCK_MESSAGE`), then
the client posts optimistic **`POST /api/tutorial/door-sent`** (same grant path as before).
No NIM leaves the wallet. Real Unlock Pads elsewhere still require Payment Intent / spend.

**Why:** New Pay wallets often have **zero spendable balance** right after mine: faucet payout
may still be in flight, and Nimiq Pay can take a minute or more before a deposit is usable.
A real send on the critical path stranded learners. The signed copy teaches that in-game
unlocks normally cost NIM while keeping first contact unblocked.

**Direction:** Keep tutorial Unlock free-of-spend. Do not reintroduce a door quote / checkout
or Payment Intent on this path without revisiting ADRs 0005 and 0007. Escape remains for hung
wallet UI.

Update this subsection if Unlock ack gains signature verification on the server, or if faucet
settlement becomes reliable enough that a real micro-send is worth teaching instead.

### In-room mini-games stay in the room

**Today:** Soccer **Challenge** → accept starts a **Match** on an ephemeral **Match Pitch** (teleport, private ball/goals/stands, return on end). That isolation is required for the sport. **Mosquito Tag** is a separate in-room mini-game: Tag Call gathers in place, Tag Round plays in that same room, Bystanders keep walking. The Games Sector appears if Soccer **or** Mosquito Tag is on (`MOSQUITO_TAG_ENABLED` / `VITE_MOSQUITO_TAG_ENABLED`, default on, distinct from `WORLDCUP_ENABLED`). Soccer leaves still hide when World Cup is off. Mosquito Tag is not on the 1v1 Wheel.

**First in-room mini-game:** **Mosquito Tag** is a chase among whoever is already in the room. A **Tag Call** gathers players in place; a **Tag Round** plays in that same room. Bystanders keep walking. **Participants keep walking during Tag Countdown** (7s rules overlay; not a Kickoff freeze). **Tag Room Lock:** from Start through the live Tag Round, a Participant cannot Enter a Teleporter or change Room (Rooms, Return to Hub, doors, Play Space); disconnect still drops them. The **Stung** loser gets a 30s Path Playback slow after the round. Movement stays click-to-walk **Path Playback** (Hub/Commons have obstacles; pitch free-move stays pitch-only). **Boost Pads** are Round-ephemeral green portal pillars, not Attention Markers or Build Shell content. At most one Tag Call or Tag Round per room. Off-screen **Participant Edge Markers** (Ball Edge Marker placement) point Participants at each other. **Tag Round Pay Zoom:** Nimiq Pay Participants are zoomed to Telescope range for that same countdown/round window (no hold, no Telescope achievement); restored after.

**Direction:** Keep in-room mini-games out of `*/worldcup/` and off `WORLDCUP_ENABLED`. Once a non-soccer game exists, the Games Wheel cannot stay soccer-flag-gated — Soccer entries may still hide when World Cup is off. Do not reuse **Challenge** / **Match** / **Kickoff Countdown** / **Match Result Overlay** names or the Match Pitch machine for in-room games. A later generic “open activity” under both is allowed only if it does not rewrite those soccer contracts.

Update this subsection when a second in-room mini-game ships, if Tag Call is generalized under soccer Challenge, or if participant-only free-move is ever proposed for obstacle rooms.

### Campaign creatives are hosted uploads

**Today:** A **Campaign Creative** (the billboard image on an advertise Campaign) is an uploaded PNG/JPEG/WebP stored as a same-origin `/advertise/uploads/{uuid}.{ext}` path. Advertisers cannot paste a remote image URL. Admins may replace the creative (and still edit **Project URL**) when viewing a user's campaign; live rotation billboards rebuild after that save. Legacy remote HTTPS creatives keep displaying until replaced. See [adr/0023-campaign-creatives-are-uploads.md](adr/0023-campaign-creatives-are-uploads.md).

**Direction:** Keep campaign pixels on hosts we control. Do not re-open paste-URL for owner create/update. In-world billboard *placement* may still use `http(s)` URLs for non-campaign slides (operator-authored).

Update this subsection if campaign image storage moves (CDN, signed URLs) or if owner post-draft creative edits are opened.

### Nimiq Pay Payment Intent sends must attach the memo under every host name

**Today:** Incoming Payment Intent verify matches on-chain recipient data to the intent memo (`NSPACE:pi:` plus the full intent ID). New IDs encode 16 random bytes as 22 base64url characters so even the hex form of the memo fits 64 bytes. Verification and backup monitoring also recognize that exact hex form when a wallet sends it as literal text. Existing UUID memos remain valid. Hub checkout already sends that memo as UTF-8 **`extraData`**. Nimiq Pay `sendBasicTransactionWithData` is a different API: RPC **`data` / `recipientData` are hex-encoded UTF-8**, and some Pay hosts bind the confirmation message to Hub's **`extraData`**. A first send that only sets plaintext `data` can succeed with an empty message; hex retry never runs. Builder: [client/src/pay/nimiqPayTxParams.ts](../client/src/pay/nimiqPayTxParams.ts); `/advertise` `buildNimiqPayTx` uses the same fields.

**Direction:** Do not send a Payment Intent via Pay without hex `data`/`recipientData` and UTF-8 `extraData` on the *first* attempt. Do not treat “memo string was in our JS object” as “it landed on-chain.”

Update this subsection if the mini-app SDK documents a single canonical field, or if verify learns additional encodings.

### A wallet enters the world only with a custom username

**Today:** After sign-in, a wallet with no custom username must set one before any world session, including the Nimiq Pay tutorial. The login picker has no skip into play. The game WebSocket refuses that wallet (`4009 username_required`) so a modified client cannot walk in nameless. Guests keep their invite nickname. Stream observers are not players and are not asked. A username-set ban cannot choose a name, so that wallet may still connect; an admin can set the name or clear the ban. Clearing a username forces the picker on the next connection. The first set stays allowed when self-service is off, and the 24h cooldown still applies only when changing an existing name.

**Direction:** Do not add a "play first, name later" path for wallet sessions. If a future first-contact lesson needs to start before a name, it still cannot admit the wallet to a shared room without one.

Update this subsection if guests gain wallet-like profiles, or if a username-set ban should also block entry.

---

## Changelog (optional)

_Use brief dated entries if you want a paper trail without bloating the sections above._

- **2026-05-06** — Initial document: `MEMORY.md` anchor, tile customization forward constraint.
- **2026-05-06** — Mandatory companion rationale for intentional edits; see [reasons/reason_618503.md](reasons/reason_618503.md).
- **2026-05-07** — Principle: client-only decorative overlays on obstacles; picking/selection use solid mesh bounds only. See [reasons/reason_834162.md](reasons/reason_834162.md).
- **2026-05-07** — Release line: `prepare-merge` freezes `UNRELEASED` patch notes and bumps root semver before merge to `main`. See [reasons/reason_291847.md](reasons/reason_291847.md).
- **2026-05-07** — Companion rationales moved to **`docs/reasons/`** (see [reasons/reason_105892.md](reasons/reason_105892.md)).
- **2026-05-07** — Player-adjacent persistence: prefer a bounded DB (or similar) over proliferating JSON files; migrate incrementally. See [reasons/reason_472039.md](reasons/reason_472039.md).
- **2026-05-07** — Recorded decision: header marquee — server owns payload and timing bounds; client owns ticker layout, seamless scroll, and viewport-wide loop distance. See [reasons/reason_770142.md](reasons/reason_770142.md).
- **2026-05-08** — Principle: in-world UI (context menus, short prompts) stays idiomatic—brief labels, no tutorial paragraphs on every interaction. See [reasons/reason_503821.md](reasons/reason_503821.md).
- **2026-05-08** — Principle: authoring UI separates **Objects** (placeable content) from **Room** (room-level settings such as background and guest spawn). See [reasons/reason_640281.md](reasons/reason_640281.md).
- **2026-05-09** — Principle + recorded UX: **reposition ghost previews** for placeable obstacles (client-only hover visualization; gates / billboards / generic blocks). See [reasons/reason_927415.md](reasons/reason_927415.md).
- **2026-05-09** — Public patch notes norm + editorial guide ([patchnotes-release.md](patchnotes-release.md)); optional in-app change tags. See [reasons/reason_673942.md](reasons/reason_673942.md).
- **2026-05-09** — Recorded decision: GitHub Actions VPS deploy stops the stack, tarballs host `data/` under `backups/`, then rebuilds. See [reasons/reason_458291.md](reasons/reason_458291.md).
- **2026-05-10** — Release line: clarify **automated** (semver + folder freeze) vs **not automated** (`public/*.md` copy, draft placeholders). See [reasons/reason_551903.md](reasons/reason_551903.md).
- **2026-05-10** — Optional **`/patchnotes` Hotfix** tier (`public/04-hotfix.md`) + agent skill for hotfix narratives (separate from Brief → Developers). See [reasons/reason_384729.md](reasons/reason_384729.md).
- **2026-05-14** — Authoring HUD: bottom build dock contract + Objects/Room scope aligned to dock tab row (principle tweak). See [reasons/reason_906712.md](reasons/reason_906712.md).
- **2026-05-19** — Build dock: Room settings in context column, mobile scope overlay, reset to Objects on close/reopen. See [reasons/reason_917384.md](reasons/reason_917384.md).
- **2026-05-21** — Build dock: `colorRgb`, shared hex popover, live preview without per-keystroke `syncBuildHud`. See [reasons/reason_284651.md](reasons/reason_284651.md).
- **2026-05-29** — Pixel board: forward-only paint log + public `/pixels.png` snapshot. See [reasons/reason_482901.md](reasons/reason_482901.md).
- **2026-05-24** — Per-tile floor `colorRgb` (Room → Floor hue ring); cube rotation steppers; tiles “today” note. See [reasons/reason_392847.md](reasons/reason_392847.md).
- **2026-06-17** — Principle + recorded decision: new server-rendered / clean-path routes must add Vercel rewrite parity in **both** `vercel.json` files in the same change (no SPA catch-all). See [reasons/reason_731654.md](reasons/reason_731654.md).
- **2026-06-18** — Recorded decision: server-simulated dynamic objects (first instance: World Cup soccer ball) stay server-authoritative with their own throttled `ballState` broadcast; seasonal feature is flag-isolated + deletable. See [reasons/reason_615240.md](reasons/reason_615240.md).
- **2026-06-18** — Recorded decision: first **per-room non-pathfinding movement** variant (soccer pitch straight-line, any-angle) — server-authoritative, reuses the per-tick follower, justified only by an obstacle-free room; client-only pitch visuals stay raycast-disabled. See [reasons/reason_248173.md](reasons/reason_248173.md).
- **2026-06-19** — Recorded decision: first **time-bucketed competitive state** (soccer tally resets daily at 00:00 UTC) — non-destructive (history archive), identity persists across resets, forward-only rollover on the in-process tick; previous day's champion drives a cosmetic client-only crowd flag. See [reasons/reason_407318.md](reasons/reason_407318.md).
- **2026-06-19** — Monetization boundary + recorded decision: **NIM rewards for gameplay goals** ship **Free Play Field only**, never in private 1v1 Matches, behind layered env-tunable anti-farming guards (deterministic idempotent `claimId`, per-wallet daily cap, global daily budget, Contested ≥2-player requirement, credited-last-kicker attribution that excludes Goalie deflections). Server-controlled **Goalies** defend every goal (A/B `kicker`/`blocker` model) and broadcast lightweight positions alongside the ball stream. See [reasons/reason_562094.md](reasons/reason_562094.md).
- **2026-06-19** — Goal-credit model revised (own-goal / deflection rule): a goal that **deflects off the Goalie** into the net — including a fumbled own-goal — now credits the **last real (human) kicker**, not nobody. The server tracks `lastRealKickerAddress` separately from the Goalie sentinel and credits it for the leaderboard **and** the Free Play NIM reward (still bounded by the same cap / budget / Contested guards); only a goal with no recent human touch credits nobody. This narrows but keeps the anti-farming boundary (the keeper still can't *score for itself*) while making saves feel fair, and supersedes the earlier "deflections credit nobody" wording. The ephemeral **1v1 Match Pitch** loop (Challenge → accept → match → return) ships behind the donut Action Wheel; Match goals are scored by which net is breached (own goals count for the opponent) and never pay NIM. See [reasons/reason_884213.md](reasons/reason_884213.md).
- **2026-06-22** — Goal-reward caps relaxed + Solo Goal: Free Play Field NIM pays at **full rate when Contested** (≥2 players) and **half rate for a Solo Goal** (one player); per-wallet daily cap and global daily budget default to **unlimited** (env knobs remain as emergency brakes). See [reasons/reason_391826.md](reasons/reason_391826.md).
- **2026-07-16** — Floor tile color: rectangular SV + hue-strip picker (full spectrum light/dark); hue ring remains for objects/sky. See [reasons/reason_581734.md](reasons/reason_581734.md).
- **2026-07-16** — Build dock: context controls must not exceed tool-card height; Floor spawn no longer shows Use room center in the dock. See [reasons/reason_628401.md](reasons/reason_628401.md).
- **2026-07-25** — Recorded decision: tutorial faucet Pay-Intents use `priority: true` so first-contact NIM jumps the Outbox + Payout Service queue ahead of the normal FIFO backlog. See [reasons/reason_981786.md](reasons/reason_981786.md).
- **2026-07-28** — Recorded decision: tutorial Unlock is a free wallet **message sign** (not a NIM send) so faucet settlement / zero balance cannot block the lesson; real pads stay Payment Intent. See [reasons/reason_452918.md](reasons/reason_452918.md).
- **2026-08-12** — Recorded decision: Event Log scans for `/analytics` overview and daily-stats run in the Analytics Service sidecar, not on the game event loop; no in-process fallback. See [reasons/reason_194837.md](reasons/reason_194837.md).
- **2026-08-18** — Recorded decision: occupied-room presence is one-player `stateDelta` (pose omitted for grid Path Playback walkers); `moveOrder` stamps analytic pose + `serverNowMs`; clients never rewind after drain except intentional snaps. See [reasons/reason_847293.md](reasons/reason_847293.md).
- **2026-08-18** - Path Playback poor-connection slice: `walkId`, welcome in-flight `moveOrder`s, ~1 Hz analytic `poseHeartbeat` (never-rewind / implicit abort), one-shot order/abort duplicate. Tick pose rate stays cut. See [reasons/reason_192847.md](reasons/reason_192847.md).
- **2026-08-22** — Split SPA hosting: Vercel (and client/server `prebuild`) must build `@nspace/i18n` before the SPA/API; Docker copies `packages/i18n`. See [reasons/reason_123497.md](reasons/reason_123497.md).
- **2026-08-28** — Principle + recorded decision: in-room mini-games (first: Mosquito Tag) stay in the current room and out of World Cup / Match Pitch; Games Wheel must not stay soccer-flag-gated once a non-soccer game exists. See [reasons/reason_274859.md](reasons/reason_274859.md).
- **2026-08-29** — Mosquito Tag: Participants walk during Tag Countdown; Stung is a Path Playback slow, not a freeze. See [reasons/reason_496281.md](reasons/reason_496281.md).
- **2026-08-29** — Login streak credits a UTC calendar day of wallet world presence (WS enter / cached JWT), not only Hub/Pay verify. See [reasons/reason_264819.md](reasons/reason_264819.md).
- **2026-08-29** — Mosquito Tag: Tag Room Lock (no Teleporter / room change for Participants during Countdown and Tag Round) and Participant Edge Markers. See [reasons/reason_518473.md](reasons/reason_518473.md).
- **2026-08-30** — Mosquito Tag: Tag Round Pay Zoom (Nimiq Pay Participants get Telescope range during Countdown and Tag Round). See [reasons/reason_739261.md](reasons/reason_739261.md).
- **2026-08-31** - Login-gated standalone pages use a Sign-in Gate (not generic load errors); Campaign Creatives are hosted uploads, not remote URLs. See [reasons/reason_847615.md](reasons/reason_847615.md).
- **2026-08-31** - Nimiq Pay Payment Intent sends attach the memo as hex `data`/`recipientData` and UTF-8 `extraData` on the first attempt. See [reasons/reason_364829.md](reasons/reason_364829.md).
- **2026-11-21** - Operator presence Telegram is one hourly digest of the last 24 hours, not a ping per world entry. The scan stays on the Analytics Service. NIM in that digest is gameplay credit, not the later chain send. See [reasons/reason_582914.md](reasons/reason_582914.md).
- **2026-11-22** - A wallet cannot enter the world without a custom username. The login picker has no skip, the Pay tutorial no longer postpones it, and the hourly digest shows that name in its own column. See [reasons/reason_418276.md](reasons/reason_418276.md).
- **2026-11-22** - Admin dossier login history is an Analytics Service scan of one wallet: connected time, capped-gap active play, and gameplay NIM for the last 24 hours (or 7 days). See [reasons/reason_739284.md](reasons/reason_739284.md).
- **2026-11-22** - Event Log scans match a wallet by the compact NQ key (spaces removed, uppercase), the same key as profiles. See [reasons/reason_582731.md](reasons/reason_582731.md).
- **2026-12-19** — Build hotbar replaces the full-width dock; options on demand, anchored selection toolbar; unavailable categories and floor tools are hidden. See [reasons/reason_512903.md](reasons/reason_512903.md).
- **2026-12-27** - Session replay is rebuilt from the Event Log by the Analytics Service, for system admins only, and the log now keeps clicks that led nowhere. See [reasons/reason_640271.md](reasons/reason_640271.md).
- **2026-12-26** — Production deploys build and copy `data/` before the stop; only the final sync, the switch and the start are offline. A failed start goes back to the previous version without restoring `data/`. See [reasons/reason_604817.md](reasons/reason_604817.md).
- **2026-12-27** — Principles: community games are a front end on platform-owned rules with named settings, and quick 1v1 games stay in the world, many per room. Built the same day: `addons/`, `server/src/communityGames/`, `client/src/communityGames/`. See [reasons/reason_641870.md](reasons/reason_641870.md).
- **2026-12-27** — Principles: rooms are recorded from what the server told them, with an end date for each kind of record, and what a player keeps back is removed before an AI service gets anything. See [reasons/reason_728415.md](reasons/reason_728415.md).
- **2026-12-28** — Decision: your own avatar may walk before the server answers, and what the server checks still goes by the server's place. See [reasons/reason_518264.md](reasons/reason_518264.md).
- **2026-12-27** — Principle: the platform for community games grows by proposals, and our own games use nothing special. See [reasons/reason_305816.md](reasons/reason_305816.md).
- **2026-12-28** — Principles: finding a place, entering it and joining a game are separate choices, and experiences use the same world as everyday play. See [reasons/reason_486392.md](reasons/reason_486392.md).
- **2026-12-28** — Principle: finding a room and entering it are separate; the World map only advertises what everybody may find. See [reasons/reason_573914.md](reasons/reason_573914.md).
- **2026-12-29** — Principle: one frame for all windows (at most half of the picture, pages instead of scrolling, the same way out everywhere), one column for notices, one color selector. See [reasons/reason_518204.md](reasons/reason_518204.md).
- **2026-12-29** — Principle: the game answers in the world, and the same for every amount. See [reasons/reason_583146.md](reasons/reason_583146.md).
- **2026-12-29** — Principle: what a player has done here only grows. See [reasons/reason_709254.md](reasons/reason_709254.md).
- **2026-12-29** — Principle: a game may take players to a world of its own, when they chose it, in a room that is temporary and private, with a way back that is ours. See [reasons/reason_472903.md](reasons/reason_472903.md).
- **2026-12-29** — Principle: a place that is always open asks nobody to wait, and the room sees that it is lived in; jumping into a banner is choosing to go. See [reasons/reason_836157.md](reasons/reason_836157.md).
- **2026-12-29** — Principle: games of the server run in rooms that do not stay, and pictures explain them. See [reasons/reason_462917.md](reasons/reason_462917.md).
- **2026-12-30** — Principles: people go to the world of a game one by one, never as a group that has to gather; a game that begins together begins on the clock; and what happens in there can be replayed like any other room. See [reasons/reason_649317.md](reasons/reason_649317.md).
