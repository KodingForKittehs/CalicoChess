# ADR 0002: Per-position spaced repetition

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

Users need to practice positions selected by tags and have well-known positions appear less often than missed positions. The app stores shared positions and tags in local browser state and has no server-side study service.

## Decision

- Store review history on each shared position, with interval, ease, due time, and attempt outcome counts.
- Include positions that match any selected tag and have at least one recorded outgoing move. Accept any stored move from that position as correct, without modifying the graph during study.
- Use a small SM-2-inspired policy: successful intervals are 1 day, 6 days, then the prior interval multiplied by ease; a miss resets repetitions and schedules the next review in 1 day. Ease starts at 2.5, decreases by 0.2 on a miss, and is bounded below by 1.3.
- Keep scheduling calculations in `frontend/src/utils/study.ts`, separate from the UI and graph, so another policy can be substituted independently.

## Consequences

- A position shared by multiple tags has one schedule and outcome history.
- Unreviewed positions are immediately due; a missed card will not reappear until the next day.
- Positions without recorded moves cannot be answered and are omitted from study.
- Review data persists and travels with existing state export/import. Users can reset it with the rest of app data.
- This is a practical initial policy rather than a claim of optimal learning intervals; focused scheduler tests define its current behavior.

