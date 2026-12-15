# ADR-0003 — Deterministic suggestions

Accepted for v1 · [CREMA-1 Q3](../PRD.md#q3) and [Q4](../PRD.md#q4)

## Context

A barista wants to see what one change does on the next shot. Two people can have different targets for the same coffee. The loop must work without a provider or internet access.

## Decision

A pure, ordered [rule table](../architecture.md#suggestion-engine-draft-rule-table-finalised-with-the-owner-in-m1-03) uses the shot, rating, personal targets and current equipment. A rated shot gets one valid grind or yield change or `keep`, with a localisable reason. Check archive state and bounds first. Clamp candidates and skip changes that would have no effect. Save the result with the rating in one transaction. Only an explicit promotion changes a favourite.

## Consequences

Identical inputs produce the same result. Tests can exercise each row and verify that adjustments change exactly one field. The owner reviews the initial heuristics in M1-03. Future AI may explain a decision but never chooses the adjustment. In v1 only bag photo identification can require AI.
