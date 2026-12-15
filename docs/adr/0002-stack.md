# ADR-0002 — Stack

Accepted for v1 · [CREMA-1 Q2](../PRD.md#q2)

## Context

The browser and server need identical validation and recipe rules. A home operator should be able to install one image and back up a single database. The owner prioritised development simplicity, product fit and maintainability alongside self-hosting.

## Decision

Use a TypeScript pnpm workspace with the [module boundaries](../architecture.md#2-module--directory-boundaries) below.

- `packages/domain` provides pure TypeScript rules shared by browser and server.
- `apps/web` uses React, Vite, a PWA plugin and i18next with ICU messages.
- `apps/server` uses Hono on Node 22 LTS, Drizzle ORM and SQLite through better-sqlite3. One Docker image serves the static client and API and includes the operator CLI.
- Use Vitest and fast-check for unit and property tests, Playwright for browser flows and axe-core for accessibility.

## Consequences

The shared package keeps validation consistent across the API and UI. SQLite supports the transactional upgrade contract. M1-02 pins the toolchain and checks production dependency licences. Keep SQL portable and review types and migrations before any managed Postgres deployment.

SvelteKit could reduce the number of parts but makes the server and UI boundary less explicit. Django with HTMX and a Go server both complicate sharing the same rules with a rich browser client.
