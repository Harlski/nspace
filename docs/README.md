# nspace documentation

Start with **[getting-started.md](getting-started.md)** to install, run, and explore the game. The [root README](../README.md) is a short overview; **[AGENTS.md](../AGENTS.md)** maps this folder and key source files for contributors and automation.

---

## Using the game & the repo

| Document | Contents |
|----------|----------|
| [getting-started.md](getting-started.md) | Install, env vars, controls, Docker overview, project tree |
| [features-checklist.md](features-checklist.md) | What the server and client implement today (WebSocket, rooms, build, replay, etc.) |
| [friends.md](friends.md) | Friends, availability, requests, parties and travel |
| [homes.md](homes.md) | Personal rooms, door permissions, displays and guestbook |
| [experiences.md](experiences.md) | Building and playing an experience in a player room |
| [experience-hall.md](experience-hall.md) | Games of the server itself: lines, runs, leaderboards, how to add one |
| [guests.md](guests.md) | Playing without an account: the front page, the Arcade, what guests can do |
| [games-in-posts.md](games-in-posts.md) | Games of the hall, and the Arcade itself, inside a post on X |
| [world-map.md](world-map.md) | World map, previews, live activities and bookmarks |
| [build.md](build.md) | Stack, world model, authority, rendering, high-level message flow |
| [build_menu.md](build_menu.md) | **Build bottom dock** — component names, selection vs placement, how to reference UI in feedback |
| [process.md](process.md) | How to extend synced features, tick loop, env vars, local dev, rate limits |
| [THE-LARGER-SYSTEM.md](THE-LARGER-SYSTEM.md) | Evolving design principles and cross-cutting decisions; substantive edits ship a companion file in [reasons/](reasons/) (see also [MEMORY.md](../MEMORY.md)) |
| [patchnotes-release.md](patchnotes-release.md) | How to write `patchnote/…/public/*.md` (tiers, optional **`04-hotfix.md`**, brevity, optional `[NEW]`/`[FIX]`/… tags for in-app `/patchnotes`) |
| [reasons/](reasons/) | `THE-LARGER-SYSTEM` edit rationales only: `reason_{six-digit-id}.md` |
| [adr/](adr/) | **Architecture Decision Records** (`NNNN-slug.md`) — hard-to-reverse, non-obvious decisions and why they were made |
| [signboards-admin-guide.md](signboards-admin-guide.md) | Signboard rules by room, WebSocket messages, persistence |
| [advertise-guide.md](advertise-guide.md) | **Paid billboard campaigns** — advertiser flow, prepaid visibility, admin placement; live page **`/advertise/how-it-works`** |

## Styling & assets

| Document | Contents |
|----------|----------|
| [ui-styling.md](ui-styling.md) | In-game HUD chrome; Nimiq UI Kit as control reference; immersion-first surfaces |
| [tile.md](tile.md) | Grid, camera, and **current** floor/block mesh sizes (per-tile floor color + instanced top quads) |
| [NIMIQDESIGN.md](NIMIQDESIGN.md) | How `@nimiq/identicons` is wired for avatars (client + server) |

## Deploy & operations

| Document | Contents |
|----------|----------|
| [day-night.md](day-night.md) | Day and night sky in the Hub and the Commons: modes, how it is drawn, removing it |
| [holiday-dressing.md](holiday-dressing.md) | Temporary seasonal decorations: dates, admin switch, adding a season, removing it |
| [sound.md](sound.md) | Music and sound effects: which room plays what, when an effect sounds, adding a track |
| [live-service-implementation.md](live-service-implementation.md) | Split SPA + API, Docker services, env vars, persistence — **as run today** |
| [deploy-github-docker.md](deploy-github-docker.md) | GitHub Actions → VPS; SSH keys and secrets |
| [docker-deployment.md](docker-deployment.md) | Compose, volumes, **payout** sidecar (default), **analytics** sidecar (default), optional **payment-intent** sidecar (profile `payment`), common operations |

## Security & payouts

| Document | Contents |
|----------|----------|
| [SECURITY-REVIEW.md](SECURITY-REVIEW.md) | Checklist before making the repo public; production reminders |
| [JWT-SECURITY-ISSUE.md](JWT-SECURITY-ISSUE.md) | JWT startup rules + link to archived audit |
| [integrations.md](integrations.md) | Integration Events (Nimiq Live / Resident): signing, event catalogue, Header Announcements |
| [nim-payout-tracing.md](nim-payout-tracing.md) | `NIM_PAYOUT_TX_TRACE` log reference (Payout Service) |
| [payout-cutover-runbook.md](payout-cutover-runbook.md) | Hard cutover from in-process payouts to the sidecar |
| [toremove/README.md](toremove/README.md) | **Local-only** incident log (`LEARNEDLESSONS.md` next to it — not in git); see [AGENTS.md](../AGENTS.md) |

## Main-site HTML (analytics, admin, payouts UI)

| Document | Contents |
|----------|----------|
| [main-site-design.md](main-site-design.md) | Shell, tokens, and layout for server-rendered routes (`/analytics`, `/admin`, `/stats`, …) |

## Localization

| Document | Contents |
|----------|----------|
| [localization.md](localization.md) | **Current:** `@nspace/i18n` + `@formatjs/intl`; Supported Locales `en` / `tr` / `pt-BR` / `vi` / `es` / `fil`; Player Menu Language; broader UI migration ongoing |
| [localization-implementation-plan.md](localization-implementation-plan.md) | Redirect stub → `localization.md` + [brainstorm/localization-implementation-plan.md](brainstorm/localization-implementation-plan.md) |

## Contributing

| Document | Contents |
|----------|----------|
| [CONTRIBUTING.md](CONTRIBUTING.md) | Fork/PR workflow, conventions, important file paths |
| [addons/overview.md](addons/overview.md) | **Games on Nimiq Space** - how they work, what is possible and what is not. Everything in `addons/` listed here is also public at **`/docs`** |
| [addons/for-agents.md](addons/for-agents.md) | The same for AI agents: a prompt to copy, the contract, how to test |
| [addons/making-a-game.md](addons/making-a-game.md) | **Make a game for Nimiq Space** - template, lab, `addon.json`, `space.js`, sending it in |
| [addons/worlds.md](addons/worlds.md), [addons/open-places.md](addons/open-places.md) | Games with a world of their own: halls, rooms on the clock, ways to play, banners, state and calls |
| [addons/proposing-a-change.md](addons/proposing-a-change.md) | Ask for a new setting, kind of game, limit or rule; [template](addons/proposals/template.md) |
| [addons/guidelines.md](addons/guidelines.md) | **Addon submissions** - rules (valid, faithful, not malicious), how a review is done, dependency check |
| [patchnote/README.md](../patchnote/README.md) | **Patch notes** per version: `versions/<version>/reasons.md` + `public/` (brief, players, operators, developers; optional **hotfix**); start from `versions/UNRELEASED/` |

---

## Brainstorm (not authoritative)

[brainstorm/README.md](brainstorm/README.md) — backlog, future protocols, archived plans, artist guides for **unshipped** art pipelines. These files **are** tracked in git for contributors; do not treat them as current product behavior. For **local-only** incident notes, use [toremove/README.md](toremove/README.md) instead.

These files are maintained manually; when code changes, update the relevant doc here or in `brainstorm/` as appropriate.
