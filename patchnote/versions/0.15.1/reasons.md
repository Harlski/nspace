# Reasons — 0.15.1 (patch-notes version)

**Patch-notes version:** `0.15.1` (frozen via `npm run prepare-merge`).

**Role:** Technical **reasons** attached to **this** patch-notes version — file-level and behavior-level inventory. Public-facing copy at other depths lives only under [public/](public/).

---

## Summary

New Terms and Privacy Policy; every wallet accepts again at its next sign-in.

---

## By area

### Repo / docs

- _(none yet)_

### Client

- **Terms and Privacy Policy rewritten** (`client/src/termsPrivacy/content/`): the texts of May 2026 did not cover purchases, whispers read by staff, session replay, IP checks for mining or the services that receive data. They also claimed encrypted backups and rolling deletion of logs, which do not exist, and still had template text in them. The operator is named as a sole trader with an ABN, Victorian law applies, and a planned move to a company needs 14 days notice. Minimum age 16; refunds in the same amount of NIM. `TERMS_PRIVACY_DOCS_VERSION` changes in client and server. Styles for tables on these pages.

### Server

- _(none in this change set)_

### payment-intent-service

- _(none in this change set)_

### Deploy / ops

- _(none in this change set)_
