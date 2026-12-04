# ADR 0001: Shared position graph and tags

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

The earlier model stored positions and moves inside each repertoire. That made the same chess position appear multiple times when it was reached through transpositions or used in more than one repertoire. The product direction is to keep each position once and organize positions with tags.

The application is a browser-based React app with local-storage persistence; it has no server-side database requiring a migration.

## Decision

- Store positions in one application-wide map.
- Represent moves as directed edges between position nodes.
- Identify nodes using the first four FEN fields, excluding halfmove and fullmove counters.
- Store tags separately and associate them to positions through a many-to-many mapping.
- Replace repertoire selection/management with tag selection/management.
- Start the new schema under a distinct local-storage key instead of migrating previous repertoire data.

## Consequences

- A transposed position is shared, and graph cycles are valid; graph traversals must guard against revisiting nodes.
- Tags classify positions without copying graph data.
- Selecting an active tag applies it to newly added positions; existing tags are editable from the current-position view.
- Shared edge annotations are global for now. If move recommendations or comments need to vary by tag, add a tag-edge association rather than duplicating position nodes.
- The halfmove counter is not part of position identity. Rule-sensitive history may need a separate model if draw-rule-aware training is introduced.
- The current implementation is described in the [data-model spec](../specs/data-model.md).
