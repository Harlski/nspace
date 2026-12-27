# 0030 - Gold rooms

## Status

Accepted

## Context

Players can own spaces on land, but nothing draws others to them. Viewers of the stream need a reason to sign in, and supporters want to give something that everyone sees. Mining pays little on purpose (Daily Earn Allowance), so a big reward has to come from someone's payment and has to last as long as they paid for.

## Decision

- A **Gold Room Gift** turns one space gold for 10, 20 or 30 minutes at $0.30 a minute. All of it goes to the players who mine there, paid through the Pay-Intent Outbox.
- **One gold room at a time**, game-wide: there is one Resident, and players gather instead of spreading out. Paid gifts queue.
- **Waves**: 10 blocks every 100 seconds, one per player and wave. The budget cannot be used up at the start, and a longer gift means more gold, not better gold.
- **An overlay, not an edit**: the saved blocks stay as they are. The server tells clients which ones are gold and claimable. Only bare spaces get temporary blocks, and those are written down before they are placed so that a crash cannot leave them behind.
- **Only what everyone can reach turns to payable gold**: a block needs a side that can be walked to from a public path, with gates counted as closed. A walled-in space offers the outside of its wall. A space without 10 such blocks, floor tiles or spots for temporary blocks cannot be picked, and is checked again when the gold starts.
- **Nothing is held before payment.** Any confirmed payment, however late, is honoured by queueing it, so no refunds are needed. If the chosen space can no longer be used, the gold goes to the public middle of the map.
- Gold is **outside the Daily Earn Allowance**, because it is not the game's own money. Instead: the giver cannot mine it, one wallet per connection, the Mining Challenge, and a hard stop at the amount paid.
- While it lasts nobody can build in the space or be blocked from it by the owner. Owners can opt out beforehand; admins can move it away at any time.

- **Twitch subs** turn the Resident's own Space gold (the public middle if it has none) from the game's own money: 5 minutes, 10 blocks every 30 seconds, an amount per sub and per day that only an admin sets. Nimiq Live reports the sub; it cannot ask for gold in any other way. A sub starts only when the payout wallet covers it on top of the payouts already waiting, and it never goes before a gift somebody paid for. What nobody mines was never paid out, so it stays in the wallet and is not owed to anyone. The Resident tops the wallet up from its own.
- **The thanks for a sub go over the Resident's head**, as a card on the page that follows its avatar, not as a chat line or a block. The server says who and to which wallet (`thanks` in `goldRoom`); it needs no message from the Resident, so it also works while that bot is an older version.

## Consequences

- Gifts have to be paid into the payout wallet, or the payouts come out of the game's own funds.
- What nobody mined stays in the payout wallet and is counted on `/admin/land`. It is meant for later rooms that no sponsor picked.
- One wallet per connection also stops a second player in the same household or behind the same mobile network address.
- Rooms paid for by advertisers can reuse the engine with another kind of banner.
