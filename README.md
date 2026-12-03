# Playwright Playground

Playwright and TypeScript automation for the [Playground Shop](https://playwright-playground.com/shop), including UI and API examples, browser checkout, Shop API order/inbox scenarios, reusable fixtures, API clients, and test data factories.

## Requirements and setup

Use Node.js 20.19+, 22.13+, or 24+ with npm:

```powershell
npm ci
npx playwright install
Copy-Item .env.example .env
```

`BASE_URL` must be the site origin, without a path such as `/shop`, because API clients resolve endpoints from the origin. The default is `https://playwright-playground.com`. UI tests can navigate to `/shop`.

`SHOP_API_URL` and `PRACTICE_API_URL` are reserved placeholders and are not currently read by the code. Never put real credentials or tokens in `.env.example`; local `.env` and Playwright auth state are ignored by Git.

## Project layout

```text
src/
  api/clients/       Shared and shop/auth API clients
  data/factories/    User, address, and card test data factories
  fixtures/          Shared Playwright fixtures
  ui/components/      Reusable Playwright component objects
  ui/pages/           Page objects
  utils/money.ts      USD amount conversion for test assertions
tests/
  api/                API tests
  ui/                 UI tests
  auth.setup.ts       Browser authentication setup for configured UI projects
.github/workflows/    CI and pull request branch-name validation
```

`src/fixtures/test.ts` exports the shared `test` and `expect`, plus `authedUser`, `cartWithItems`, and `shopperWithCart` fixtures. The API practice test demonstrates registering a test shopper, preparing a cart, placing an order, asserting its details, and cancelling it during cleanup. The UI practice test demonstrates a browser checkout flow. `BasePage` and `BaseApiClient` provide common navigation and HTTP request behavior.

The UI practice test currently imports Playwright's base `test` directly, so it does not use the shared fixtures. The project also contains `tests/example.spec.ts` as a basic Playwright example.

See [shared shop test components](docs/SHOP_TEST_COMPONENTS.md) for usage and website implementation notes.

## Playwright configuration

`playwright.config.ts` defines `api`, `chromium`, `firefox`, `webkit`, and `mobile` projects, plus a `setup` project for browser authentication. It uses `BASE_URL` as the base URL, retries twice on CI and not locally, captures traces on first retry, and configures list/HTML reporters locally plus JUnit on CI.

## Commands

| Command                                                                       | Purpose                              |
| ----------------------------------------------------------------------------- | ------------------------------------ |
| `npm test`                                                                    | Run all Playwright tests             |
| `npx playwright test tests/api/practice/api.testrun.spec.ts --project=api`    | Run the API order example            |
| `npx playwright test tests/ui/practice/ui.testrun.spec.ts --project=chromium` | Run the UI checkout example          |
| `npm run test:ui`                                                             | Open Playwright UI mode              |
| `npm run test:headed`                                                         | Run tests with a visible browser     |
| `npm run test:report`                                                         | Open the last HTML report            |
| `npm run report`                                                              | Generate and open the Allure report  |
| `npm run lint`                                                                | Run ESLint                           |
| `npm run format:check`                                                        | Check formatting with Prettier       |
| `npm run format`                                                              | Format supported files with Prettier |
| `npm run typecheck`                                                           | Check TypeScript types               |

The UI practice test creates a simulated order. Set `RUN_MUTATING_TESTS=true` to enable it; otherwise it is skipped. In PowerShell:

```powershell
$env:RUN_MUTATING_TESTS="true"
npx playwright test tests/ui/practice/ui.testrun.spec.ts --project=chromium
```

## Code quality and pull requests

See [contributing guidelines](CONTRIBUTING.md) for coding conventions and pre-PR checks.

Husky's pre-commit hook runs lint and formatting checks. GitHub Actions additionally runs type checking and Playwright tests for pushes and pull requests. Branch names must follow `PW_playground_Name`, replacing `Name` with your name, for example `PW_playground_Srdjan`.

The workflow validates branch names, but it does not apply GitHub branch protection by itself. Repository administrators must configure required reviews and status checks in GitHub. See [Branch protection](.github/BRANCH_PROTECTION.md) for the required settings and [the team demo guide](docs/TEAM_DEMO.md) for a framework walkthrough.

## Pull request checks

The Playwright CI workflow runs for every pull request and for pushes to
`main`, `master`, and branches matching `PW_playground_*`. It uses an
`ubuntu-24.04` runner, installs dependencies using npm's cache, then runs lint,
formatting, and TypeScript checks. Pinning the runner makes the environment
more consistent but does not prevent package-server outages.

The workflow installs Playwright browsers and system dependencies, runs the
full test suite excluding `@smoke` tests, then runs the smoke tests on Chromium.
The Playwright HTML report is uploaded as a workflow artifact and retained for
30 days.

Visual snapshot baselines are generated by the **Visual baseline** workflow on
`ubuntu-24.04`. It verifies the Chromium snapshot three times with retries
disabled and uploads the baseline as the `visual-snapshot-baseline` artifact.
When adding or intentionally updating a visual test, download that artifact
from the pull request's workflow run, extract it into the test's
`*.spec.ts-snapshots/` directory, and commit the snapshot with the test.

Run the smoke tests locally with:

```powershell
npx playwright test --project=chromium --grep "@smoke"
```

## Regression tests

The regression workflow runs the full configured Playwright suite in four
parallel shards on pushes to `main` and nightly at 02:00 UTC. Individual shard
reports are merged into the `playwright-regression-report` HTML artifact, even
when tests fail. If a shard cannot produce a report, the merge job fails and
any uploaded merged report is incomplete. The existing pull request checks
continue to run separately. Tests skipped by their own conditions remain skipped.

## Allure reports

Playwright writes Allure results to `allure-results/` alongside its existing
reports. Install Java 8 or later to use the Allure command-line tool. After a
test run, use `npm run report` to generate and open the report locally.

If an Allure module is missing, pull the branch containing the Allure changes
and run `npm ci` from the project root to install the dependencies in the lockfile.

Results accumulate across runs. Remove the `allure-results/` directory before
a new run if you want a report containing only that run. Screenshots are
attached for failed browser tests; existing first-retry traces are included
when available. Allure's automatic Playwright steps are disabled to reduce
exposure of input values. Review results and attachments for sensitive data
before sharing reports.

Use the `setAllureLabels` helper from `src/utils/allure-labels.ts` at the start
of a test to set its epic, feature, and severity. See the smoke test for an
example.

## Isolated shop test data

Shop tests should import `test` and `expect` from `src/fixtures/test` instead
of `@playwright/test`. The `authedUser` fixture registers a unique account
through the Shop API for each test, so tests do not depend on manually managed
credentials. The `shopper` and `shopperWithCart` fixtures use that user's token
and a unique cart ID; cart contents are cleared afterward. The checkout UI test
currently runs only in Chromium.

Orders are separate server-side data and should be cancelled in a `finally`
block. Registered accounts are not deleted by the current fixture, so the shop
will accumulate test users unless the environment is periodically reset or
provides an account-cleanup mechanism.

## Shop orders and inbox API

The Shop API clients, order payload factory, shared test-card and delivery
constants, and order/inbox specs live under `src/api/`, `src/data/factories/`,
`src/utils/constants.ts`, and `tests/api/shop/`. Coverage includes payment
outcomes and 3DS, delivery and promo totals, required-field validation,
authentication and order ownership, cancellation rules, inbox polling, and
orders created through the API appearing in the UI.

These tests run as part of the routine suite and register unique users. Tests
that successfully create orders cancel them when the API allows it. The
shipping-rule test deliberately leaves a shipped order because the API does not
allow shipped orders to be cancelled. Registered accounts are not automatically
deleted by the fixtures.

The `src/` and `tests/` directories are organized for UI, API and end-to-end
coverage. See [branch protection](.github/BRANCH_PROTECTION.md) for the branch
naming convention and repository administrator settings.
