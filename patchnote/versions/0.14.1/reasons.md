# Reasons — 0.14.1 (patch-notes version)

**Patch-notes version:** `0.14.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

Players can rate and comment on every sound; the results are on `/admin/sound`.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Feedback on the sounds** (`client/src/sound/feedback*.ts`, `soundModal.ts`): a view in the Sound window to listen to, rate and comment on every track and effect. `SoundEngine.preview` plays one also while its channel is off, and room music waits meanwhile.
- A red dot (avatar, Sound entry, button) leads there until it was opened once in that browser. Not for guests, who cannot send feedback.

### Server

- **Feedback on the sounds** (`server/src/sound/`, `adminSoundPage.ts`): the players should shape the soundscape, not one person's taste. Each answer is tied to the version of the sound it was about, so a remade sound starts afresh. The brief for AI has no names or wallets. Credit is kept, and shown only on `/admin/sound`.

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
