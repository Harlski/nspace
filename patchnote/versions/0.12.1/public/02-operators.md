# Public patch notes — operators (`0.12.1`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [NEW] `/admin/land` is now the place to manage Land: who can enter, prices, the name of each room, sales on or off, and late payments.
- [NEW] Set a default price per tile. Each room can follow it or have a price of its own.
- [NEW] Switch between rooms to see a map and list of the sold land, its owners, totals and the latest sales. You can rename any space.
- [NEW] Optional limit on how many tiles one player can own in a room.
- [CHANGE] Land prices moved from `/admin/rooms` to `/admin/land`. Rooms with a saved price keep it; the others follow the default, which starts at 20 NIM.
