# T04: fixture setup and improvements

The shared fixtures in [test.ts](../src/fixtures/test.ts) prepare isolated test data:

- `authedUser` registers a new shopper through the API and provides the user, token, and browser `storageState`.
- `cartWithItems` creates an isolated cart with one Compact HD TV, provides its ID and browser `storageState`, and removes its items after the test.
- `shopperWithCart` combines both states for an authenticated browser with a populated cart.

The [API test](../tests/api/shop/fixtures.spec.ts) and [UI test](../tests/ui/authentication/fixtures.spec.ts) exercise these fixtures in two areas. The existing [order API example](../tests/api/practice/api.testrun.spec.ts) also uses `shopperWithCart`.

## Suggested improvements

1. **Preserve Playwright's browser configuration.** Override the `storageState` fixture with `shopperWithCart.storageState` and use the standard `page` fixture instead of manually calling `browser.newContext`. This preserves configured device settings and Playwright's context instrumentation.
2. **Respect the configured environment.** In [auth.setup.ts](../tests/auth.setup.ts), use a relative sign-in path so `BASE_URL` controls the target. Avoid requiring the shared demo-account setup for tests that create their own authenticated state, where practical.
3. **Manage registered accounts.** The fixture creates a unique account but does not delete it. If the application provides a supported cleanup endpoint, delete test accounts during teardown; otherwise use a disposable test environment or a documented reset process. Do not use real credentials.
4. **Verify cleanup and isolation.** Add a focused check that cart items are removed after fixture teardown and that separate tests receive independent carts. Surface cleanup failures rather than silently ignoring them.

## Validation

After [project setup](../README.md#requirements-and-setup), run the API and Chromium fixture tests:

```powershell
npx playwright test fixtures.spec.ts --project=api --project=chromium --repeat-each=3
```

The command passed locally: three API runs, three UI runs, and authentication setup. This does not verify dependencies T03 and T31 or prove stability in every environment.
