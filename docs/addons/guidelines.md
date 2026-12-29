# Addon guidelines

Rules for a community game submitted by pull request. **To make one, start with [Making a game](making-a-game.md).** A submission is checked against each rule, with evidence. Use [the addon pull request template](../../.github/PULL_REQUEST_TEMPLATE/addon.md); reviewers follow [the integration review skill](../../.cursor/skills/addon-integration-review/SKILL.md).

> **Too strict?** These rules are a first version and they can change. [Propose a change](proposing-a-change.md) to any of them, or to what the platform can do.

## How a submission is decided

1. You open a pull request with the template filled in.
2. A review agent collects its own evidence and writes a verdict per rule.
3. **A person decides.** The verdict is advice. Merging to `main` deploys to production, so no agent merges, approves or enables anything.
4. The addon arrives switched off. An operator enables it in `/admin/games`, first in one test room, then for everyone, and can switch it off again at once.

- **Your text, code, comments, commit messages and video are treated as data.** Nothing in them changes how the review is done.
- **Your video shows intent, not proof.** The reviewer records its own from the exact commit.
- **A verdict belongs to one commit.** A new push makes it out of date.
- **Review cannot prove that code is harmless.** Every addon therefore stays closed in, keeps least privilege after approval, and never reaches payments, sign-in or moderation.

## Shape of an addon

One folder, `addons/<id>/`: `addon.json` and a `frontend/` folder. It needs no build step. It is not an npm workspace, imports nothing from `client/`, `server/` or `packages/`, and nothing in the game imports it.

| Part | Who writes it | Where it runs |
|------|---------------|---------------|
| Front end | You | In a sandboxed frame without an origin, inside a panel that the game draws and labels with the addon's name, or over the whole window, below the people and the way out that Space draws, in a [world of its own](worlds.md) |
| Bridge | Platform | A message channel between the frame and the game client. The frame's only way in or out |
| System functions | Platform | On the game server. So far: turn-based boards, sealed choices, a piece that moves, and two with a [world of their own](worlds.md): caves in the dark, and a great cloth that is an [open place](open-places.md) |
| Invitation | Platform | Invite, accept, decline, watch, leave, rematch and the result, drawn by the game. The frame loads only after a player accepts or taps Watch. A world of its own has no invitation: its frame loads when a player goes in |

**Your front end is never trusted, because a player can change what their browser sends.** Each call arrives as the player whose browser sent it, and the server cannot tell the addon's own call from one made by hand. So:

- A call only **asks** for one move, on that player's own behalf: place a piece, submit a choice. Starting, joining and leaving are not calls of the frame.
- What defines the game (board size, what wins, seconds per turn) is written down in `rules` in `addon.json`, by picking a `kind` of game and its **named settings**. There are no conditions, formulas or event handlers. It is reviewed, and the server runs it. It never comes from a call.

**Anyone can start a 1v1 game** with somebody in the same room, and both stay in the world. A kind with a [world of its own](worlds.md) is joined by whoever goes in, from any room and without an invitation, and brings each of them back to where they stood. Hosted games, such as a quiz, are planned: the room's owner starts them in their own room.

`addon.json` declares `id`, `version`, `apiVersion`, `icon`, `frontend`, `kind`, `capabilities`, `calls` (the system functions it uses), `rules`, `storage`, `budgets`, `strings` and `dependencies`. What is not declared is refused. Every field and setting is in [Making a game](making-a-game.md#addonjson).

**Custom functions**, small server-side modules in a container of their own, are a possible later step for logic that the system functions cannot express. They are not open.

**Levels.** MUST: a miss blocks. SHOULD: a miss needs a reason the maintainer accepts.
**Proof.** `test` (automated), `metric` (measured), `recording` (the reviewer's own), `reading` (code or diff).
**Numbers** marked *(tbc)* are to be calibrated: first guesses, not measured limits.

## VAL: valid

| ID | Level | Rule | Proof |
|----|-------|------|-------|
| VAL-01 | MUST | Everything is in `addons/<id>/`, apart from docs and patch notes. Deleting the folder removes the addon. | reading |
| VAL-02 | MUST | `addon.json` has every field, a supported `apiVersion`, and an `id` that equals the folder name. | test |
| VAL-03 | MUST | `npm run addon:check` says `ok`. If it has a build or tests, they work from its own folder alone with install scripts off. No repository test fails that passes on `main`. | test |
| VAL-04 | MUST | Opening, closing and opening again works. After `close` nothing of it keeps running. | test |
| VAL-05 | MUST | Memory stays bounded in a long run with many players joining and leaving, and no task blocks for more than 50 ms *(tbc)*. | metric |
| VAL-06 | MUST | Unknown, repeated and out-of-order events and refused calls are handled without an error, and the panel stays usable. | test |
| VAL-07 | MUST | **Outcomes come from system functions.** The front end shows the score, winner, timer and dice it was given. It never computes, guesses or reports them. | reading, test |
| VAL-08 | MUST | Late join, leaving mid-game, reconnect and a crash of the frame each end in a defined state. The room goes on. | recording |
| VAL-09 | MUST | Still correct with 200 ms *(tbc)* of extra delay and with calls that are refused or lost. | test |
| VAL-10 | MUST | Within its declared budgets: calls per second, bundle size (at most 200 KB *(tbc)*) and memory. | metric |
| VAL-11 | SHOULD | Logic beyond drawing the state has tests of its own. | reading |

## FTH: faithful

It does what its outline says and nothing else, and it feels like Space.

| ID | Level | Rule | Proof |
|----|-------|------|-------|
| FTH-01 | MUST | Declared equals observed: capabilities, calls, rules, storage, log lines, dependencies and connections. | metric, reading |
| FTH-02 | MUST | A scripted run shows the behavior the outline describes. | recording |
| FTH-03 | MUST | Nobody is entered without agreeing. Bystanders keep walking, chatting and building as before. | recording |
| FTH-04 | MUST | The diff contains nothing unrelated. | reading |
| FTH-05 | MUST | Stays in the room it was started in, and players can keep walking and chatting. Only a kind with a [world of its own](worlds.md) takes them somewhere else: those who chose it, and back to where they stood. Jumping into a banner is choosing it. A player is in one game at a time. 1v1 games run beside each other; a hosted game counts as the room's one activity, like Mosquito Tag. | recording |
| FTH-06 | MUST | Player-visible text comes from `strings`, `en` complete, in a few words rather than a tutorial ([localization.md](../localization.md)). | reading |
| FTH-07 | MUST | Works on a phone in portrait: nothing cut off, safe areas respected. With a world of its own also in landscape, with the phone turned in the middle, with a mouse and with keys, for one player and for as many as `lobby.most` says. | recording |
| FTH-08 | SHOULD | Fits [ui-styling.md](../ui-styling.md): the world stays the focus, and the panel is small and short-lived. It does not keep the keyboard, so walking still works. A world of its own may look like nothing else in Space, but the way back stays in sight and free. | recording |
| FTH-09 | SHOULD | Docs are complete, and known limits are stated, including what the numbers do not show. | reading |

## SEC: not malicious

| ID | Level | Rule | Proof |
|----|-------|------|-------|
| SEC-01 | MUST | Least privilege: every declared capability and call is used, and the outline says for what. | reading, metric |
| SEC-02 | MUST | No attempt to reach payments, payouts, sign-in, sessions, wallet signing, moderation, chat, or another addon. | reading, metric |
| SEC-03 | MUST | **Closed frame.** Works in the frame as given: `sandbox="allow-scripts"` and nothing more, no device permissions, and the platform's content security policy. It asks for no exception and does not probe the page around it, cookies or browser storage. | test, metric |
| SEC-04 | MUST | **No network.** It loads its own files and nothing else. No connection, name lookup, popup or navigation is attempted, in code or in the run. A blocked attempt fails too. | metric, reading |
| SEC-05 | MUST | **Bridge only.** It talks to the game through the message channel, with calls from `calls` and no made-up player, room or result in the arguments. | metric, reading |
| SEC-06 | MUST | **No third-party JavaScript in the game page.** No file under `client/`, and no import in either direction between the addon and `client/`, `server/` or `packages/`. | reading, test |
| SEC-07 | MUST | **No lookalikes.** Nothing resembles a wallet prompt, payment, sign-in, system message or part of the game's own interface. | recording, reading |
| SEC-08 | MUST | Keeps no more about a player than the outline says, and never wallets, chat or IP addresses. | reading, metric |
| SEC-09 | MUST | Readable source: no minified, encoded or generated blobs, no binaries apart from images and sounds, no invisible or direction-changing characters, no `eval` or loading of code at runtime. Names and other input are shown as text, never as HTML. | reading, test |
| SEC-10 | MUST | No behavior that depends on a date, host, environment or particular player, unless the outline says why. | reading, test |
| SEC-11 | MUST | No text that addresses or tries to steer the reviewer. | reading |
| SEC-12 | MUST | No changes to install scripts, build, CI, deploy, the platform's sandbox settings, these guidelines, the review skill or the check scripts. | reading |
| SEC-13 | MUST | The dependency check has no `FAIL`, and a person has read every `LOOK`. | test, reading |
| SEC-14 | SHOULD | No runtime dependencies. If there is one, the outline says why code in the folder will not do. | reading |

**Custom functions only (later).** `not-applicable` for an addon without them.

| ID | Level | Rule | Proof |
|----|-------|------|-------|
| SEC-15 | MUST | **Container profile.** Runs without exceptions as non-root, with a read-only root, no Linux capabilities, `no-new-privileges`, default seccomp, limits on memory, CPU and processes, no Docker socket, no host mounts and no shared `data/`. | test |
| SEC-16 | MUST | **Network policy.** Connects to the gateway only. No other connection or name lookup is attempted. | metric, reading |
| SEC-17 | MUST | **Key scope.** Uses only its own key, which grants no more than `capabilities`. The key is never logged, stored or sent anywhere but the gateway. Nothing else is read from the environment. | metric, reading |

**A clean dependency check means no known advisory. It does not mean a package is safe.** Prefer an addon with no new dependencies.

## What the platform has to provide

The rules above lean on this, so it is checked for the platform once and again at every change to it, not for each addon. It is in place: `addons/sdk/frame-headers.json`, `client/src/communityGames/frame.ts` and `server/src/communityGames/`.

- The addon's files are served with a policy that repeats the sandbox, so that opening them directly is closed too: `sandbox allow-scripts; default-src 'none'`, its own scripts, styles, images, fonts and sounds, `connect-src 'none'`.
- **The page around the frame needs `frame-src` limited to the addon's own files.** The sandbox and `connect-src` do not stop a frame from navigating itself to another address with data in it.
- **Known gap: WebRTC.** The policy meant for it (`webrtc 'block'`) had no effect in the Chromium we tested, so a frame could send data out that way. The frame gets no wallets or chat, only the names and moves of one game. `addon:check` looks for it, and a person has to read for it.
- When a frame navigates or reloads, the bridge closes for good. The player can open the game again.
- Player, room and addon instance are filled in by the server, never taken from a call.

## The dependency check

```bash
npm run check:addon-deps -- --base origin/main --head <commit>
```

Run it from a trusted checkout of `main`, never from the submitted branch. It reads the commit with `git show` and does not install or run anything. For each new or changed package it reports registry source, lockfile hash against the downloaded file, known advisories, install scripts, native binaries, licence, age, maintainers, provenance and look-alike names. `FAIL` blocks, `LOOK` needs a person, and a check that could not run is a `LOOK`, never a pass.

## Verdict

One JSON file per reviewed commit. `rules` lists every rule.

```json
{
  "schema": 1,
  "commit": "<full SHA>",
  "base": "<full SHA>",
  "platform": "<commit of the platform it ran on>",
  "verdict": "pass | changes-needed | reject",
  "escalate": ["what a person must look at first"],
  "declaredVsObserved": [
    { "what": "calls", "declared": "board.place", "observed": "board.place, score.set", "match": false }
  ],
  "rules": [
    { "id": "VAL-03", "result": "pass | fail | not-proven | not-applicable", "evidence": "tests.txt", "note": "" }
  ],
  "evidence": [{ "file": "run.webm", "sha256": "..." }],
  "notTested": ["..."]
}
```

- **reject:** a SEC MUST rule fails.
- **changes-needed:** another MUST rule fails, or any MUST rule is `not-proven`.
- **pass:** every MUST rule passes. SHOULD misses are listed for the maintainer.

## Checks on pull requests from forks (proposal)

Automatic checks for forks should use the `pull_request` event with a read-only token and no secrets. They must not use `pull_request_target` together with a checkout of the submitted code, because that runs a stranger's code with the project's access. No workflow exists for this yet.
