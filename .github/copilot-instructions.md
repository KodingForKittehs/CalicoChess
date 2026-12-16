# GitHub Copilot Instructions for CalicoChess

## Testing Requirements

**Always run the full verification script after making code changes:**

```bash
./verify.sh
```

- Do not declare work complete unless this script exits successfully.
- The script runs `npm audit`, unit tests with coverage (80% minimum for lines, functions, branches, and statements), builds/type-checks the frontend, and runs the full Playwright end-to-end suite.
- If Playwright reports that Chromium is missing, install it with `cd frontend && npx playwright install chromium`. Install Linux browser dependencies only if Chromium reports missing system libraries.
- Run it after refactoring, adding features, fixing bugs, or modifying source code or end-to-end tests.

## Project Structure

- **Frontend**: React + TypeScript + Vite application in `/frontend`
- **State Management**: React Context API with localStorage persistence
- **Testing**: Vitest with React Testing Library

## Project Documentation and Decisions

- Start with [`docs/README.md`](../docs/README.md) for the documentation index and current architectural context.
- Before wrapping up non-trivial work, follow [`docs/agent-postmortems.md`](../docs/agent-postmortems.md) to identify reusable environment, verification, documentation, design, or skill improvements.
- Keep current behavior and data-model invariants in `docs/specs/`.
- Record significant architectural choices and their rationale in `docs/adr/`.
- When a code change materially affects the data model, persistence/import format, architecture, or user-facing workflows, update the relevant spec in the same change.
- Add an ADR for a new consequential decision. Treat accepted ADRs as historical records: supersede them with a new ADR rather than silently rewriting the original rationale.
- If implementation and documentation disagree, verify the intended behavior, then update the docs or code so they agree. Do not preserve obsolete descriptions for compatibility unless the product requires it.
- Keep docs concise and actionable; do not create an ADR for routine implementation details.

## Code Standards

- Use TypeScript with strict mode
- Follow React best practices (hooks, functional components)
- Maintain test coverage at or above the configured 80% thresholds.
- Use `type` imports for TypeScript types (`import type { ... }`)
- Exclude test files from production builds

## State Management Pattern

The app uses React Context API for state management:
- `AppStateProvider` wraps the entire app in `main.tsx`
- Components access state via `useAppState()` hook
- State automatically persists to localStorage
- Export/import functionality for user data backup

## Testing Patterns

- Wrap test components with `renderWithProvider()` from `test/testUtils.tsx`
- Mock localStorage in tests (automatically handled in setup)
- Test both success and error paths
- Verify UI interactions and state updates

## Before Completing Work

Run `./verify.sh` from the repository root and wait for every check to pass before declaring work complete. If a check fails, fix the failure or report the blocker; never treat omitted or skipped checks as passing.
