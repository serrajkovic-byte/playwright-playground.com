# Contributing

## Coding conventions

- Keep TypeScript strict and use explicit types for public APIs. Avoid `any`.
- Prefer accessible Playwright locators such as `getByRole` and `getByLabel`; use CSS selectors only when the UI has no suitable semantic locator.
- Keep locators and user actions in page or component objects. Keep assertions in tests and use Playwright's web-first `expect` assertions.
- Extract a shared locator or helper when multiple pages or components need the same behavior. Avoid speculative abstractions and fixed waits such as `waitForTimeout`.
- Use the shared fixtures in `src/fixtures/test.ts` for API setup and test data. Isolate mutable state per test and clean up resources created by a test.
- Use `dollarsToCents` from `src/utils/money.ts` for money comparisons; do not compare currency amounts using floating-point arithmetic.
- Follow the existing ESLint and Prettier formatting.
- Never commit credentials, tokens, or local environment files.

## Before opening a pull request

Run the relevant Playwright test(s), then run:

```powershell
npm run lint
npm run format:check
npm run typecheck
npm test
```
