---
status: accepted
---

# An AI service may read how people play, and what a player keeps back never leaves our server

Admins cannot watch every visit. We want help with three things: what happened in a visit, where the game gets in the way over many visits, and whether somebody's mining looks like a program. An AI service can read far more than we can, but then play data goes to another company. The owner decided that this is fine, that the Privacy Policy has to say so, and that a player can keep their name and messages out of it.

## Decision

**One way out.** Only `server/src/ai/claude.ts` talks to the AI service (Anthropic's Claude), and it only takes a `Handoff` (`server/src/ai/handoff.ts`).

**Taken out before, not hidden after.** A player who opts out is a number in the hand-off: P1, P2. Their name and messages are removed on our server before anything is sent. We never send them with a request to ignore them. This also covers what others write: their name in somebody else's message becomes their number, and a message that still seems to contain it is left out whole.

**For everybody.** Wallet addresses, whispers and IP addresses are never sent, and an email address in a message is removed. Guests cannot choose, so they count as opted out.

**It fails closed.** `seal` only lets text through that went through `own` (our labels) or `words` (anything a player may have written). A field somebody adds later throws an error instead of going out unchecked.

**Names come back here.** The answer speaks of P1. Our server puts the name in, for the admin only.

**It only speaks.** Nothing in the game happens because of an answer. Automation Review shows numbers first, the AI can comment on them, and a person decides whether to open a Mining Challenge.

**Choice.** `GET`/`PUT /api/player/choices` holds `noAi` and `inVideos` per wallet; the player finds both under Privacy in the Player Menu. AI is allowed until they say no, videos only once they say yes.

## Considered options

- **Tell the AI not to use names of players who opted out.** Rejected: they would have been sent.
- **Opt in instead of opt out.** Rejected by the owner. Names and room chat are visible to every player in the room, and the policy says what they are used for.
- **Never send any name or message.** Simpler, but chat often explains why somebody got stuck, and names make it possible to follow who talks to whom.
- **Run a model of our own.** Rejected for now: a server of its own, for a tool admins use a few times a day.

## Consequences

- Off until `ANTHROPIC_API_KEY` is set **and** `aiReviewEnabled` is on in `/admin/settings`. The policy that describes it must be live first.
- A nickname we do not know, or a very unusual spelling, can slip through in what other people write. The policy says so.
- What was sent before an opt-out cannot be taken back. Anthropic normally deletes it within 30 days.
- Whoever adds something to a hand-off decides whether it is ours or a player's. When in doubt it goes through `words`.
- Cost is bounded by `AI_REVIEW_MAX_PER_DAY` (default 200 questions a day). The same question about the same data is answered from memory.
