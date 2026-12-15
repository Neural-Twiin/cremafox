# ADR-0004 — Household identity and CLI setup

Accepted for self-hosted v1 · [CREMA-1 Q5](../PRD.md#q5) and [Q6](../PRD.md#q6)

## Context

People sharing a machine want separate tastes, languages and favourites. A fresh instance may be reachable before the operator visits it. A public first-run wizard would let the first visitor claim the household.

## Decision

Provision one household and one shared login per instance with `crema setup` before starting the server. Setup refuses an existing database. The operator recovers access with `crema reset-password`. The [start-up table](../architecture.md#start-up-and-commands) defines failure behaviour.

After sign-in, add the first person or pick a profile. Profiles have no separate passwords. Scope personal records to the chosen profile and share equipment and coffees within the household.

## Consequences

The operator needs CLI access. The browser can display setup instructions, and M3 can revisit guidance during onboarding. Household members can switch profiles, so this model assumes trust between them. The managed service comes after v1 in M4, with individual accounts and isolated households.
