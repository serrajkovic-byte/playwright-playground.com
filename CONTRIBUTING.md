# Contributing

## Coding conventions

- Keep TypeScript strict and use explicit types for public APIs. Avoid `any`.
- Prefer accessible Playwright locators such as `getByRole` and `getByLabel`; use CSS selectors only when the UI has no suitable semantic locator.
- Keep locators and user actions in page or component objects. Keep assertions in tests and use Playwright's web-first `expect` assertions.
- Extract a shared locator or helper when multiple pages or components need the same behavior. Avoid speculative abstractions and fixed waits such as `waitForTimeout`.
- Use the shared fixtures in `src/fixtures/test.ts` for API setup and test data. Isolate mutable state per test and clean up resources created by a test.
- Reuse the setup project's saved session for signed-in browser tests. Tests of sign-in, registration, logout, and guest behavior must exercise their own intended state.
- Reuse generated data only when tests can safely share it; create separate users, carts, and orders where isolation or the scenario requires them.
- Use `dollarsToCents` from `src/utils/money.ts` for money comparisons; do not compare currency amounts using floating-point arithmetic.
- Follow the existing ESLint and Prettier formatting.
- Never commit credentials, tokens, or local environment files.

## Before opening a pull request

Run the relevant Playwright test file and project rather than the entire suite.
The default is one worker and zero retries; use `--ui` or `--debug` when
investigating. Failed tests retain traces, which can be opened from the HTML
report or with `npx playwright show-trace` and the trace path. If a response is
HTTP 429, stop rerunning until the site limit resets.

Then run:

```powershell
npm run lint
npm run format:check
npm run typecheck
```
