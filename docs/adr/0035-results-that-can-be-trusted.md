---
status: accepted
---

# Results of the games count when they were fair, and can be watched when they cannot help anybody any more

The Experience Hall got achievements, replays, days that can be looked back on, links into a game, and games that whoever invites can change. Each of them gives somebody a reason to look for a way around the game.

## Decision

**A changed game counts for nothing.** Slower beams or a layout one has practised would make every board worthless. We do not keep boards for each set of settings either: nobody could compare them. So a game with settings or a seed gives no win, no achievement and no replay, and says so before it begins.

**A full lobby is worth something only when people were in it.** Accounts cost nothing, so the number of them says little. All seats have to stay to the end, most of them have to play along, and they have to come from at least half as many internet addresses as there are seats. To win such a game has to have been close. We would rather miss a full lobby in one house than hand it to somebody with eight windows.

**A run of the day can be watched when nobody can play that layout any more.** That is 30 minutes after midnight UTC, because a run that began before midnight goes on after it. The server does not say earlier that there is a replay.

**A replay is what the players were told,** the same lines that session replay reads. The game draws them. There is no second format, and a replay cannot show anything that was hidden from the players.

**A shared replay is open to whoever has the link,** without an account. The code cannot be guessed, and it only exists for runs that are on a board that everybody can see. It is copied when somebody shares it, so the link does not break when somebody plays better.

## Consequences

- A game from before a change of the view has to stay readable for as long as its replays are kept. For the best runs alone that has no end. When a game changes too much, delete its rows in `hall_replays` and `hall_shared`.
- Whoever is taken out of a game can come back as a new guest. For accounts it holds for the whole group of games.
- People who play behind one address (a school, a phone network) may not get the achievements of a full lobby.
- A replay shows names and pictures to people who are not signed in. Blocking somebody does not take their runs from the boards, as before.
