# Reasons — 0.16.1 (patch-notes version)

**Patch-notes version:** `0.16.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Each release has one forum topic with its update cards; players react to each card and comment.

---

## By area

### Repo / docs

- Asked for by the owner: patch notes should be a thread where players post feedback or react to each card; admins can lock topics (until now only on `/forum`).
- `CONTEXT.md`: **Release Topic**, **Card Reaction**. `docs/features-checklist.md`, `patchnote/README.md` (card file names are ids).

### Client

- `client/src/forum/cards.ts`, `cards.css`: the reaction row (four reactions and Comment; after a reaction the label asks why) and the cards at the top of a topic. Rows of the same card on screen follow each other.
- `client/src/updates/viewer.ts`: `feedback` option; the row stays hidden when the server does not know the release (a client that is online before its server) or cannot be reached. Own layout for a phone held sideways: the footer was squeezed there.
- `client/src/updates/collect.ts`: cards have `id`; `isOverview`. A comment on the overview is about the whole release and quotes nothing.
- `client/src/forum/panel.ts`: a row of the Updates tab opens the topic, or the cards alone when the server cannot be asked. `ForumPanel.feedback` is what the splash uses. `client/src/forum/page.ts`: `/forum/t/<id>?about=<card>` starts a comment on a card.
- `client/src/patchnotes/mountPatchnotesPage.ts`: reactions below the cards and a link to the comments, asked for per release when it is shown.
- A comment on a card is an ordinary post that starts with a quote of the card title, so no new post format.
- Texts `updates.*` in all six languages.
- **Lock** for admins at the top of a topic in the in-game panel. A locked release shows no **Comment** buttons, on the splash and `/patchnotes` too (`ReleaseTopic.locked`), and nobody is asked to sign in or pick a username to write in a locked topic.

### Server

- `server/src/forum/forumReleases.ts`: reads `patchnote/versions/*/cards/cards.json` at start, opens missing topics, follows corrected titles and lines. Topics are written by `NIMIQ_SPACE`, which is not a wallet: shown as Nimiq Space with the team mark, no profile, no achievements, its first post cannot be liked or taken down by reports.
- `forumStore.ts`: `threads.release` (unique) and `card_reactions (thread_id, card, wallet, kind, at)`. The hearts of the cards count as the likes of the topic. Releases are left out of new topics, and out of all topics and suggestions until somebody commented: 19 past releases would push everything else away.
- `forumRoutes.ts`: three `/api/forum/releases` routes. Reacting needs a session but no username, as nobody is shown; muted players cannot. Comments by players go to Telegram, because nobody follows a topic that no person started.
- Tests: `server/test/forumReleases.test.ts`, `client/src/forum/cards.test.ts`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- `Dockerfile` copies `patchnote/versions`; `.dockerignore` leaves its pictures and texts out of the build context.
