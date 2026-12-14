# Public patch notes — operators (`0.10.0`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- [OPS] **Wilds (alpha/beta)** new server variables: `WILDS_ENABLED` (on by default outside production; in production it is off unless set to `1`), `WILDS_NIM_REWARD_SCALE` (default `0`, nothing is paid) and `WILDS_STORE_FILE` (default `server/data/wilds-state.json`). No migrations or Docker changes.
- [OPS] The Wilds are not in the rooms menu. Only admins can point a teleporter at them, in the teleporter's destination picker (zone 1). Non-admins who try to join directly are refused or sent to the Hub.
