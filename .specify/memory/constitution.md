# Crema Fox (CREMA) — Project Constitution

> **Purpose:** Non-negotiable engineering principles, architectural boundaries, and verification rules shared by every agent (Lead, Planner, Builder, QA, Designer, Reviewer 1/2, Security) in the **Crema Fox** software factory.

## 1. Core Principles

- **Quality and correctness over speed.** A smaller, verified change beats a speculative rewrite.
- **Evidence-backed claims.** Every completion report, QA check, and PR review finding must cite exact `file:line` references and command outputs.
- **Living repository truth.** Task comments (`Factory plan: READY`) capture per-task execution plans, while `docs/architecture.md`, `docs/PRD.md`, and `docs/roadmap.md` hold the living system truth. When a task alters architecture, contracts, or milestone state, update the living docs in the same PR.

## 2. Architectural & Stack Boundaries

- **Respect module ownership.** Keep domain logic, runtime/engine adapters, and UI/presentation layers cleanly separated as documented in `docs/architecture.md`.
- **No silent fallbacks or hidden state.** Fail loudly with actionable diagnostics rather than papering over errors.
- **Minimal diff footprint.** Builders must make the smallest coherent change that satisfies the task's Acceptance Criteria.

## 3. Verification & Definition of Done

- **Local green before PR.** Builders must run the relevant test suite, type checks, and build locally before pushing a branch for draft PR creation.
- **Deterministic checks first.** Prefer automated tests and static checks over subjective style debates.
- **Fresh evidence.** A claim needs evidence from the same turn: the command's output, the original symptom gone, a regression test that fails without the fix. Another agent's report isn't evidence.
- **State what wasn't checked.** Every report ends by naming what couldn't be checked and any risk that leaves.
- **Deliberate shortcuts are marked.** A shortcut with a known limit gets a comment: `shortcut: <the limit>, <when to upgrade>`.

## 4. Spec-Bound Review Convergence Contract

- **What blocks a PR (`REQUEST CHANGES`):**
  1. Unmet **Acceptance Criteria** from the task's canonical `Factory plan: READY` comment.
  2. Direct violations of this **Constitution** or documented architectural contracts.
  3. Concrete correctness, security, data-loss, or concurrency defects with `file:line` evidence.
- **What never blocks a PR:**
  - Out-of-scope feature requests or subjective stylistic preferences not grounded in this Constitution.
  - Design concerns such as complication or duplication. Record them under "Design notes (not blocking)", so they stay visible without holding the PR.
  - On re-review rounds (Round 2+), reviewers check only whether prior blocking findings were resolved and whether the new delta introduced regressions—never invent new redesign requests on untouched Round 1 code.

## 5. Product invariants (block a PR when violated)

1. **Bilingual parity.** Every user-facing string ships in `en` and `fr` in the same PR. French is standard French with the formal "vous". Sentences are never built by concatenation; use ICU messages. *Check:* CI locale-parity script (missing keys and informal French forms) plus a lint rule against JSX literals.
2. **One valid suggestion.** The suggestion engine returns `keep` or exactly one adjustment per rated shot. An adjusted recipe must pass validation against the equipment at rating time. A shot whose grinder or bag is archived, or whose grind is outside the grinder's current bounds, always gets `keep` with its row-E reason. The rating and its suggestion are committed together or not at all. *Check:* property test in `packages/domain`; transaction fault-injection test.
3. **Favourite is sacred.** Only `promoteFavourite` writes a favourite, only for a rated shot of the same person, and always for the coffee of that shot's bag. A bag's coffee can't change once it has shots. *Check:* favourite-invariance test; reviewers reject any other write path.
4. **AI is optional and advisory.** Manual coffee entry and the complete dial-in loop (log, rate, suggest, favourite) work with no AI provider configured.
   - Photo identification is the one feature allowed to depend on a provider. Without one, it is hidden and manual entry remains.
   - AI output is a proposal the person confirms before it is stored.
   - *Check:* the no-egress e2e job; from M2, e2e runs with and without a (stub) provider.
5. **Self-host parity.** No managed-only fork. Differences come from configuration and are documented in `docs/architecture.md`.
6. **Privacy by default.** No telemetry or outbound calls on self-host unless the operator configures them. Secrets only come from env vars or the setup prompt and are never logged. From M2, photos have EXIF metadata stripped before storage.

## 6. Architectural rules

- The project is licensed under Apache-2.0. A production dependency whose licence is not on the CI allowlist blocks the PR unless the owner approves it on the task. *Check:* the dependency-licence check (M1-02).
- `packages/domain` imports no I/O, framework, database or network module and reads no clock. *Check:* `no-restricted-imports` (or dependency-cruiser) rule in CI.
- `apps/web` holds no business rules; it imports them from `packages/domain`.
- Every `/api/*` route needs a session except `POST /api/auth/login`. `GET /healthz` and static assets are public. *Check:* the route-table test (X11).
- Commands follow the §B start-up table: the server never creates a DB before setup, `crema setup` never touches an existing DB, and `crema reset-password` never migrates. *Check:* X12.
- Shared records are updated only with a matching `version` (409 otherwise).
- Storage: the server refuses to start unless `DATA_DIR` is a writable mount point. The image declares no `VOLUME`.
- Migrations are forward-only, and **all pending migrations run in one transaction**, after a backup copy of the DB is written to `backups/`. An image always refuses a DB with a newer schema. The manual restore steps live in `docs/architecture.md` §3 and the self-host docs. *Check:* a test that migrates an M1 fixture DB, plus X13.
- History is never rewritten by equipment edits; prefills are re-checked against current equipment. *Check:* X16.

## 7. Verification additions

- A user-facing change includes an e2e step that runs in both locales.
- A domain rule change updates the rule table in `docs/architecture.md` in the same PR.

The [start-up table](../../docs/architecture.md#start-up-and-commands) records the CREMA-1 §B command contract. The [roadmap](../../docs/roadmap.md) defines X1–X17.
