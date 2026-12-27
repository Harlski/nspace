<!--
Addon submission. Guide: docs/addons/making-a-game.md. Rules: docs/addons/guidelines.md.
Needs something the platform cannot do? See docs/addons/proposing-a-change.md first.
Open the pull request with ?template=addon.md in the address, or copy this file into the description.
No real names, wallets or activity figures of players, in text, code or video.
-->

# Addon: <name>

## Outline

- **What it does, and for whom:**
- **One round, step by step (who joins, what they see, how it ends):**
- **What it does not do:**
- **What it would need that the platform cannot do yet (link the proposal):**

## Declaration

The review compares this with what the code does. Write "none" where nothing applies.

| | Declared |
|---|---|
| Id, version, `apiVersion` | |
| Kind of game, and its settings in `rules` | |
| System functions it calls, and when | |
| What the panel shows, and when | |
| What it keeps about a player | |
| Connections, popups, navigation, browser storage | none |
| Exceptions to the frame or its policy | none |

## Dependencies

Runtime dependencies: none

<!-- Otherwise one row each. Prefer code in your own folder.
| Package and version | Why it is needed | What it would take without it | Install script or native code? |
-->

## Budget

How you measured (players, minutes, device):

| | Measured |
|---|---|
| Calls per second, peak | |
| Bundle size (KB) | |
| Memory after a long run (MB) | |
| Longest task (ms) | |

## Threat notes

- What a player gains by changing the front end in their own browser, and what stops them:
- How a player could annoy others with it:
- What happens when the frame crashes, is slow, or loses its connection:

## Evidence per rule

One line for each rule in the guidelines: how you met it, and where to see it. The review collects its own evidence and does not rely on this list.

| Rule | How it is met |
|---|---|
| VAL-01 | |

Video (optional; shows intent, not proof):

## Known limits

- What the numbers do not show:
- Not tested:

## Confirm

- [ ] `npm run addon:check -- <name>` says `ok`, and I played it in the lab, also on a phone screen.
- [ ] I wrote this code or may contribute it under the repository's licence.
- [ ] I know that a person decides, that merging leaves the addon switched off, and that a new push needs a new review.
