# Crema Fox (CREMA) — Milestone & Gate Roadmap

> **Purpose:** Single source of truth for where the project is at, what milestone gate is active, and what comes next.

## Current Project State (Greenfield Kickoff)

- **Active Milestone:** M1 — Manual dial-in loop
- **Current Gate:** spec signed off and M1 queue READY

## Milestones

### M1 — Manual dial-in loop

All X1–X17 checks must pass. Each named task owns its checks in its PR. M1-10 repeats every check and records the evidence before closing M1. The [PRD](PRD.md) defines the flows and [architecture §3](architecture.md#3-key-invariants--contracts) defines the contracts.

#### X1 — From empty volume to favourite · M1-09 (each UI task adds its own steps first)

Starting from an **empty volume** with no seeded data, an operator follows the documented install. They run `crema setup` (household name, username, password) **before the server has ever started**, then start the server and sign in in the browser, and add two people with different languages and targets. As person A, they add a grinder and a coffee + bag, log a shot, rate it, and see exactly one suggestion. They then log the next shot prefilled with that suggestion, **rate it**, and make it their favourite.

**Verification** — Playwright end-to-end (e2e) golden path, run in CI against the built container image, with a fresh named volume

#### X2 — Both languages · M1-09

X1 passes fully in English **and** in French, with no untranslated string visible.

**Verification** — Same e2e run once per locale, plus the i18n parity check (X6)

#### X3 — One valid suggestion · M1-03

For **every** rated shot, the suggestion engine returns `keep` or exactly one adjustment. If the shot's grinder or bag is archived, or its grind is outside the grinder's current bounds, the result is always `keep` with the matching row-E reason. Otherwise, applying an adjustment gives a recipe that passes validation against the current grinder and differs from the rated shot in exactly one field. The engine never alters a favourite.

**Verification** — Unit tests, one per rule-table row (including row E), plus the two worked examples in architecture §3. Property-based test over random shots, ratings, targets and grinders, including shots outside the grinder's bounds and on archived grinders and bags. Favourite-invariance test.

#### X4 — Profile isolation · M1-04, M1-05, M1-07, M1-08

Person A's ratings, favourites, suggestions and preferences never appear for, or affect, person B. Shared equipment and coffees are visible to both. After switching profiles, each person still has their own language and targets.

**Verification** — API integration tests, added per resource as it ships: people/preferences (M1-04), shots, ratings and suggestions (M1-07), favourites (M1-08). An e2e switches A→B→A and checks UI language and target values (M1-05).

#### X5 — No outbound access · M1-09

Manual coffee entry and the full dial-in loop work with no AI keys and no outbound network access.

**Verification** — CI e2e job runs the container on a network with no egress

#### X6 — Locale parity · M1-02

Every UI string key exists in `en` and `fr`. French strings use the formal "vous" (Q7). No hard-coded user-facing literals in UI code.

**Verification** — CI script compares the locale files and fails on a missing key, or on an informal form in `fr` (`tu`, `toi`, `ton`, `ta`, `tes` as whole words, or `t’`/`t'` elision) not on a reviewed allowlist; a lint rule flags JSX text literals

#### X7 — Durable mounted storage · M1-04

Storage is safe. (a) The server exits non-zero, with a clear message, if `DATA_DIR` is unset, is not a mount point (including a writable directory baked into the image), or is mounted read-only. (b) Data written in one container is read back from a **replacement** container (`docker rm` + new `docker run`) attached to the same volume.

**Verification** — Container tests in CI covering each case in (a) and the replacement in (b), using a person record written through the people API

#### X8 — Decimal input · M1-03, M1-07

French number input is accepted (`18,5`), as is `18.5`. Out-of-range values are rejected with a message in the person's language.

**Verification** — Unit tests on the parser (M1-03) + an e2e step in FR on the shot form (M1-07)

#### X9 — Mobile accessibility · M1-05 … M1-08

No serious or critical accessibility violations on M1 screens; usable at 360 px width.

**Verification** — axe-core checks inside each UI task's e2e, run at a 360×800 viewport

#### X10 — Living docs at exit · M1-10

`docs/PRD.md`, `docs/architecture.md` and `docs/roadmap.md` describe M1 as built. Roadmap shows M1 complete.

**Verification** — Reviewer checks during the M1-10 exit task; `bb factory doctor CREMA` is clean

#### X11 — Session enforcement · M1-04

Every `/api/*` route returns 401 without a session, except exactly `POST /api/auth/login`. `GET /healthz`, the static app shell and its assets are public, so a new visitor can load the sign-in and setup screens.

**Verification** — Test generated from the server's API route table, so API routes added by later tasks are covered automatically; one e2e loads the sign-in screen without a session

#### X12 — Safe first run · M1-04, M1-05

`crema setup` refuses, with a non-zero exit and no change, whenever `DATA_DIR/crema.sqlite` exists, from any image version. Setup builds the new DB in a private temp file and links it into place, so an interrupted setup leaves no `crema.sqlite` and can simply be re-run. Before setup, the server creates no DB file, `/healthz` reports `setup_required`, login returns a `not_set_up` error, and the web app shows a localised "not set up yet, run `crema setup`" screen.

**Verification** — CLI/API tests (M1-04): run setup twice and compare a DB checksum; run setup from a newer migration set against an older configured fixture: checksum unchanged, and the old server still starts; kill setup before the link: no `crema.sqlite`, and a re-run succeeds; start the server on an empty volume: no `crema.sqlite` appears, health and login answer as above; start the server on a `crema.sqlite` with no household: it exits non-zero with the "not created by `crema setup`" message. e2e against an un-set-up instance for the screen (M1-05).

#### X13 — Upgrade and manual recovery · M1-04, M1-09

An upgrade never loses data, and an operator can get back to the pre-upgrade state by hand. Before migrating, the server writes a complete backup copy of the DB to `DATA_DIR/backups/`. All pending migrations run in one transaction, so a failed or interrupted upgrade leaves the DB exactly as it was and the previous image keeps working. No image starts on a DB whose schema is newer than it knows. Following the documented manual restore brings back the pre-upgrade data, and the data it replaces is kept aside.

**Verification** — **Part A — M1-04, in-process**, with test-only migration sets; for A3 the upgrade runs in a child process that the test kills with SIGKILL after the first migration statement:

A1. Old schema: setup, shot S1, rate, promote.

A2. Upgrade with chain A (succeeds) + B (writes, then throws): exits non-zero; schema and data exactly as before (A rolled back too); the message names migration B, says the DB is unchanged and prints the backup path; that backup passes `PRAGMA integrity_check` and contains S1.

A3. Kill the process **inside** the migration transaction; reopen with the old build: schema unchanged, S1 present, `PRAGMA integrity_check` passes.

A4. Normal successful upgrade: new schema, S1 present, and a new backup at the old schema containing S1.

A5. Old build against the upgraded DB: exits non-zero; the message gives both schema versions, says to run the newer image or restore a backup, and names the backups folder; DB checksum unchanged.

**Part B — M1-09, real images**, following the written docs. "Previous image" is built from the PR's merge base; the two "new" images are throwaway CI builds of the PR with one extra test-only migration (failing or passing) chosen by a build argument, never published:

B1. Previous image: setup, S1, rate, promote. Stop.

B2. New image with a failing test migration: exits and prints the backup path; previous image still serves S1; write S2. Stop.

B3. New image, normal successful upgrade: S1 and S2 present; its backup file exists; write S3. Stop.

B4. Previous image: refuses, pointing to the restore docs.

B5. Follow the documented manual restore with the B3 backup, then start the previous image: it serves S1 and S2, S3 is gone as the docs warn, and the set-aside copy still contains S3.

#### X14 — Concurrent edits · M1-04, M1-06

Two editors save the same shared coffee from the same version. The first save succeeds; the second gets 409, the record keeps the first save, and the UI asks the second editor to reload.

**Verification** — Concurrency helper unit test (M1-04); coffee API test + e2e with two browser contexts (M1-06)

#### X15 — Favourite ownership and history · M1-08

Promoting an unrated shot to favourite is rejected (422, localised message), and so is promoting another person's shot. Promoting a rated shot works, whatever the rating. It keeps the old favourite in history and applies to the coffee of the shot's bag: promoting a coffee-A shot leaves coffee B's favourite and history unchanged.

**Verification** — API tests + favourite e2e

#### X16 — Equipment changes · M1-07 (suggestion prefill), M1-08 (favourite prefill)

Shared equipment edits never rewrite history or produce an unsavable form.

(a) Bounds: person A has a favourite at grind 12 and a stored grind suggestion. Person B changes the shared grinder's max to 10. The edit succeeds. A's shots, favourite and stored suggestion are unchanged in the DB. A's next-shot form from the suggestion, and A's new-bag form from the favourite, open with grind flagged as out of range, showing the old value and the allowed range. Saving needs a valid value. If B lowers the max **before** A rates a grind-12 shot, A's rating (and a later re-rating) gives `keep` / `grinder_out_of_range`.

(b) Archive: B archives the grinder used by A's favourite and suggestion. Both prefills open with the grinder empty and grind cleared, with the hint "was 12 on `<grinder>` (archived)". Saving needs an active grinder and a grind. With no active grinder left, saving is disabled and the form links to "add a grinder" and "unarchive".

(c) Archive **before** rating: archiving the grinder (or the bag) of an unrated shot, then rating it, gives `keep` / `grinder_archived` (or `bag_archived`); a re-rating after archive gives the same.

**Verification** — API tests for unchanged history, rate/re-rate after the edit, and rejection of a shot on an archived grinder or bag; e2e for (a) and (b) on both prefill sources, in EN and FR

#### X17 — First-sip speed · M1-07

First-sip rating is fast (R5: under 10 seconds).

**Verification** — (a) Automated, in the e2e for both locales: at 360×800 the rating form fits without scrolling, needs no typing, and completes in at most 4 taps (one per score + submit).

(b) Timed QA check: 5 trials per locale at 360×800 (or on a phone), timed from "rating form visible" to "saved" confirmation. Pass = every trial under 10 s. Times are posted on M1-07 and carried into M1-10. QA is a proxy for a real home barista; the owner may re-run it.

### M2 — Bag photo identification

- With a provider (a stub in CI), a person can take a photo, review a proposal and confirm a coffee in English and French.
- Without a provider, the photo option is absent. The no-egress e2e test still passes for manual entry and the full dial-in loop.
- A test verifies that EXIF metadata, including GPS, is stripped.

### M3 — v1 hardening and release

- Demonstrate an export/import round-trip, guided onboarding and an installable PWA with offline viewing.
- Publish amd64 and arm64 images and user documentation in English and French.
- Test each upgrade feature individually. Guided `crema restore-backup` saves the current DB first. An upgrade log records upgrades. A single-instance volume lock makes a second process exit with "volume in use". Backup pruning manages retained copies.

### M4 — Managed service

The M4 planning task defines its gate.

### Later

Machine and scale integrations and other brew methods remain outside v1.

### Next Steps (Updated by Lead)
- Run `bb factory status CREMA` and `bb factory doctor CREMA` to inspect active workstreams and pending gates.
