# AGENTS.md — Crema Fox (CREMA)

Crema Fox is a bilingual (EN / FR, French with "vous") espresso dial-in assistant for home baristas. Self-hosted first; managed service later. Product truth: `docs/PRD.md`.

Licence: Apache-2.0 (`LICENSE`). New dependencies must be Apache-2.0-compatible; CI checks this.

This repository is managed with the **BB Software Factory** (`bb factory`) using **Spec-Driven Development (SDD)**.
Every coding agent (Lead, Planner, Builder, QA, Designer, Reviewer 1/2, Security) must read this router before acting.

## 1. Canonical Source-of-Truth Documents

Before planning, writing code, or reviewing a pull request, consult:
- **Constitution (Immutable Rules & Review Contract):** `.specify/memory/constitution.md`
- **Product Requirements:** `docs/PRD.md`
- **System Architecture & Boundaries:** `docs/architecture.md`
- **Product Roadmap & Active Milestone Gates:** `docs/roadmap.md`

### Discovered Repository Docs
- `README.md`
- `docs/PRD.md`
- `.specify/memory/constitution.md`
- `docs/architecture.md`
- `docs/roadmap.md`

### Read First, Because

A document only gets opened if skipping it has a known price, so each row names what goes wrong without it. When a review or an incident exposes a real trap, replace the generic reason with that trap and link the PR.

| Document | Read it before | Because |
| --- | --- | --- |
| `.specify/memory/constitution.md` | Planning, building or reviewing anything | Reviews otherwise block on personal taste, and builders ship what the review contract rejects. |
| `docs/PRD.md` | Planning or building a user-facing change | Features otherwise drift from what the README promises in both languages, or slip a non-goal (integrations, other brew methods) into v1. |
| `docs/architecture.md` | Changing any path listed in its module table | Its "Read this first, because" column names the regression a naive change to that path causes. |
| `docs/roadmap.md` | Starting or replanning a task | Work otherwise lands outside the active milestone gate and has to be redone or dropped. |

## 2. How Work Flows Across Roles (Greenfield Mode)

1. **Lead (`lead`):** Coordinates the `CREMA` board, keeps `docs/roadmap.md` aligned with reality, delegates ambiguity/architecture to the **Planner**, and opens draft PRs when Builders finish. Never writes product code directly.
2. **Planner (`plan`):** Reads `.specify/memory/constitution.md`, `docs/architecture.md`, and the codebase. Publishes a `Factory plan: READY` task comment with `## Problem and scope`, `## Acceptance criteria`, `## Implementation plan`, `## Dependencies`, and `## Open questions`, then runs `bb factory plan-ready <KEY> --comment <id>`. Names any living docs (`docs/architecture.md`, `docs/roadmap.md`, ADRs) that the Builder must update.
3. **Builder (`build`):** Works in an isolated Git worktree. Reads the canonical `Factory plan: READY` comment and `.specify/memory/constitution.md`. Implements the smallest coherent change, updates living docs when contracts change, runs local verification suites, and pushes the branch.
4. **QA (`qa`) & PR Reviewers (`review1`, `review2`, `security`):** Grade the diff strictly against the task's **Acceptance Criteria** and `.specify/memory/constitution.md`. Do not invent out-of-scope redesigns on re-review rounds.
5. **Merging:** PRs merge only under the factory merge policy (`bb factory status CREMA` shows it; currently `when-green`). Agents never push to `main` or force-push.

## 3. Project rules at a glance

See the [Constitution](.specify/memory/constitution.md) for the checks behind these rules.

- **Bilingual parity (§5.1).** Ship English and standard French with formal "vous" together.
- **Domain purity (§6).** Keep I/O, frameworks, databases, network access and clocks out of `packages/domain`.
- **One suggestion (§5.2).** Commit each rating with exactly one valid adjustment or `keep`.
- **Favourite invariant (§5.3).** Only `promoteFavourite` can change a favourite, using that person's rated shot and its bag's coffee.
- **Optional AI (§5.4).** Only photo identification may require a provider. Hide it when none is configured.
- **Self-host privacy (§5.6).** No telemetry. Make no outbound calls by default.
- **Storage mount (§6).** Require a writable mount at `DATA_DIR`. The image declares no `VOLUME`.

## 4. Commands

Run these commands from the repository root. Use Node 22 (the exact version in `.nvmrc`) and pnpm pinned by `packageManager` in `package.json` (`corepack enable` on Node 22). Container and browser tests need Docker and a running daemon. The container suite supplies its own volumes and session secrets. Browser tests also need Chromium. Each test starts its own container with a fresh named volume, random session secret and Docker-assigned port, then removes the container and volume.

| Command | What it does | Run it when |
| --- | --- | --- |
| `pnpm install --frozen-lockfile` | Install the locked workspace | On a fresh checkout or after pulling lockfile changes |
| `pnpm lint` | Check imports, domain purity, JSX translations and test locations | After code changes |
| `pnpm typecheck` | Check all four packages, tests and browser/container tooling without emitting files | After TypeScript changes |
| `pnpm test` | Run Vitest, including negative fixtures in `tools/checks/test/` | After changing behaviour or checks |
| `pnpm test:coverage` | Run domain tests and require 100% statements, branches, functions and lines per suggestion file | Before pushing domain changes and in CI |
| `pnpm migrations:check` | Check SQL filenames, numbering and transaction safety | After editing migrations |
| `pnpm i18n:check` | Compare keys, ICU arguments, formal French and reviewed exceptions | When editing translations |
| `pnpm manifests:check` | Check Apache-2.0 fields and production dependency specifiers | When editing any manifest |
| `pnpm licenses:check` | Check production licences and owner approvals | After installing dependency changes |
| `pnpm build` | Build the server and web bundles in their `dist/` directories | Before testing production bundles |
| `pnpm check` | Run lint, type checks, tests, migrations, i18n, manifest and licence checks, then build. Run coverage separately. | Before every push |
| `docker build -t crema-fox:dev .` | Build the runtime image | Before container and browser tests |
| `CREMA_IMAGE=crema-fox:dev pnpm test:container` | Inspect the image, test ports, health, assets and shutdown | After building the image |
| `pnpm test:e2e:install` | Install Playwright Chromium | Before first use and after Playwright upgrades. On Linux with missing system libraries use `pnpm exec playwright install --with-deps chromium` with root access |
| `CREMA_IMAGE=crema-fox:dev pnpm test:e2e` | Run Chromium and axe in English and French at 360×800 | After building the image and installing Chromium |
| `prev=$(git merge-base origin/main HEAD) && if [ "$prev" = "$(git rev-parse HEAD)" ]; then prev=$(git rev-parse HEAD^1); fi && git archive "$prev" \| docker build -t crema-fox:previous -` | Build the previous image from the merge base (first parent on main) | Before X13, with current origin/main and full history |
| `(set -e; for variant in fail pass; do docker build -t "crema-fox:x13-$variant" --build-arg BASE=crema-fox:dev --build-arg X13_MIGRATION="$variant" -f tests/selfhost/x13.Dockerfile tests/selfhost; done)` | Add a failing or passing migration to throwaway local images | After building the runtime image, before X13 |
| `X13_PR_IMAGE=crema-fox:dev X13_PREVIOUS_IMAGE=crema-fox:previous X13_FAIL_IMAGE=crema-fox:x13-fail X13_PASS_IMAGE=crema-fox:x13-pass pnpm test:selfhost` | Run X13 B1–B5, including manual recovery | After all four builds, using Compose v2 or later |
| `CREMA_IMAGE=crema-fox:dev pnpm test:golden` | Exercise setup through favourite in English and French without app egress | After building and installing Chromium, with Compose supporting `!reset` and internet access from the gateway |
