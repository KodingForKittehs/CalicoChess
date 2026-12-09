# ADR 0003: Move-level study tags

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

Position tags currently make every recorded outgoing move a valid study answer. Users need to study a preferred move without deleting alternate moves that should remain available in the shared graph.

## Decision

- Store move-tag associations independently from position tags, keyed by source position and move UCI.
- A selected study tag includes a position when it is assigned directly to the position or to one of its outgoing moves.
- If any outgoing moves match the selected study tags, accept only those moves as correct answers. If none match, preserve position-tag behavior and accept any recorded outgoing move.
- Allow users to edit move tags from either Move Tree or Details by right-clicking the move. Keep tag visibility in the Move Tree controlled by the tag's existing display setting.

## Consequences

- Alternate moves remain in the graph and visible in the Move Tree while study can focus on tagged moves.
- Move tags are shared with the graph edge across all paths and transpositions, while position-level tags retain their existing behavior.
- The position-level review schedule remains unchanged; individual tagged moves do not have separate review history.
- This updates the study eligibility and answer scope established in [ADR 0002](./0002-spaced-repetition-scheduling.md); its scheduling policy remains in effect.
- The current model and behavior are described in the [data-model spec](../specs/data-model.md).
