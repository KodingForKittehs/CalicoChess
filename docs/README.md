# Project documentation

## UI interaction conventions

Use the shared `useConfirmationDialog()` hook from `frontend/src/contexts/ConfirmationDialogContext.tsx` for user-facing confirmations. It renders an accessible, theme-aware app dialog; do not use native browser `window.confirm`, `window.alert`, or `window.prompt` for app UI. Pass a concise title and message, and set `destructive: true` for irreversible actions. The provider is installed around the app in `frontend/src/main.tsx`.

## Performance diagnostics

Append `?calicoPerf=1` to the app URL and reload to enable performance metrics in the browser console. The `[CalicoChess performance]` entries report state load and save timings, Move Tree render duration and rendered item counts, Move Explorer resize event and render timings, and PGN import duration and graph counts. Resize metrics are logged once when each drag ends; import metrics are logged when a PGN is imported. Diagnostics are otherwise silent when the query parameter is absent.

## Agent workflow

- [Agent post-mortems](./agent-postmortems.md): review environment friction, verification failures, durable documentation/design updates, and opportunities for reusable skills before wrapping up non-trivial work.

Use these documents as durable project context when changing CalicoChess:

- [Data model spec](./specs/data-model.md): current position graph, tag relationships, identity rules, and persistence behavior.
- [ADR 0001: Shared position graph and tags](./adr/0001-shared-position-graph-and-tags.md): the rationale and tradeoffs behind replacing repertoire-owned position trees.
- [ADR 0002: Per-position spaced repetition](./adr/0002-spaced-repetition-scheduling.md): the initial tag-filtered study scope and replaceable scheduling policy.
- [ADR 0003: Move-level study tags](./adr/0003-move-level-study-tags.md): tag-specific move practice while retaining alternate graph moves.
- [ADR template](./adr/template.md): starting format for future decision records.

Specs describe current required behavior and invariants. ADRs preserve the reasoning behind significant decisions. When a decision changes, add a superseding ADR and update the applicable spec; keep the original ADR as a historical record.
