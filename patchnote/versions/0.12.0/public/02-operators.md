# Public patch notes — operators (`0.12.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [NEW] **Land** (pilot): players buy land with NIM and build on it. It is **off in production** until you switch it on under **Land** in `/admin/settings`: **Off**, **Admin only** (system admins can enter and buy, with real NIM) or **On**.
- [NEW] Official rooms can sell the land around them. Tick **Sell land around it** when creating an official room, or **Sell land around this room** on its card in `/admin/rooms`. Each room has its own price. Turning it off stops sales; land already sold stays with its owners.
- [NEW] `/admin/land` lists payments that arrived too late and need a refund.
- [NEW] **Admin → Bots** has a slider for the number of bots in the current room.
- [OPS] Optional `LAND_ENABLED` (`1`, `admin` or `0`) sets the starting value for Land. The admin setting wins once it is saved.
- [OPS] Land is stored in `land.sqlite`, plus one `land-<room id>.sqlite` for each extra room, in the server data folder. Include them in backups.
- [OPS] Deploy the payment intent service together with the server. Land payments go to `PAYMENT_INTENT_COSMETIC_RECIPIENT_ADDRESS`.
