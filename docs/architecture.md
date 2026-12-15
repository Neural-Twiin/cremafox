# Crema Fox (CREMA) — System Architecture & Living Spec

> **Status:** Greenfield — Initial Architecture Blueprint

## 1. System Overview & Goals

```
             ┌──────────── one container / one process ────────────┐
 phone/PC ──▶│ apps/web (static PWA)  ──HTTP JSON──▶  apps/server  │
             │                                        │ routes/     │──▶ DATA_DIR (mounted volume)
             │                                        │ auth/       │     crema.sqlite, backups/
             │                                        │ persistence/│
             │                                        │ cli/ (setup,│
             │                                        │  reset-pw,  │
             │                                        │  version)   │
             │                                        │ (M2) vision/│──▶ optional AI provider (off by default)
             │                 packages/domain ◀──────┘             │
             └──────────────────────────────────────────────────────┘
```

- **`packages/domain`** is pure: types, validation, unit parsing, the suggestion engine and the favourite rules. It does no I/O, uses no clock (time is passed in) and calls no network. Both client and server import it. Its purity is enforced by a lint rule ([Constitution](../.specify/memory/constitution.md) §6).
- **`apps/server`** holds HTTP routes, the household session, the persistence adapter, the operator CLI (`crema setup`, `crema reset-password`, `crema --version`) and, from M2, provider adapters. All writes go through domain commands such as `recordShot`, `rateShot` and `promoteFavourite`.
- **`apps/web`** contains UI only. It renders domain results and holds no business rules beyond what it imports from `packages/domain`.
- **Manual flow without machine integrations:** a shot enters the system through one domain command, `recordShot(personId, bagId, bagVersion, grinderId, {grind, doseG, yieldG, timeS, note})`, filled from a form. A later machine integration becomes another *caller* of the same command (an ingest adapter in `apps/server`). Domain rules, favourites and suggestions stay unchanged. M1 adds no integration code or fields for it.
- **AI boundary (from M2):** a `VisionProvider` interface in `apps/server` turns a photo into a *proposal* of coffee details. The person must confirm a proposal before it becomes data.
  - Photo identification is the **only** v1 feature that depends on a provider. With none configured, the photo option is hidden and manual coffee entry remains. Everything else, including the dial-in loop, works the same either way.
  - No domain decision (the suggestion, the favourite) depends on AI in v1.

### Hosting boundaries

| | Self-host (M1 onward) | Managed (M4, proposed after v1) |
| --- | --- | --- |
| Unit | One household per instance | Many households, tenant-isolated |
| Runtime | One container image + a mounted `DATA_DIR` volume (SQLite now, photos from M2) | Same image; Postgres; object storage for photos |
| Identity | The operator creates one household login with `crema setup`; people pick a profile after sign-in | Individual accounts with email, invites to a household, password reset by email |
| AI | Off by default. From M2: bring your own provider key via env var, or none (photo option hidden) | Included; keys held server-side; usage limits |
| Network | No outbound calls unless AI is configured. No telemetry. | Operator-run; privacy notice and data handling per Quebec Law 25 (to be confirmed by counsel in M4) |
| Code | Same codebase and build. Behaviour differences come from configuration, never a fork. | Same |

## 2. Module & Directory Boundaries

The last column is the point: a topic label gives an agent no reason to open a document, but a named regression does. Write what a naive change to that path breaks, and link the PR or incident once one exists.

| Path / Module | Responsibility | Allowed Dependencies | Read this first, because |
| --- | --- | --- | --- |
| `packages/domain/` | Entities, validation, unit parsing, suggestion engine, favourite rules | ECMAScript built-ins only; no Node or DOM APIs; tests may import `vitest` and `fast-check` | Importing I/O or the clock here makes suggestions non-deterministic and the property tests meaningless; a rule change without updating §3's table silently changes what every person is told. |
| `apps/server/` | HTTP API, household session, persistence, migrations, operator CLI, (M2) provider adapters | `packages/domain`, DB driver, HTTP framework | A route added without the session guard exposes a household's data; skipping the mount check, the pre-upgrade backup or the single migration transaction can leave a half-upgraded DB with no copy to go back to on a self-hosted box. |
| `apps/web/` | PWA UI, i18n, forms | `packages/domain`, UI libraries | A hard-coded string breaks French users; re-implementing a rule here instead of importing it makes the screen disagree with the server. Runtime imports must appear in `dependencies` or the production licence check misses code bundled for browsers. |
| `apps/web/src/i18n/locales/` | English and formal French messages | ICU JSON | Adding a key to one locale fails CI. Reviewers must catch concatenation around translations and require one ICU message with arguments (Constitution §5.1). |
| `tools/checks/` | Locale, manifest and dependency checks | Node, ICU parser, semver, SPDX parser, pnpm | ASCII word boundaries misread accented words. A global exception can let informal French ship. The offline GPL fixture proves the `--prod` check sees forbidden dependencies. Allowing production `link:` would hide them from pnpm's report. |
| `Dockerfile` | Build and package the server and static web bundle | Digest-pinned Node image | A declared or inherited `VOLUME` silently gives unmounted containers anonymous storage that can disappear on removal. The image test checks both. |
| `.github/workflows/` | Run checks on pushes and PRs | SHA-pinned actions | Stopping at the first error hides other seeded failures. Unpinned actions or `pull_request_target` can expose the repository to untrusted code. |
| `tests/container/` | Verify image configuration and runtime | Vitest, Docker CLI | Testing only a local server misses inherited volumes and broken signal handling as PID 1. |
| `e2e/` | Check both locales against the running image | Playwright, axe | The dev server can serve a working page even when the image lacks the compiled JavaScript. |
| `docs/` & `.specify/` | Living specs, ADRs, Constitution | Referenced by all agents | Editing a rule here changes what every later review blocks on. |

## 3. Key Invariants & Contracts

### Field contract

This is the shared contract for M1-03 (domain) and M1-04 (schema). IDs are server-generated ULID strings. Every record has `createdAt`. Shared records also carry `updatedAt` and an integer `version`. Archivable records (Grinder, Coffee, CoffeeBag) carry a nullable `archivedAt`.

| Entity | Owner | Required | Optional (nullable) | Defaults and ranges |
| --- | --- | --- | --- | --- |
| Household | — | `name` (1–60 chars) | — | Created only by `crema setup` |
| Login | household | `username`, `passwordHash` | — | Exactly one per household in M1; argon2id or scrypt hash |
| Person | household | `displayName` (1–40), `language` (`en` \| `fr`), `targetRatio`, `targetTimeMinS`, `targetTimeMaxS` | — | ratio 1:2.0, range 1.0–4.0; time 25–30 s, min 10–60, max min+1 to 90 |
| Grinder | household (shared) | `name`, `stepSize`, `finerIs` (`lower` \| `higher`) | `minSetting`, `maxSetting`, `archivedAt` | `stepSize` > 0 (default 1). `finerIs` has **no default** (setup must ask). Each bound, when set, is ≥ 0. When both are set, min < max. So the allowed grind range is never empty. |
| Coffee | household (shared) | `roaster`, `name` | `origin`, `process`, `roastLevel`, `archivedAt` | — |
| CoffeeBag | household (shared) | `coffeeId` | `roastDate`, `openedDate`, `archivedAt` | `coffeeId` cannot change once the bag has shots (422 `bag_has_shots`) |
| Shot | person, append-only | `personId`, `bagId`, `grinderId`, `grind`, `doseG`, `yieldG`, `timeS` | `note` (≤ 500) | dose 5–30 g; yield 5–120 g; time 5–120 s; grind ≥ 0 and within the grinder's bounds if set. Decimals accept `,` or `.`. |
| Rating | person, through its shot | `shotId` (**unique**, foreign key to Shot), `taste` (−2..+2), `strength` (−1..+1), `overall` (1–5) | — | One per shot. Written together with its suggestion in one transaction (see "Rating and suggestion writes"). |
| Suggestion | person, through its shot | `shotId` (**unique**, foreign key to Shot), `kind` (`adjust` \| `keep`), `reasonKey` | `variable` (`grind` \| `yield`), `from`, `to` | `variable/from/to` are present only when `kind` = `adjust`. Stored as computed; never recomputed after equipment edits. |
| Favourite | person × coffee | `personId`, `coffeeId`, `shotId`, `activeFrom` | `replacedAt` | Only one active per person × coffee. `promoteFavourite(personId, shotId)` checks that `shot.personId` = `personId` and sets `coffeeId` from the shot's bag; callers never pass a coffee (X15). |

### Suggestion engine (draft rule table, finalised with the owner in M1-03)

Rows are checked in order. For each candidate adjustment, the engine computes the new value and clamps it to the field's validation range (and the grinder's bounds for grind). If the clamped value equals the current value, the row is skipped and the next row is tried. The first row that yields a real change, or a `keep`, wins. That guarantees exactly one output and a valid next recipe.

| # | Condition | Output |
| --- | --- | --- |
| 0 | Shot not rated | No suggestion (prompt to rate) |
| E | The shot's equipment is no longer usable as logged: (a) the grinder is archived → `grinder_archived`; (b) the bag or its coffee is archived → `bag_archived`; (c) the grind is outside the grinder's **current** bounds → `grinder_out_of_range`. Checked in that order. | `keep` with that reason ("your grinder/bag changed; check it on your next shot"). No other row is checked. |
| 1 | overall ≥ 4 and taste = 0 | `keep`, and highlight "make this my favourite" |
| 2 | Ratio (yield ÷ dose) outside target ±0.5 | `yield` → dose × target ratio, rounded to 1 g |
| 3 | taste < 0 and time < target min | `grind` one step finer |
| 4 | taste > 0 and time > target max | `grind` one step coarser |
| 5 | taste < 0 | `yield` +2 g |
| 6 | taste > 0 | `yield` −2 g |
| 7 | taste = 0 and strength < 0 | `yield` −2 g |
| 8 | taste = 0 and strength > 0 | `yield` +2 g |
| 9 | Otherwise, or every candidate in rows 2–8 was skipped | `keep`; if skipped because of limits, the reason says "limits reached, check your grinder or dose" |

- Rows are checked in the order 0, E, 1, 2 … 9.
- "Finer" maps to the grinder's `finerIs`. One step uses the grinder's `stepSize`.
- Dose is never adjusted in v1, because changing it alters everything else.
- **Worked example, limits:**
  - Inputs: target ratio 1.0, target time 25–30 s (default), shot of dose 5 g, yield 5 g, time 27 s, taste +1 (bitter), strength 0, overall 2.
  - Row 2: ratio 1.0 is inside 1.0 ± 0.5, so it is skipped. Row 4: 27 s is not above 30 s, so it is skipped. Row 6: 5 − 2 = 3 g clamps to 5 g, which is no change, so it is skipped. Rows 7–8 don't match (taste ≠ 0).
  - Result: row 9, `keep` with the limits reason.
- **Worked example, default target:** the same shot with the default target ratio 2.0 matches row 2 (ratio 1.0 is outside 2.0 ± 0.5). The result is `yield` 5 → 10 g.
- Both examples are unit tests in M1-03.
- The owner reviews this table in M1-03 (Q3).

### Favourite invariant

- A favourite changes only through `promoteFavourite(personId, shotId)`.
- The shot must belong to that person and must be **rated** (any rating); otherwise the result is 422 `shot_not_rated`. Rule 1 only highlights the action; it doesn't gate it.
- Creating a suggestion, recording or rating a shot, or editing a coffee never changes a favourite.
- Promoting sets `replacedAt` on the previous favourite, which stays in history.
- When a person opens a new bag of a coffee they have a favourite for, the first shot form is prefilled from that favourite. The prefill is re-checked against current equipment (see [History and current equipment](#history-and-current-equipment)).

### Shared machine and concurrent edits

- Shots, favourites and person preferences carry a `personId`. Ratings and suggestions are owned through their shot (`shotId`). Every personal query is scoped by the signed-in profile's `personId`, joining through Shot for ratings and suggestions.
- Equipment and coffees are household-scoped.
- Concurrent shots by two people are separate append-only records, so they never conflict.
- A shot form carries the bag `version` it loaded. `recordShot` checks it in the same transaction as the insert. If the bag changed (for example, its coffee was corrected), it returns 409 `stale_version` and records nothing; the form asks to reload. This stops a shot from landing on a coffee the person didn't see.
- Edits to shared records use optimistic concurrency. The client sends the `version` it loaded. The server updates only if that version matches, then increments it. Otherwise it returns 409 `stale_version` and changes nothing.
  - So the first save wins, and the second editor sees a localised "someone else changed this, reload" message (X14). There is no last-write-wins.

### Prefill source

- Next-shot form on a bag: the person's **newest shot on that bag by shot `createdAt`**, with its current suggestion applied if it has one. If that shot is unrated, its recipe is used as is, with a prompt to rate it. Re-rating an older shot doesn't change which shot is newest.
- First shot on a new bag: the person's active favourite for that coffee, if any; otherwise an empty form.
- Either way, the prefill is then re-checked against current equipment (next sections).

### History and current equipment

- Shared equipment can change after shots were logged. For example, person B lowers the grinder's max, or corrects its step size.
- **Rule: history is never rewritten.** Recorded shots, ratings, stored suggestions and favourites keep their original values. Grinder edits are never refused because of them.
- **Prefills are re-checked.** When a form is prefilled (from a stored suggestion on the same bag, or from a favourite on a new bag), each value is validated against the grinder's *current* settings.
  - If grind is out of range, the form opens with grind flagged, showing the original value and the allowed range. The person must pick a valid value to save.
  - If the recipe's grinder is archived, see "Archiving": the grinder field starts empty and grind is cleared, with a hint showing the old value.
  - The favourite itself is not changed. A new favourite only comes from an explicit promotion.
- The engine computes a suggestion against the grinder as it is at rating time. If the edit happened *before* the rating (or before a re-rating), row E returns `keep` / `grinder_out_of_range` and the prefill check flags grind on the next form. If it happened *after*, the stored suggestion is kept as it was and the prefill check flags grind (X16).

### Rating and suggestion writes

- `rateShot` runs in one SQLite write transaction (`BEGIN IMMEDIATE`). It reads the shot, the person's targets, the grinder and the archive state of the bag and coffee. It computes the suggestion and writes the rating and suggestion. Then it commits.
- Re-rating replaces both records inside one transaction.
- If anything fails, neither the rating nor the suggestion changes. M1-07 tests this by injecting a failure between the two writes, for both a first rating and a re-rating.

### Archiving

- Grinder, Coffee and CoffeeBag can be archived (`archivedAt` set) and unarchived.
- Archived records, and bags of an archived coffee, don't appear in pickers for new bags or new shots.
- **A new shot needs an active grinder and an active bag** (of an active coffee). The API rejects others with 422 `archived_equipment`.
- Shots, favourites and history that reference archived records still show them, labelled "archived".
- **Prefill with an archived grinder** (from a favourite or a stored suggestion): the grinder field starts empty, and grind is cleared with the hint `was <value> on <grinder> (archived)`. The person picks an active grinder and enters a grind. Dose and yield are still prefilled. If no active grinder exists, saving is disabled and the form links to "add a grinder" and "unarchive". Grind values from different grinders are not comparable, so nothing is copied across.
- **Same-bag suggestion when the bag is archived:** the bag isn't pickable, so the suggestion is shown in history only. The person unarchives the bag or opens a new bag, which prefills from the favourite.
- A favourite on an archived coffee stays and is used again if the coffee is unarchived.
- **Delete rules (409 `in_use` otherwise, with "archive instead"):**
  - a coffee can be deleted only when no bag references it, archived bags included;
  - a bag or a grinder only when no shot references it.
  - Nothing cascades, so a refused delete leaves every record as it was.

### First run and sign-in

- **Provisioning:** the operator runs `crema setup` in the container, for example `docker compose run --rm crema crema setup`.
  - It asks for the household name, a username and a password (or reads `--password-stdin`).
  - It refuses with a non-zero exit, changing nothing, if `DATA_DIR/crema.sqlite` already exists (X12). It never migrates.
  - Otherwise it creates the schema, the household and the login in `crema.sqlite.tmp`, then renames it to `crema.sqlite`. An interrupted setup leaves no DB, so it can be re-run (a leftover temp file is overwritten).
  - It ends by printing "start (or restart) the server". The docs say to run it before the first server start; a server already running in `setup_required` mode picks up the new DB only after a restart.
- **Before setup:** the server runs without creating any DB file, `/healthz` reports `setup_required`, the web app shows a localised setup instruction screen, and `POST /api/auth/login` returns `not_set_up`.
- **Public routes:** the session guard covers `/api/*`. Within it, only `POST /api/auth/login` is public; logout and everything else need a session. Outside it, `GET /healthz` and the static app shell and assets are public, so the sign-in and setup screens load (X11).
- **After sign-in:** the profile picker. The first visit, with no people yet, goes straight to "add a person". Language and targets can be edited per person.
- **Recovery:** `crema reset-password` (CLI) resets a forgotten login.
- **Trade-off:** a web-based first-run wizard is friendlier, but an instance exposed before setup could be claimed by anyone. A CLI step keeps the operator in control. Revisit in M3 guided onboarding.

### API errors and configuration

The server returns `{error: {code, messageKey, details}}`. It sends keys, and the client translates the message in the person's language. A protected route without a session returns 401, including logout. See [First run and sign-in](#first-run-and-sign-in) for the public routes.

| Environment variable | Contract |
| --- | --- |
| `DATA_DIR` | Required local volume for the database and backups. |
| `PORT` | Optional HTTP listening port, default `3000`. |
| `SESSION_SECRET` | Required server secret for household sessions. Never log it. |
| `CREMA_DEV_ALLOW_UNMOUNTED_DATA` | Development only. See the mount check below. |
| `VISION_PROVIDER` and the provider key | Optional from M2, configured together on the server. Keep the key out of logs and the client. |

### Storage contract

- `DATA_DIR` is required.
- **Storage checks** run first in the server and every CLI command that accesses storage, in this order, and exit non-zero with a localised-key diagnostic on the first failure:
  1. `DATA_DIR` is set.
  2. `DATA_DIR` is a mount point (found in `/proc/self/mountinfo`).
  3. `DATA_DIR` is writable (a probe file is written and deleted).
- The Dockerfile declares **no `VOLUME`**, so an unmounted container can't silently get an anonymous volume. The compose file uses a named volume.
- For local development without a container, `CREMA_DEV_ALLOW_UNMOUNTED_DATA=1` skips check 2. It logs a warning on every start, and the container image never sets it.

### Start-up and commands

| Command | What it does, in order |
| --- | --- |
| Server start | Storage checks. If `crema.sqlite` does not exist: serve in `setup_required` mode and create nothing. Otherwise: refuse if the DB schema is newer than this build, or if the DB has no household ("not created by `crema setup`; move it aside and run setup"); if migrations are pending, write the backup copy, then migrate (see Migrations). Then serve. |
| `crema setup` | Storage checks. Refuse if `crema.sqlite` exists. Otherwise build it in a temp file and rename it into place (see "First run and sign-in"). |
| `crema reset-password` | Storage checks. Refuse if there is no DB, or if its schema version differs from this build ("run the image that matches your data, or start the server once to upgrade first"). Otherwise update the login hash in one transaction. Never migrates. |
| `crema --version` | Prints the app version and the schema version this build expects. Touches nothing. |

- **One server per volume.** The docs (M1-09) say to run a single Crema Fox server per data volume, to stop the running server before starting a new image (`docker compose up -d` with a new tag does this), and to stop it before a restore. M1 does not enforce this; a volume lock is M3 work. As a cheap guard, the migration runner re-reads the schema version inside its write transaction (`BEGIN IMMEDIATE`), so a second process started at the same moment finds nothing pending.
- Network filesystems are not supported for `DATA_DIR` (SQLite's locking is unreliable there); the docs say so.

### Migrations

- **All pending migrations run in one transaction.** SQLite supports transactional schema changes. Either the whole chain commits and the DB is at the new version, or nothing changes. No intermediate schema is ever stored.
  - Migrations may not contain statements that can't run inside a transaction (for example `PRAGMA foreign_keys`, `VACUUM`). Table rebuilds use `PRAGMA defer_foreign_keys` and run `PRAGMA foreign_key_check` before commit.
  - *Check:* a lint/CI check over migration files, plus X13 step A2.
- **Backup copy before migrating.** Before the migration transaction opens (`VACUUM INTO` can't run inside one), the server writes a backup with SQLite `VACUUM INTO` to a temp file, then renames it to `backups/crema-schema<fromVersion>-before-<appVersion>-<UTC timestamp>.sqlite`, and logs the path. If the backup can't be written (for example, disk full), the server exits non-zero without migrating. Backups are never deleted automatically in M1 (pruning is M3).
- **Migration throws:** the transaction rolls back. The server exits non-zero, names the failed migration, says the DB is unchanged and the previous image can keep running, and prints the backup path. **No restore is needed.** A retry is simply a new start with a new backup.
- **Process killed mid-migration:** SQLite discards the uncommitted transaction when the DB is next opened, so the DB stays at the old schema. Either image starts normally afterwards.
- **Older image, newer DB:** an image whose latest migration is older than the DB's schema **always** refuses to start. It reports both schema versions, says to run the newer image or restore a backup by hand, and names `DATA_DIR/backups/` and the restore docs.

### Manual restore

M1-09 documents these steps in English and French and tests them in X13 B5.

1. Stop the server.
2. Pick a backup in `DATA_DIR/backups/`. Its name `crema-schema<N>-before-<version>-<time>` gives the schema it holds, the version that was about to upgrade it and when. Use the **newest** backup whose schema matches the image you will run: it is the copy taken just before the upgrade you are undoing. Restoring discards every change made since that backup.
3. Move the current `crema.sqlite`, and any `crema.sqlite-wal` and `crema.sqlite-shm` files next to it, into a dated folder. Nothing is deleted.
4. Copy the backup to `DATA_DIR/crema.sqlite`.
5. Start an image whose `crema --version` reports that schema (usually the one you ran before the upgrade), and check `/healthz`. Starting a newer image instead simply upgrades the restored copy again, with a fresh backup.

- **Off-box copies.** The backups live on the same volume. The docs tell the operator to copy `DATA_DIR` elsewhere with the server stopped; scheduled or off-box backups are M3.
- **Moved to M3:** a guided `crema restore-backup` command with an automatic pre-restore copy, an upgrade log, a single-instance volume lock and backup pruning. M1's backup naming and refusal message don't depend on them, so M3 can add them without a data migration.

## 4. ADR index

- [ADR-0001 — Platform](adr/0001-platform.md)
- [ADR-0002 — Stack](adr/0002-stack.md)
- [ADR-0003 — Deterministic suggestions](adr/0003-deterministic-suggestions.md)
- [ADR-0004 — Household identity and CLI setup](adr/0004-household-identity-and-cli-setup.md)
