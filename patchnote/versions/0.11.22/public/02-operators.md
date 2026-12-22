# Public patch notes — operators (`0.11.22`)

**Audience:** self-hosters, deployers, infra — Docker, env vars, migrations, breaking ops changes.  
**Depth:** concrete steps, new/removed variables, compose profiles, backup/restart expectations.

---

- **Voxel text data upgrades itself.** On first start `voxel-texts.json` is rewritten in a new format and the old file is kept next to it as `voxel-texts.json.v1.bak`. To roll back to an older version, restore that file first.
- **Release client and server together.** The voxel text messages changed.
- Existing texts have no author: only admins and the owner of the room can change them.
