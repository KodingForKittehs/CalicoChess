# ADR 0004: Merge review attempts across state imports

- **Status:** Accepted
- **Date:** 2026-12-17
- **Supersedes:** The review-record import behavior in [ADR 0002](./0002-spaced-repetition-scheduling.md)

## Context

Users move exported state files between devices to study offline. A state export includes cumulative per-position review totals. Keeping the current device's totals discards reviews performed on another device, while adding totals double-counts the shared history already present in both backups. Importing the same backup repeatedly must not duplicate attempts.

## Decision

- Persist each newly recorded review attempt with a unique ID, outcome, and timestamp, together with the per-position schedule baseline before the first attempt in that history.
- Merge histories by attempt ID and replay the union in timestamp order to derive counts and the current schedule.
- Treat review records without attempt history (including older backups) as baselines. Their individual historical attempts cannot be deduplicated.

## Consequences

- Exports can be copied between devices and imported repeatedly without losing or double-counting attempts recorded with this format.
- Review history grows with the number of attempts and is included in local persistence and backups.
- Attempts from pre-history backups remain cumulative baselines; separate offline changes made before this format cannot be reliably reconciled.
- The scheduler remains isolated in `frontend/src/utils/reviewSchedule.ts`, shared by study recording and history replay.
