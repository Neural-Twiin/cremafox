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
| `packages/domain/` | Entities, validation, unit parsing, suggestion engine, favourite rules | ECMAScript built-ins only; no Node or DOM APIs; tests may import `vitest` and `fast-check` | Importing I/O or the clock here makes suggestions non-deterministic and the property tests meaningless; floating-point division can misplace the 0.5 ratio boundary. A rule change without updating §3's table silently changes what every person is told. |
| `apps/server/` | HTTP API, household session, persistence, migrations, operator CLI, (M2) provider adapters | `packages/domain`, DB driver, HTTP framework | A route added without the session guard exposes a household's data; skipping the mount check, the pre-upgrade backup or the single migration transaction can leave a half-upgraded DB with no copy to go back to on a self-hosted box. |
| `apps/server/src/favourites/` | Promote a rated shot and present favourites | Domain and persistence | Writing `favourites` anywhere else, or taking the coffee from the request instead of the shot's bag, breaks the favourite invariant (Constitution §5.3). The `crema/favourite-write-path` lint rule fails the PR for the usual forms, and reviewers reject the rest. Dropping the `expectedFavouriteId` check lets a second tab or a late retry replace a favourite nobody saw. |
| `apps/server/src/shots/` | Record shots, rate, read history and build prefills | Domain and persistence repositories | Separate transactions can leave a rating without a suggestion. Computing from client values can use stale equipment or another person’s targets and mislead the next shot. |
| `apps/server/migrations/` | Ordered SQL schema changes | SQLite | SQLite silently ignores `PRAGMA foreign_keys` inside a transaction and `COMMIT` ends the upgrade early. `pnpm migrations:check` rejects both. |
| `apps/server/src/persistence/` | Database lifecycle, repositories, concurrency | Drizzle, better-sqlite3, domain | Opening read-write before inspecting can change a file an older image must leave untouched. Writing before backup loses the recovery point. |
| `apps/web/` | PWA UI, i18n, forms | `packages/domain`, UI libraries | A hard-coded string breaks French users; re-implementing a rule here instead of importing it makes the screen disagree with the server. Runtime imports must appear in `dependencies` or the production licence check misses code bundled for browsers. |
| `apps/web/src/i18n/locales/` | English and formal French messages | ICU JSON | Adding a key to one locale fails CI. Reviewers must catch concatenation around translations and require one ICU message with arguments (Constitution §5.1). |
| `tools/checks/` | Locale, manifest and dependency checks | Node, ICU parser, semver, SPDX parser, pnpm | ASCII word boundaries misread accented words. A global exception can let informal French ship. The offline GPL fixture proves the `--prod` check sees forbidden dependencies. Allowing production `link:` would hide them from pnpm's report. |
| `Dockerfile` | Build and package the server and static web bundle | Digest-pinned Node image | A declared or inherited `VOLUME` silently gives unmounted containers anonymous storage that can disappear on removal. The image test checks both. |
| `compose.yaml` | Run one household | Docker Compose | Removing the top-level `name` strands data in the old volume after a directory rename. A second checkout on the same Docker host shares the pinned name, opens the first household’s volume and replaces its container (CREMA-21). Give each extra household its own `COMPOSE_PROJECT_NAME`. The restart policy can repeat failed upgrades and fill the disk with backups. |
| `docs/self-hosting*.md` | Installation and recovery in English and French | Compose, Git, OpenSSL, tar | A stale restore command in either language could leave a journal beside the restored database. Compare both guides with X13 B5. |
| `tests/selfhost/` | Exercise upgrades and isolate browser tests | Docker Compose, Node, Vitest | A test migration in the production image would change real databases. Only the derived test images add SQL. The gateway provides the positive control for the no-egress check. The households test verifies each random project with `docker compose config` before any mutating command and tears down only with `-p <verified name>`. Cleanup under `crema-fox` could delete a developer’s real household. |
| `.github/workflows/` | Run checks on pushes and PRs | SHA-pinned actions | Stopping at the first error hides other seeded failures. Unpinned actions or `pull_request_target` can expose the repository to untrusted code. |
| `tests/container/` | Verify image configuration and runtime | Vitest, Docker CLI | Testing only a local server misses inherited volumes and broken signal handling as PID 1. |
| `e2e/` | Check both locales against the running image | Playwright, axe | The dev server can serve a working page even when the image lacks the compiled JavaScript. Removing the link-local wait in `e2e/support/instance.ts` brings back `net::ERR_NETWORK_CHANGED` on CSS requests (CREMA-7/10/11; cause in CREMA-20). |
| `docs/` & `.specify/` | Living specs, ADRs, Constitution | Referenced by all agents | Editing a rule here changes what every later review blocks on. |

## 3. Key Invariants & Contracts

### Field contract

This is the shared contract for M1-03 (domain) and M1-04 (schema). IDs are server-generated ULID strings. Every record has `createdAt`. Shared records also carry `updatedAt` and an integer `version`. Archivable records (Grinder, Coffee, CoffeeBag) carry a nullable `archivedAt`.

Trim text before counting Unicode code points. Blank optional fields become `null`. Ranges include both endpoints unless marked otherwise. The decimals column gives the maximum fractional digits. Accept a decimal comma or point and reject excess digits without rounding. The owner approved these ranges and precision in CREMA-5 Q1 (`01M9VN4BQGSSC5BR9CYPKEZ40F`). Q2 (`01M9VNEXEBNJ51JS3DC6ANG8EA`) separately sets the 1000 ceiling on grind, step size and both bounds.

| Entity | Owner | Required | Optional (nullable) | Defaults and ranges | Decimals |
| --- | --- | --- | --- | --- | --- |
| Household | — | `name` (1–60) | — | Created only by `crema setup` | — |
| Login | household | `username`, `passwordHash` | — | One per household in M1, argon2id or scrypt hash | — |
| Person | household | `displayName` (1–40), `language` (`en` \| `fr`), `targetRatio`, `targetTimeMinS`, `targetTimeMaxS` | — | Ratio 1.0–4.0 (default 2.0). Time 25–30 s by default, min 10–60, max min+1 to 90 | Ratio 1, times 0 |
| Grinder | household (shared) | `name` (1–60), `stepSize`, `finerIs` (`lower` \| `higher`) | `minSetting`, `maxSetting`, `archivedAt` | 0 < step ≤ 1000 (default 1). Direction has **no default**. Each bound 0–1000, min < max when both set | Step and bounds 2 |
| Coffee | household (shared) | `roaster`, `name` (each 1–60) | `origin`, `process`, `roastLevel` (each ≤ 60), `archivedAt` | — | — |
| CoffeeBag | household (shared) | `coffeeId` | `roastDate`, `openedDate`, `archivedAt` | Real calendar dates `YYYY-MM-DD`, future dates allowed. `coffeeId` cannot change once the bag has shots (422 `bag_has_shots`) | — |
| Shot | person, append-only | `personId`, `bagId`, `grinderId`, `grind`, `doseG`, `yieldG`, `timeS` | `note` (≤ 500) | Dose 5–30 g, yield 5–120 g, time 5–120 s, grind 0–1000. Validate current bounds on recording and flag violations on prefill. For history use row E | Grind 2, dose/yield/time 1 |
| Rating | person, through its shot | `shotId` (unique, foreign key to Shot), `taste` (−2..+2), `strength` (−1..+1), `overall` (1–5) | — | One per shot. Written with its suggestion in one transaction | 0 |
| Suggestion | person, through its shot | `shotId` (unique, foreign key to Shot), `kind` (`adjust` \| `keep`), `reasonKey` | `variable` (`grind` \| `yield`), `from`, `to` | Only adjustments have `variable/from/to`. The server adds `shotId` and `createdAt` to the decision. Equipment edits never recompute it | As for Shot |
| Favourite | person × coffee | `personId`, `coffeeId`, `shotId`, `activeFrom` | `replacedAt` | One active per person × coffee. `promoteFavourite(personId, shotId)` derives the coffee from that person's rated shot via its bag (X15) | — |

Server-only storage (not domain entities) includes the following.

- `shots.creation_key` is unique per person. `shots.seq` is a unique insertion sequence assigned as the largest sequence plus one under the write lock. Neither field appears on the wire.
- `ratings.op_id` identifies the current rating write and is returned as `rating.opId`.
- `people.creation_key` uniquely identifies a create request within a household. It never appears in API responses.
- `sessions` holds the token hash, login, nullable active person, selection revision, creation time, last use and expiry.
- `schema_migrations(version, name, applied_at, app_version)` records each applied SQL file. The highest version is the schema version.

The bag mapper gets `householdId` from its coffee. Ratings and suggestions each have a unique shot reference. Only the SQL rows carry a separate ID for these two entities. The partial unique index on favourites permits one active row per person and coffee.

`checkRecipeCore` checks grind, dose and yield. A prefill carries only these values and the grinder ID. `checkStoredShot` also requires extraction time. `validateShotRecipe` checks a new shot against the current grinder and validates its optional note. Invalid stored values raise `DomainInvariantError` in the engine and prefill check. An equipment edit can trigger row E or a prefill warning without invalidating a stored shot.

### Suggestion engine

The owner approved the table with the yield cap in CREMA-5 Q1 (option b). Read from top to bottom. The first keep or real adjustment wins. Clamp grind to the current bounds (default 0–1000) and yield to 5–120 g. A partial change counts. Skip any candidate that clamps back to its starting value and try the next matching row.

| # | Condition | Output | `reasonKey` |
| --- | --- | --- | --- |
| 0 | Unrated | No suggestion (`null`), prompt to rate | — |
| E(a) | Grinder archived | `keep` | `grinder_archived` |
| E(b) | Bag or its coffee archived | `keep` | `bag_archived` |
| E(c) | Grind outside current bounds | `keep` | `grinder_out_of_range` |
| 1 | overall ≥ 4 and taste = 0 | `keep`, highlight the favourite action | `dialled_in` |
| 2 | Yield ÷ dose differs from target by **more than** 0.5 | `yield` → dose × target ratio, nearest gram, half up | `ratio_off` |
| 3 | taste < 0 and time < target min | `grind` one step finer | `sour_fast` |
| 4 | taste > 0 and time > target max | `grind` one step coarser | `bitter_slow` |
| 5 | taste < 0 | `yield` +2 g, capped at target ratio ± 0.5 | `sour` |
| 6 | taste > 0 | `yield` −2 g, capped at target ratio ± 0.5 | `bitter` |
| 7 | taste = 0 and strength < 0 | `yield` −2 g, capped at target ratio ± 0.5 | `weak` |
| 8 | taste = 0 and strength > 0 | `yield` +2 g, capped at target ratio ± 0.5 | `strong` |
| 9 | Every matching candidate was skipped | `keep`, check grinder or dose | `limits_reached` |
| 9 | No candidate matched | `keep` | `balanced` |

- Compare scaled integers before rounding. Exactly 0.5 from target is inside the band. Times equal to either target endpoint are in range.
- For rows 5–8, multiply dose by each ratio edge and round inward to 0.1 g (lower up, upper down). Intersect with 5–120 g. At 18.5 g and target 2.0, the upper edge is 46.25 g, so a sour shot at 45 g can rise to 46.2 g.
- "Finer" maps to the grinder's `finerIs`. One step uses the grinder's `stepSize`.
- Dose is never adjusted in v1, because changing it alters everything else.
- **Worked example, limits:**
  - Inputs: target ratio 1.0, target time 25–30 s (default), shot of dose 5 g, yield 5 g, time 27 s, taste +1 (bitter), strength 0, overall 2.
  - Row 2: ratio 1.0 is inside 1.0 ± 0.5, so it is skipped. Row 4: 27 s is not above 30 s, so it is skipped. Row 6: 5 − 2 = 3 g clamps to 5 g, which is no change, so it is skipped. Rows 7–8 don't match (taste ≠ 0).
  - Result: row 9, `keep` with the limits reason.
- **Worked example, default target:** the same shot with the default target ratio 2.0 matches row 2 (ratio 1.0 is outside 2.0 ± 0.5). The result is `yield` 5 → 10 g.
- Both examples are unit tests in M1-03.

### Favourite invariant

- Only `promoteFavourite` changes a favourite. The server takes the active person from the session and derives the coffee from the shot's bag. Another person's shot returns 404.
- `planPromotion` checks ownership, rating, bag and the active favourite's person and coffee before comparing the target and checking `expectedFavouriteId`. The writer closes exactly one active row on replacement and inserts the new one in one immediate transaction at the same timestamp. A failed insert rolls back the close. History shows the active row first, then earlier rows by `replaced_at DESC, active_from DESC, id DESC`.
- `crema/favourite-write-path` checks Drizzle insert, update and delete calls (including namespace members, imported aliases and const aliases), literal SQL and SQL templates with table interpolation outside the writer. Runtime table names, concatenated SQL, helper functions and indirect table references can escape the rule. Reviewers reject all other write paths.
- The shot must belong to that person (`shot_not_owned`) and must be **rated** (any rating, otherwise 422 `shot_not_rated`). Rule 1 only highlights the action; it doesn't gate it.
- Creating a suggestion, recording or rating a shot, or editing a coffee never changes a favourite.
- The pure `planPromotion` rejects a mismatched bag and throws if the active favourite belongs to another person or coffee. Promoting the active shot again changes nothing. Otherwise promotion sets `replacedAt` on the previous favourite, which stays in history.
- When a person opens a new bag of a coffee they have a favourite for, the first shot form is prefilled from that favourite. The prefill is re-checked against current equipment (see [History and current equipment](#history-and-current-equipment)).

### Shared machine and concurrent edits

- Shots, favourites and person preferences carry a `personId`. Ratings and suggestions are owned through their shot (`shotId`). Every personal query is scoped by the signed-in profile's `personId`, joining through Shot for ratings and suggestions.
- Equipment and coffees are household-scoped.
- Concurrent shots by two people are separate append-only records, so they never conflict.
- A shot form carries the bag `version` it loaded. `recordShot` checks it in the same transaction as the insert. If the bag changed (for example, its coffee was corrected), it returns 409 `stale_version` and records nothing; the form asks to reload. This stops a shot from landing on a coffee the person didn't see.
- Edits to shared records use optimistic concurrency. The client sends the `version` it loaded. The server updates only if that version matches, then increments it. Otherwise it returns 409 `stale_version` and changes nothing.
  - So the first save wins, and the second editor sees a localised "someone else changed this, reload" message (X14). There is no last-write-wins.

Call `updateVersioned(tx, entity, {id, householdId, expectedVersion, changes, now})` inside the caller’s `BEGIN IMMEDIATE` transaction. The caller validates the merged record and enforces rules such as `bag_has_shots` in that transaction. The helper requires a positive integer version and at least one editable field. Calling it outside a transaction throws `NotInTransactionError`.

| Entity | Editable fields |
| --- | --- |
| grinder | `name, stepSize, finerIs, minSetting, maxSetting, archivedAt` |
| coffee | `roaster, name, origin, process, roastLevel, archivedAt` |
| bag | `coffeeId, roastDate, openedDate, archivedAt` |

The update matches ID, household and version together. Both current and destination coffees must belong to the household for a bag change. Missing or out-of-scope records raise `NotFoundError` (404). A version conflict raises `StaleVersionError` (409 with `currentVersion`). Success returns the mapped record with the next version and `updatedAt` set to `now`.

### Prefill source

- Next-shot form on a bag: the person's **newest shot on that bag by shot `createdAt`**, with its current suggestion applied if it has one. If that shot is unrated, its recipe is used as is, with a prompt to rate it. Re-rating an older shot doesn't change which shot is newest.
- If this person has no shot on the bag, use their active favourite for its coffee. Copy the recorded grinder, grind, dose and yield without applying the favourite's suggestion or setting a grind direction basis. With neither source, use an empty form.
- Either way, the prefill is then re-checked against current equipment (next sections).

- Order by shot `created_at DESC, seq DESC` for history, the newest marker, home cards and prefill. Time and note always start empty. An empty recipe selects the only active grinder, otherwise the person's most recently used grinder across bags if still active.
- Read the active grinders and prefill together. On the same bag, apply the stored change to its own shot. If a grind adjustment now points the opposite way under `finerIs`, use the shot's original grind and show `grind_direction_changed` with the stored from and to. Recheck that effective value against current limits. An archived grinder shows only the archive hint and clears the grind. A yield adjustment still applies.

### History and current equipment

- Shared equipment can change after shots were logged. For example, person B lowers the grinder's max, or corrects its step size.
- **Rule: history is never rewritten.** Recorded shots, ratings, stored suggestions and favourites keep their original values. Grinder edits are never refused because of them.
- **Prefills are re-checked.** When a form is prefilled (from a stored suggestion on the same bag, or from a favourite on a new bag), each value is validated against the grinder's *current* settings.
  - If grind is out of range, the form opens with grind flagged, showing the original value and the allowed range. The person must pick a valid value to save.
  - If the recipe's grinder is archived, see "Archiving": the grinder field starts empty and grind is cleared, with a hint showing the old value.
  - The favourite itself is not changed. A new favourite only comes from an explicit promotion.
- The engine computes a suggestion against the grinder as it is at rating time. If the edit happened *before* the rating (or before a re-rating), row E returns `keep` / `grinder_out_of_range` and the prefill check flags grind on the next form. If it happened *after*, the stored suggestion is kept as it was and the prefill check flags grind (X16).

- Draft grind settings stay with their grinder. Switching grinders clears the setting or restores that grinder's draft. Other fields survive a change of grinder.

### Rating and suggestion writes

- `rateShot` runs in one SQLite write transaction (`BEGIN IMMEDIATE`). It reads the shot, the person's targets, the grinder and the archive state of the bag and coffee. It computes the suggestion and writes the rating and suggestion. Then it commits.
- Upsert the rating first, then the suggestion, both keyed by shot ID and stamped with the same time. Re-rating replaces both, even with unchanged answers. Return the resulting ShotDetail. A read that finds only one record fails with 500.
- If anything fails, neither the rating nor the suggestion changes. M1-07 tests this by injecting a failure between the two writes, for both a first rating and a re-rating.

### Archiving

- A bag is available only when both it and its coffee are active. Archiving or unarchiving one never writes the other. If both are archived, restore them in either order. Restoring the bag first leaves it hidden, and the toast explains why. S12 in M1-07 shows the coffee variant (`reason.coffee_archived`, **Unarchive this coffee**) first in this case.
- Before deletion the server checks for any matching `shots.grinder_id`, `shots.bag_id` or `coffee_bags.coffee_id` under the same write lock, including archived references.
- Creating or renaming a coffee cannot duplicate a household coffee, including an archived one. `coffeeIdentityKey` normalizes roaster and name separately with NFD, removes combining marks, lowercases, trims and collapses whitespace, then JSON-encodes the pair. The picker uses the same rule.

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

- Shot creation checks archive state before bag version. An archived coffee makes every bag of that coffee unavailable.
- S12 and S13 use the current bag and coffee state for actions. An unavailable bag offers **Open a new bag** and unarchive, coffee first if both are archived. Older suggestions keep **Back** as their primary action. Row E(b) names the coffee while it is archived, otherwise the bag. Once the condition has cleared the explanation uses the past tense. Re-read on entry and after unarchiving.

### First run and sign-in

- **Provisioning:** the operator runs `crema setup` in the container, for example `docker compose run --rm crema crema setup`.
  - It asks for the household name, a username and a password (or reads `--password-stdin`).
  - It refuses with a non-zero exit, changing nothing, if `DATA_DIR/crema.sqlite` already exists (X12). It never migrates.
  - Setup also refuses orphaned `crema.sqlite-wal`, `-shm` or `-journal` files. Move them aside with their database.
  - Setup creates a private `crema.sqlite.setup-<16 hex>.tmp` in DELETE journal mode. Schema, household and login commit together. It closes and syncs the file, links it to `crema.sqlite` without replacing any existing file, syncs the directory, removes its own temporary name and syncs the directory again.
  - An interruption before the link allows a retry. Leftover files are listed and never deleted automatically. Remove them only when no setup is running. A failed unlink gives a warning. If a directory sync fails after publication, `setup.durability_uncertain` means the household was installed. Start the server and sign in to check it. Repeat setup only if the file is gone after restart.
  - It ends by printing "start (or restart) the server". The docs say to run it before the first server start; a server already running in `setup_required` mode picks up the new DB only after a restart.
- **Before setup:** the server runs without creating any DB file, `/healthz` reports `setup_required`, the web app shows a localised setup instruction screen, and `POST /api/auth/login` returns `not_set_up`.
- **Public routes:** the session guard covers `/api/*`. Within it, only `POST /api/auth/login` is public; logout and everything else need a session. Outside it, `GET /healthz` and the static app shell and assets are public, so the sign-in and setup screens load (X11).
- **After sign-in**, the session’s active profile takes precedence. Otherwise the app selects the last profile used on this device (`crema.lastPersonId`), even after sign-out. Without a matching profile it shows the picker, or Add a person for an empty household.
  - Before a choice, including Switch person, the device language applies. Use `crema.deviceLanguage` if set, otherwise the first English or French browser language, then English. The active profile’s language applies immediately on selection or save.
  - Creating and activating a profile are separate requests. If the reply is lost, an unconfirmed create is resolved by checking the server's people list; nothing is stored on the device. An unchanged retry uses the same in-memory creation key. Editing the payload or reloading starts a new attempt and can create a second profile. A failed activation retries selection alone.
  - If that list cannot load, the form keeps the unconfirmed warning and shows `person.listUnavailable`. The `person.reloadList` button only reads the list again. A 401 opens the sign-in dialog with the draft and creation key intact.
  - Selection uses the latest session revision. After a conflict or unclear result, read the session before offering another selection. Back from Switch person verifies the previous selection with a read.
  - If a session expires, a sign-in dialog covers the mounted screen and keeps its draft. Sign-in reselects the bound profile on the shell or My settings, or the newly created ID during activation. The picker and unsaved Add forms have no binding. Saving again always takes an explicit action.
  - Personal requests send the ID shown in this tab in `X-Crema-Person`. A mismatch after another tab switches profiles requires a reload. Neither profile is updated.
- **Recovery:** `crema reset-password` (CLI) resets a forgotten login.
- **Trade-off:** a web-based first-run wizard is friendlier, but an instance exposed before setup could be claimed by anyone. A CLI step keeps the operator in control. Revisit in M3 guided onboarding.

### Sessions

The server signs the `crema_session` cookie with HMAC-SHA256 and stores only the SHA-256 hash of the random 32-byte token. The cookie has `HttpOnly`, `Path=/`, `SameSite=Lax`, a 30-day maximum age and `Secure` on HTTPS or with `X-Forwarded-Proto: https`. Requests more than 24 hours after the last renewal extend both the stored expiry and the cookie by 30 days from that request. A request after expiry deletes the row and gets 401. Logout revokes the session and clears the cookie.

Login verifications run one at a time, with up to 20 waiting. A failure holds the queue for one second. `shortcut: a global queue can delay a household sign-in during a flood, revisit per-client limits for M4`.

Only `GET /api/session` uses the header-free `sessionSummary` reader. Personal routes including M1-07 and M1-08 must obtain the active ID through `requireActivePerson(c)`. Send `X-Crema-Person` with the ULID shown in the tab. The helper compares it to the current session selection before reading preferences and inside the transaction for writes. An outdated tab gets 409 without changing either profile.

| Route | Contract |
| --- | --- |
| `POST /api/auth/login` | Send `{username, password}`. Returns `{household: {name}, activePersonId: null, selectionRevision: 0}` and the cookie. |
| `POST /api/auth/logout` | Send `{}`. Returns 204. |
| `GET /api/session` | Returns `{household: {name}, activePersonId, selectionRevision}`. |
| `POST /api/session/person` | Send `{personId, expectedRevision}`. Under the write lock, check the revision before looking up the person. Return `{activePersonId, selectionRevision}`. Even picking the same person increments the revision. |
| `GET /api/people` | Returns a list in creation order. Each item contains only `{id, displayName, language}`. |
| `POST /api/people` | Send `Idempotency-Key`, display name, language and optional targets. Defaults come from the domain. Returns a list item with 201 or the existing item with 200 on replay, even if the draft changed. Selection stays unchanged. |
| `GET /api/me` | Returns the full active person. |
| `PATCH /api/me` | Returns the updated active person. Only `displayName`, `language`, `targetRatio`, `targetTimeMinS` and `targetTimeMaxS` are editable. The domain validates the merged record. |

### Equipment and coffee API (M1-06)

These shared routes use the session household without a person header. Responses omit the household ID and creation key. All three records include `id, createdAt, updatedAt, version, archivedAt`. Timestamps come from the server clock.

| Record | Additional response fields |
| --- | --- |
| Grinder | `name, stepSize, finerIs, minSetting, maxSetting, hasShots` |
| Coffee | `roaster, name, origin, process, roastLevel`. List items add `openBagCount` (unarchived bags). Detail adds `bags`, active first, then newest opening date (null last), then newest creation time. |
| Bag | `coffeeId, roastDate, openedDate, hasShots` and `coffee: {id, roaster, name, archivedAt, version}` |

Use `/api` as the prefix. In shared routes, `:type` stands for `grinders`, `coffees` or `bags`. A successful read or update returns 200.

| Method and route | Request and response |
| --- | --- |
| `GET /:type` | All records. Add `?active=1` for available records only. |
| `GET /:type/:id` | One record, even if archived. |
| `POST /grinders` | `{name, finerIs, stepSize?, minSetting?, maxSetting?}` → 201 Grinder. |
| `POST /bags` | Optional `roastDate, openedDate` plus either `coffeeId, expectedCoffee` or `newCoffee: {roaster, name, origin?, process?, roastLevel?}` → 201 Bag. A new coffee and its first bag commit together. |
| `PATCH /grinders/:id` | `expectedVersion` and one or more grinder creation fields → Grinder. |
| `PATCH /coffees/:id` | `expectedVersion` and one or more fields from `newCoffee` → Coffee. |
| `PATCH /bags/:id` | `expectedVersion` and at least one of `coffeeId, roastDate, openedDate` → Bag. |
| `POST /:type/:id/archive`, `POST /:type/:id/unarchive` | `{expectedVersion}` → record. Repeating the current state at the current version leaves the version unchanged. |
| `DELETE /:type/:id` | `{expectedVersion}` → 204. |

Send `expectedCoffee: {roaster, name}` exactly when sending `coffeeId`, using the names seen when choosing the coffee. Send JSON numbers and calendar dates (`YYYY-MM-DD`). Omitted optional fields start as null except for step size, which defaults to 1 and rejects null. On edit, omission preserves the field and null clears an optional field. Validators trim text and convert blank optional text to null.

| Order | First applicable check |
| --- | --- |
| 1 | Session, content type, payload size and JSON object. |
| 2 | Creates require `Idempotency-Key` matching `[A-Za-z0-9_-]{8,64}`. |
| 3 | Creates take `BEGIN IMMEDIATE`, recheck the session and look up the key by household and scope. Resolve replays before validating the draft. |
| 4 | Check allowed keys, types, positive safe integer version, nonempty edit, coffee selection shape and list filter. Invalid shapes return 422 with field issues. Other mutations now take the write lock and recheck the session. |
| 5 | Read the URL record by household and ULID or return 404. |
| 6 | Check version or return 409 with `currentVersion`. |
| 7 | Validate merged fields in the domain. |
| 8 | For an existing-coffee create or a move only, check target existence in the household, matching identity, then active state. Check the shot lock on a move, duplicate identity on coffee writes and references on delete. |
| 9 | Insert, call `updateVersioned`, or delete by ID and version under the same lock. |

A successful create records `created` and its record ID atomically. A refusal in steps 4–8 commits only a `refused` key with a null ID, preventing a delayed request from succeeding. M1 retains both outcomes indefinitely, even after deletion. A replay returns the current record (200), 410 if deleted or 409 if refused. After an uncertain response the form freezes and retries the identical snapshot and key, including across reauthentication. Leaving or reloading the form discards that in-memory key. A definitive refusal starts a new attempt.

### Shots, ratings and suggestions API (M1-07)

All six routes require a session and `X-Crema-Person`. The active profile owns every shot query. Another person's shot ID and an invalid shot ID both return 404. Reads check the profile in the same SQLite snapshot as the data. Writes check it under the write lock. Both writes require an `Idempotency-Key` matching `[A-Za-z0-9_-]{8,64}`. Clients generate 32 hex characters with `crypto.getRandomValues`.

| Route | Request | Success |
| --- | --- | --- |
| `POST /api/shots` | `{bagId, bagVersion, grinderId, grind, doseG, yieldG, timeS, note?, appliedFinerIs?}` | 201 Shot, 200 on replay |
| `GET /api/shots/:id` | — | 200 ShotDetail |
| `GET /api/shots?bagId=` | One bag ULID | 200 ShotDetail[] newest first, omitting `coffeeFavourite` |
| `PUT /api/shots/:id/rating` | `{taste, strength, overall, expectedOpId}` | 200 ShotDetail, including on replay |
| `GET /api/next-shot?bagId=` | One bag ULID | 200 NextShot, even for an unavailable bag |
| `GET /api/open-bags` | — | 200 OpenBag[] for available bags only |

A missing or malformed bag query returns 422. All numeric inputs are JSON numbers. The browser parses decimal commas or points before sending them.

- **Shot** contains `id, bagId, grinderId, grind, doseG, yieldG, timeS, note, createdAt`. An omitted note becomes null.
- **ShotDetail** adds `rating, suggestion, isNewestOnBag, bag, grinder`. Rating contains `taste, strength, overall, opId, createdAt`. Suggestion contains `kind, reasonKey, variable, from, to, createdAt`. For `keep`, variable and both values are null. An unrated shot has null rating and suggestion. The grinder contains `id, name, stepSize, finerIs, minSetting, maxSetting, archivedAt, version`. The bag contains `id, version, archivedAt, roastDate, openedDate, available, coffee`. Its coffee contains `id, roaster, name, archivedAt, version`.
- **NextShot** contains the same bag, `source` (suggestion, unrated, favourite or empty), `fromShot` (id and createdAt, or null), suggestion or null, `recipe` (nullable grinderId, grind, doseG and yieldG), `changed` (variable and from, or null), `flags` and `activeGrinders` (M1-06 grinder records). An unavailable bag opens its history instead of a new form.
- **OpenBag** contains the M1-06 bag and `lastShot` (id, doseG, yieldG, timeS, createdAt and rated, or null). Sort by the person's latest shot time, then bag opening date, then bag creation time, descending with nulls last.

The first failing check wins. For both writes the server checks the session and request format, then the person header format and key format, before any body validation.

| Step | Record shot | Rate or re-rate |
| --- | --- | --- |
| 1 | Reject extra keys, missing required fields, incorrect types, non-ULID IDs, non-positive or unsafe integer versions and any present direction other than higher or lower (422) | Require exactly three integer scores and a null or valid key as expectedOpId. Validate score ranges (422) |
| 2 | Begin immediate and check active person (409) | Begin immediate and check active person (409) |
| 3 | Replay known person and key (200), regardless of later edits or different well-formed values | Require ownership (404) |
| 4 | Require bag and grinder in the household (404) | Replay the current opId (200) without recomputing |
| 5 | Reject archived equipment (422) | Compare expectedOpId with current opId, null before first rating (409 on mismatch) |
| 6 | Check bag version (409) | Compute and store the pair as described above |
| 7 | If supplied, compare appliedFinerIs with the current direction (409) | Commit and return the detail |
| 8 | Validate the recipe against current bounds and field rules (422), insert, commit and return the shot | — |

A suggested grind or a step button sets the draft's direction basis. Typing clears it. A direction conflict refreshes the grinder, keeps the value for explicit review and requires another save. A bounds error also refreshes the grinder before displaying the new range. A stale bag requires loading the latest bag and saving again.

On an uncertain save the form freezes the request and key. Only an explicit retry resends them. A rating conflict reloads the current answers and opId for review. A shot key lives only in that form instance. Reloading after a lost reply can therefore duplicate a shot.

### Favourites API (M1-08)

All three routes require a live session and `X-Crema-Person`. Reads use one snapshot per request and include archived equipment and coffees. Any rating qualifies, even on an archived bag.

**FavouriteDetail** contains `id, coffeeId, shotId, activeFrom, replacedAt` and three objects. The shot contains `id, bagId, grinderId, grind, doseG, yieldG, timeS, createdAt`. The grinder contains `id, name, stepSize, archivedAt`. The coffee contains `id, roaster, name, archivedAt`.

| Route | Contract |
| --- | --- |
| `PUT /api/shots/:id/favourite` | Send only `{expectedFavouriteId}`, the displayed active favourite row ULID or null. Returns 200 `{changed, favourite, replaced}` with the active FavouriteDetail and the closed detail or null. |
| `GET /api/favourites[?coffeeId=]` | Active FavouriteDetail array, newest activeFrom first. An unknown coffee returns an empty array. A malformed filter returns 422. |
| `GET /api/favourites/history?coffeeId=` | Returns `{active, earlier}` with a nullable active detail and all earlier details in history order. Missing or malformed ID returns 422, unknown coffee returns 404. |

Single ShotDetail reads and rating responses, including replays, include `coffeeFavourite`, the active FavouriteDetail for that coffee or null. NextShot adds `favourite`, null except for the favourite source. For that source it contains `id, shotId, activeFrom`, `fromShot` identifies the recorded shot, and both `suggestion` and `changed` are null.

**Promotion precedence** follows this order. Any refusal under the lock rolls back.

| Step | Check | Failure or early return |
| --- | --- | --- |
| 1 | Session, media type, size, JSON object, person header syntax, shot ULID | 401, 415, 413, 400, 400, 404 respectively |
| 2 | Require exactly the expected ID field, null or a ULID | 422 validation_failed for unknown, missing or invalid fields |
| 3 | Begin immediate transaction | |
| 4 | Recheck live session and active person under the lock | 401 unauthenticated, 409 no_active_person or person_mismatch |
| 5 | Find the person's own shot | 404 not_found |
| 6 | Require its rating | 422 shot_not_rated |
| 7 | Read the bag, coffee and person's active favourite | |
| 8 | Already active, then compare expected row ID | 200 changed=false or 409 favourite_changed |
| 9 | Close the old row if present, insert the new row and commit | 200 changed=true. Unexpected errors return 500. |

No idempotency key is required. A retry of a committed promotion is a no-op while that shot remains active. Re-promoting a previous shot produces a fresh favourite ID, so a stale replacement still fails. A conflict updates the displayed favourite and requires confirmation again. An uncertain response allows an explicit retry of the same body.

After an interrupted promotion returns 401, sign-in opens the profile picker. Selecting the original person reloads the screen and reopens a pending comparison only if the same favourite row is still active. Selecting another person discards the request and opens that person's bag history. Neither path submits automatically.

### API errors and configuration

After checking the session, unsafe methods require an `application/json` object up to 16 KiB. This content type requirement, the same-site cookie and the absence of CORS permissions guard against cross-site requests. Unknown API paths with a session return JSON 404. The error shape is `{error: {code, messageKey, details}}`. The client translates `error.<code>` in the person’s language. Empty details are `{}`.

| Code | HTTP | Meaning |
| --- | --- | --- |
| `unauthenticated` | 401 | Missing, invalid, revoked or expired session |
| `invalid_credentials` | 401 | Unknown user or incorrect password |
| `not_set_up` | 503 | Login before setup |
| `too_many_attempts` | 429 | Login queue full |
| `invalid_json` | 400 | Malformed JSON or a non-object body |
| `unsupported_media_type` | 415 | Missing or incorrect content type |
| `payload_too_large` | 413 | More than 16 KiB |
| `validation_failed` | 422 | See `details.issues` for field errors |
| `idempotency_key_required` | 400 | Missing key or outside `[A-Za-z0-9_-]{8,64}` |
| `shot_not_rated` | 422 | Rate this shot before promotion. Details are empty. |
| `favourite_changed` | 409 | `details.current` holds the active FavouriteDetail or null. Compare again. |
| `person_required` | 400 | Missing or malformed person header |
| `no_active_person` | 409 | Choose a profile first |
| `person_mismatch` | 409 | Tab differs from `details.activePersonId` |
| `selection_changed` | 409 | Stale choice. Details give `activePersonId` and `selectionRevision` |
| `stale_version` | 409 | Shared record changed. See `details.currentVersion` |
| `not_found` | 404 | Unknown API route or record. Shot creation gives `details.which` (bag or grinder) |
| `archived_equipment` | 422 | `details.which` gives grinder or bag. Bag errors also include `coffeeArchived` |
| `rating_changed` | 409 | `rate.changedMeanwhile`, empty details |
| `grinder_direction_changed` | 409 | `shot.directionChangedOnForm` with current `details.finerIs` |
| `in_use` | 409 | Delete would break a reference |
| `bag_has_shots` | 422 | A used bag cannot move to another coffee |
| `coffee_exists` | 409 | Matching coffee. Details give `coffeeId, archived` |
| `coffee_archived` | 422 | Target coffee archived. Details give `coffeeId` |
| `coffee_gone` | 422 | Target coffee unavailable in this household. Details give `coffeeId` |
| `coffee_changed` | 409 | Target identity changed. Details give `coffeeId` |
| `created_then_deleted` | 410 | The original submission succeeded and its record was subsequently deleted |
| `idempotency_key_retired` | 409 | Earlier refusal retired this key |
| `internal` | 500 | Unexpected failure logged without request bodies or secrets |

| Environment variable | Contract |
| --- | --- |
| `DATA_DIR` | Required local volume for the database and backups. The image defaults to `/data`. Empty counts as unset. |
| `PORT` | Optional HTTP listening port, default `3000`. |
| `SESSION_SECRET` | Required only by the server, at least 32 characters. Rotating it signs everyone out. Never log it. |
| `CREMA_DEV_ALLOW_UNMOUNTED_DATA` | Development only. See the mount check below. |
| `VISION_PROVIDER` and the provider key | Optional from M2, configured together on the server. Keep the key out of logs and the client. |

### Self-host packaging

Build from source with a tag per commit. A private `.env` supplies the required `CREMA_IMAGE` and `SESSION_SECRET`. Compose project `crema-fox` runs service `crema` with the named volume `crema-data` at `/data`. The home-network port defaults to 3000 on all interfaces (`CREMA_PORT` changes the host port). Node checks `/healthz` every 10 seconds with a 5-second timeout, three retries and a 60-second start period. Check for `ok` because `setup_required` also returns 200. With `restart: unless-stopped`, stop a failed upgrade immediately to prevent repeated backup attempts.

Each extra household on the same Docker host needs its own folder and private `.env` with a distinct `COMPOSE_PROJECT_NAME` and free `CREMA_PORT`. The project name selects the volume `<project>_crema-data`. Without it a second folder shares `crema-fox_crema-data` and its `docker compose up -d` replaces the first household’s container. Use separate browser profiles because households on one hostname share the `crema_session` cookie name across ports.

### Storage contract

The server and every command that touches storage check these conditions in order before opening a database.

1. Require a nonempty `DATA_DIR` (`storage.data_dir_unset`).
2. Resolve symlinks and require an existing directory (`storage.data_dir_missing`).
3. Match the exact mount point in `/proc/self/mountinfo` (`storage.not_mounted`). For local development only, `CREMA_DEV_ALLOW_UNMOUNTED_DATA=1` skips this step and logs a warning on every start.
4. Create, write and remove a private probe. A read-only mount gives `storage.read_only`.
5. Other probe failures give `storage.not_writable` with process and owner UIDs. Check the directory permissions and disk space.

The image declares no `VOLUME` and never sets the development bypass. The runtime user `node` owns `/data` so a new named volume is writable. Use local storage with hard links. Network filesystems cannot guarantee SQLite locking.

### Start-up and commands

Run one server per volume. Stop it before an upgrade or restore. M1 checks for concurrent upgrades at startup. A volume lock to prevent upgrades while an older server is serving is planned for M3.

1. Check storage, then validate `SESSION_SECRET` (`config.session_secret_missing`) and the decimal port 1–65535 (`config.port_invalid`).
2. If `crema.sqlite` is absent, serve without a database. Health returns 200 `{"status":"setup_required"}`. After setup restart the server. A ready server uses `SELECT 1` for health and reports 200 `ok` or 503 `error`.
3. Inspect the existing file read-only. Refuse an unreadable file (`db.unreadable`), missing migration table or household count other than one (`db.not_from_setup`), gaps or different filenames (`db.schema_mismatch`), or a newer version (`db.schema_newer`). For newer schemas the message names both versions and the backups folder. Run the newer image or follow [Manual restore](#manual-restore).
4. Close the reader. Open read-write, switch to WAL, enable foreign keys and full synchronization, then take `BEGIN IMMEDIATE`. Connections have a 5 s busy timeout. Retry a busy WAL switch every 50 ms up to the deadline. A busy database before the transaction gives `db.busy`. Stop the competing process and retry.
5. Repeat the complete inspection under the lock, even when no work appeared pending. Roll back on refusal or when current. Otherwise back up and migrate as described below. Serve only after success.

Operator prompts and diagnostics print the code in English and French. Exit codes are 0 for success, 1 for a refusal or failure and 2 for CLI usage errors. The CLI ignores `SESSION_SECRET` and `PORT`.

| Command | Behaviour |
| --- | --- |
| `crema setup` | Check storage and publish a new database by hard link as described in [First run](#first-run-and-sign-in). For scripts use `crema setup --household NAME --username USER --password-stdin`. |
| `crema reset-password` | Check storage and inspect read-only. Refuse absent data or a different schema. Read the new password, take the write lock and repeat the exact-version inspection. Update the hash and revoke every login session in one transaction. Never migrate. |
| `crema --version` | Print `crema-fox <appVersion> schema <N>` using packaged migrations, without touching storage. |

Use a trimmed username of 1–64 code points without control characters. Passwords have 12–1024 code points and are stored as salted scrypt hashes. Both commands hide password input on a terminal. With `--password-stdin` they strip one final LF or CRLF, preserve spaces and reject empty or multiline input.

### Migrations

Schema 3 adds the shot and rating keys and sequence. Earlier shots keep null keys and receive sequence numbers in ascending (created_at, id) order. Earlier ratings receive `legacy` followed by the shot ID. New writes always set the sequence or rating operation ID. Missing values on read are internal errors.

Schema 2 adds `creation_keys` for grinder and bag submissions. Existing records stay unchanged. The new table starts empty.

Keep contiguous SQL files starting at `apps/server/migrations/0001_initial.sql` in `NNNN_lower_snake.sql` format. The build replaces `dist/migrations/` each time. `pnpm migrations:check` rejects transaction statements, `PRAGMA`, `VACUUM`, `ATTACH` and `DETACH`.

**Backup copy before migrating.** While holding the write lock, create `DATA_DIR/backups/` if needed and sync `DATA_DIR`. Run `VACUUM INTO` on a second read-only connection outside any transaction to make a private `.backup-<16 hex>.tmp` file. Check its integrity and migration history against the locked database, sync the file and publish it with a hard link. Unlink the temporary name, sync the backups directory and log the path. A failure gives `backup.failed` before any migration SQL. No other writer can commit between the copy and upgrade.

The name is `crema-schema<N>-before-<appVersion>-<YYYYMMDDTHHMMSSmmmZ>.sqlite` and matches `^crema-schema\d+-before-[0-9A-Za-z.+-]+-\d{8}T\d{9}Z\.sqlite$`. Use the later of UTC now and the newest existing timestamp plus 1 ms. Advance by 1 ms on collision. Never overwrite or automatically delete a backup in M1.

**All pending migrations share the same transaction.** The runner sets `PRAGMA defer_foreign_keys = ON`, executes each file, checks the transaction remains open and records its history row. Run `PRAGMA foreign_key_check` before committing. SQLite discards uncommitted work after an interruption.

- `migration.failed` or `migration.foreign_key_violation` after confirmed rollback means the database is unchanged. The previous image can keep running. The diagnostic gives the failed file, reason and backup path.
- `migration.ended_transaction` means a file ended the transaction early. The database may be partly upgraded. Do not start the previous image. Restore the named backup manually.
- `migration.rollback_failed` gives the original failure and the same manual restore instructions because rollback could not be confirmed.

### Manual restore

Follow the commands in [English](self-hosting.md#manual-restore) or [français](self-hosting.fr.md#restauration-manuelle). X13 B5 mirrors these steps.

1. Stop the server.
2. Pick a backup in `DATA_DIR/backups/`. Its name `crema-schema<N>-before-<version>-<time>` gives the schema it holds, the version that was about to upgrade it and when. Use the **newest** backup whose schema matches the image you will run: it is the copy taken just before the upgrade you are undoing. Restoring discards every change made since that backup.
3. Move the current `crema.sqlite` and any adjacent `crema.sqlite-wal`, `crema.sqlite-shm` and `crema.sqlite-journal` files into a dated folder. Nothing is deleted.
4. Copy the backup to `DATA_DIR/crema.sqlite`.
5. Start an image whose `crema --version` reports that schema (usually the one you ran before the upgrade), and check `/healthz`. Starting a newer image instead simply upgrades the restored copy again, with a fresh backup.

- **Off-box copies.** The backups live on the same volume. The docs tell the operator to copy `DATA_DIR` elsewhere with the server stopped; scheduled or off-box backups are M3.
- **Moved to M3:** a guided `crema restore-backup` command with an automatic pre-restore copy, an upgrade log, a single-instance volume lock and backup pruning. M1's backup naming and refusal message don't depend on them, so M3 can add them without a data migration.
- **Deferred to M3 (CREMA-21).** Guided recovery after two checkouts shared one Compose project. M1 covers stopping the mistaken checkout, checking the first household and [Manual restore](#manual-restore).

## 4. ADR index

- [ADR-0001 — Platform](adr/0001-platform.md)
- [ADR-0002 — Stack](adr/0002-stack.md)
- [ADR-0003 — Deterministic suggestions](adr/0003-deterministic-suggestions.md)
- [ADR-0004 — Household identity and CLI setup](adr/0004-household-identity-and-cli-setup.md)
