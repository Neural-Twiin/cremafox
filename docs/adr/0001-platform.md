# ADR-0001 — Platform

Accepted for v1 · [CREMA-1 Q1](../PRD.md#q1)

## Context

A barista needs to log a shot on a phone beside the machine. The same household may also use a desktop. A self-hosting operator needs a simple way to give everyone access.

## Decision

Ship a mobile-first web app served from the household's URL. M1 covers the manual loop in the browser. M2 can use the phone camera for bag photos. M3 adds installation as a progressive web app (PWA) and offline viewing. Shot entry requires a connection to the household server.

## Consequences

One client serves both screen sizes. Native store apps would improve discoverability and camera control but add distribution targets and store reviews. Reconsider them after v1. Browser storage can be evicted, so the server holds the household's data. Keeping the authoritative copy there also avoids the sync conflicts of a local-first app on a shared machine.
