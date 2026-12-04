# Testing Guide for Calico Chess

Calico Chess is a browser-based React application. The frontend is tested with Vitest, React Testing Library, and jsdom.

## Running Tests

```bash
cd frontend

# Run all tests once
npm run test:coverage -- --run

# Run tests in watch mode
npm test

# Run tests with the Vitest UI
npm run test:ui
```

## Test Locations

Tests live alongside their source files using `.test.ts` or `.test.tsx` extensions. Shared test utilities are in `frontend/src/test/`.

## Writing Tests

- Test user-visible behavior and interactions.
- Prefer accessible queries such as `getByRole` and `getByText`.
- Keep tests focused and independent.
- Use the shared `renderWithProvider()` helper when a component needs app state.

## Resources

- [Vitest Documentation](https://vitest.dev/)
- [React Testing Library](https://testing-library.com/react)
