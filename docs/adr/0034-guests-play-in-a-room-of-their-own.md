---
status: accepted
---

# People without an account play in a room of their own, and the server only listens to what is on a list

Nimiq Space asked for an account before anybody could see what it is. Making one takes a wallet, and few people make a wallet for something they do not know yet. So everybody can play at once now, and an account is what one wants afterwards.

A guest costs nothing. Whoever is thrown out is back a second later as somebody else. That decides most of what follows.

## Decision

**One room for guests, and no other.** The Arcade has the games and a gateway. Guests are not let into the Hub with a few things switched off.

**A list of what they may do.** `guestMay` names the messages the server takes from a guest. Everything else is refused, also what somebody adds next year. For the HTTP API a guest is somebody who has not signed in at all.

**No words.** Guests have the emojis of the wheel. The server compares the text with the list, so nothing else gets through.

**Nothing of theirs counts.** No board, no NIM, no win against them alone. Their best results are in their browser.

**The people with an account decide.** Whoever invites can let guests in, and does not by default. Guests only see games that let them in.

**Agreeing comes first.** The front page shows who one is and one button. Nothing is recorded before that button, as it is where they agree to the Terms and the Privacy Policy, and play is recorded from then on.

## Considered options

- **Straight into the game, and ask later.** One press less. Rejected: play is recorded, also for session replay, and people have to know that first. Whoever comes back does go straight in.
- **Guests in the Hub.** Rejected: a hundred of them would be more than everybody else there, and each feature of the Hub would need its own answer to what a guest may do.
- **A board for guests.** Rejected for now: a new guest is one press away, so it would show who cheats best.
- **A name of their choice.** Rejected: it would be a way to write to everybody, and needs somebody to look after it.
- **An account made in the background.** Rejected: a wallet somebody does not know about is one they lose, with what is in it.

## Consequences

- Off until an admin turns it on. The Terms and the Privacy Policy that describe it must be live first, and with a new version of them everybody is asked once more.
- What a guest has done stays with the guest. Nothing is carried over when they sign in.
- One address on the internet can have a limited number of guests, which also hits a school or a phone network. `GUESTS_PER_IP` is for that.
- Guests are left out of the numbers about players.
