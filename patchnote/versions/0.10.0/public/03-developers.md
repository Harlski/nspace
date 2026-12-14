# Public patch notes — developers (`0.10.0`)

**Audience:** contributors and integrators — APIs, WS messages, module boundaries, notable refactors.  
**Depth:** summarized technical changelog; not a full file list (that stays in [../reasons.md](../reasons.md)).

---

- [NEW] **Wilds (alpha/beta)** feature module (`server/src/wilds/`, `client/src/wilds/`) with four zone rooms (`dev-wilds`, `dev-wilds-2`..`-4`). New WS messages: client→server `wildsEngage`, `wildsPlace`, `wildsRemove`, `wildsPickAbility`, `wildsEat`, `wildsPong`; server→client `wildsWelcome`, `wildsSelf`, `wildsNodes`, `wildsEnemies`, `wildsBags`, `wildsBlocks`, `wildsGates`, `wildsTelegraph`, `wildsTelegraphEnd`, `wildsHit`, `wildsHeal`, `wildsSwing` (with `cdMs`), `wildsGateShort`, `wildsGain`, `wildsNotice`, `wildsDeath`, `wildsCleared`, `wildsPing`.
- [CHANGE] Access is teleporter only. The room catalog hides Wilds rooms from non-admins. `canTeleporterDestinationRoom` allows only `dev-wilds`, and only for admins. `joinRoom` into a Wilds room is `forbidden` for non-admins. `enterPortal` lands players on the zone spawn. Reconnects without an active run go to the Hub.
- `Game` exposes `setWorldTapInterceptor`, `setWorldContextInterceptor`, `setHideSelfNameTag` and `addFrameHook` for feature modules.
