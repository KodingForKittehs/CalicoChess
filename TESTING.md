# Testing Guide for Calico Chess

Calico Chess is a browser-based React application. The frontend is tested with Vitest, React Testing Library, and jsdom.

## Running Tests

```bash
cd frontend

# Audit dependencies
npm audit

# Run unit tests with coverage thresholds
npm run test:coverage -- --run

# Run Playwright end-to-end tests
npm run test:e2e

# If Playwright reports that Chromium is missing, install it once
npx playwright install chromium

# Run tests in watch mode
npm test

# Run tests with the Vitest UI
npm run test:ui
```

Running `npm install` or `npm ci` in `frontend` installs a pre-commit hook that runs `npm audit` and blocks commits when the audit fails. If a custom `core.hooksPath` is already configured, hook setup leaves it unchanged.

The GitHub Actions `CI` workflow runs unit tests, the frontend build, and Playwright E2E tests for pull requests to `main`. To block merges until they pass, configure a repository ruleset for `main` that requires pull requests and the `Unit tests and build` and `Playwright E2E` status checks.

## Test Locations

Tests live alongside their source files using `.test.ts` or `.test.tsx` extensions. Shared test utilities are in `frontend/src/test/`.
Browser-level Playwright tests live in `frontend/e2e/`.

## Writing Tests

- Test user-visible behavior and interactions.
- Prefer accessible queries such as `getByRole` and `getByText`.
- Keep tests focused and independent.
- Use the shared `renderWithProvider()` helper when a component needs app state.

## Resources

- [Vitest Documentation](https://vitest.dev/)
- [React Testing Library](https://testing-library.com/react)
