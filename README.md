# Playwright Playground

Playwright and TypeScript automation for the [Playground Shop](https://playwright-playground.com/shop). The project includes UI and API test examples, page objects, API clients, reusable fixtures, and test data factories.

## Requirements and setup

Use Node.js 20.19+, 22.13+, or 24+ with npm:

```powershell
npm ci
npx playwright install
Copy-Item .env.example .env
```

`BASE_URL` must be the site origin, without a path such as `/shop`, because API clients resolve endpoints from the origin. The default is `https://playwright-playground.com`. UI tests can navigate to `/shop`.

`SHOP_API_URL` and `PRACTICE_API_URL` are reserved placeholders and are not currently read by the code. Never put real credentials or tokens in `.env.example`; local `.env` and Playwright auth state are ignored by Git.

### After pulling dependency updates

After pulling changes to `package-lock.json`, run `npm ci` to reinstall the
locked dependencies. This replaces the local `node_modules` directory. CI also
uses `npm ci`.

The lockfile updates ESLint's indirect `cross-spawn` dependency from 7.0.6 to
7.1.2. The earlier version is affected by
[command injection](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) and
[argument injection](https://github.com/advisories/GHSA-m6qr-m48x-3xhh)
vulnerabilities on Windows when untrusted arguments are passed through
`cmd.exe`. Exploitability in this project has not been established.

After pulling this update, verify your installation with:

```powershell
npm ci
npm ls cross-spawn
npm audit
```

`npm ls` should show version 7.1.0 or later. Team members do not need to run
`npm update cross-spawn` themselves.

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

`playwright.config.ts` defines `api`, `chromium`, `firefox`, `webkit`, `mobile` (Pixel 7), and `mobile-iphone` (iPhone 14) projects, plus a `setup` project for browser authentication. The iPhone project runs smoke tests only. It uses `BASE_URL` as the base URL, defaults to one worker and zero retries, retains traces for failed tests, and configures list/HTML reporters locally plus JUnit on CI.

## Commands

| Command                                                                       | Purpose                                                |
| ----------------------------------------------------------------------------- | ------------------------------------------------------ |
| `npm test`                                                                    | Run all Playwright tests                               |
| `npm run test:stability`                                                      | Reset sandbox and run five full-suite stability passes |
| `npx playwright test tests/api/practice/api.testrun.spec.ts --project=api`    | Run the API order example                              |
| `npx playwright test tests/ui/practice/ui.testrun.spec.ts --project=chromium` | Run the UI checkout example                            |
| `npm run test:ui`                                                             | Open Playwright UI mode                                |
| `npm run test:headed`                                                         | Run tests with a visible browser                       |
| `npm run test:report`                                                         | Open the last HTML report                              |
| `npm run report`                                                              | Generate and open the Allure report                    |
| `npm run lint`                                                                | Run ESLint                                             |
| `npm run format:check`                                                        | Check formatting with Prettier                         |
| `npm run format`                                                              | Format supported files with Prettier                   |
| `npm run typecheck`                                                           | Check TypeScript types                                 |

While developing, run only the relevant test file and project, for example:

```powershell
npx playwright test login.spec.ts --project=api
```

Add `--ui` or `--debug` to inspect a test. The default is one worker and no
retries; use `--workers=2` only when needed. A single-file browser run still
executes its authentication setup unless the test is run without dependencies.
After a failure, open its trace from the HTML report with `npm run test:report`,
or run `npx playwright show-trace "C:\path\to\trace.zip"` with the actual
trace path.

If a page cannot load or a trace shows HTTP 429, stop rerunning tests and wait
for the site's limit to reset. A 429 confirms rate limiting for that request,
but does not by itself prove every failure has the same cause.

The shared demo sandbox can fill with test accounts and return HTTP 409. The
T08 stability runner runs each Playwright project separately and resets the
configured sandbox before each project, so one project cannot fill the sandbox
for the next. It repeats the full project matrix five times by default. Resetting
deletes sandbox data, so use this only with a disposable test sandbox and
coordinate first if the target is shared. In PowerShell, explicitly enable the
reset before running:

```powershell
$env:T08_ALLOW_SANDBOX_RESET = "1"
npm run test:stability
```

The runner defaults to five passes. Set `T08_REPEAT_COUNT` to change the count;
`BASE_URL` selects the target and is read from the environment or `.env`.

The UI practice test creates a simulated order. Set `RUN_MUTATING_TESTS=true` to enable it; otherwise it is skipped. In PowerShell:

```powershell
$env:RUN_MUTATING_TESTS="true"
npx playwright test tests/ui/practice/ui.testrun.spec.ts --project=chromium
```

## Code quality and pull requests

See [contributing guidelines](CONTRIBUTING.md) for coding conventions and pre-PR checks.

Husky's pre-commit hook runs lint and formatting checks. GitHub Actions additionally runs type checking and Playwright tests for pull requests and pushes to `main` and `master`. Branch names must follow `PW_playground_Name`, replacing `Name` with your name, for example `PW_playground_Srdjan`.

The workflow validates branch names, but it does not apply GitHub branch protection by itself. Repository administrators must configure required reviews and status checks in GitHub. See [Branch protection](.github/BRANCH_PROTECTION.md) for the required settings and [the team demo guide](docs/TEAM_DEMO.md) for a framework walkthrough.

## Pull request checks

The Playwright CI workflow runs for every pull request and for pushes to
`main` and `master`, not feature-branch pushes. Its `test` job runs local script
tests, lint, formatting, and TypeScript checks without accessing the demo site.
The separate `live-smoke` job runs after those checks pass. Both jobs use
`ubuntu-24.04` runners and install dependencies using npm's cache.

The workflow installs Chromium and its system dependencies, then runs the
catalog and guest checkout smoke tests on Chromium. The full configured suite,
including cross-browser and mobile tests, runs in regression. The Playwright HTML
report is uploaded as a workflow artifact and retained for 30 days.
The CI smoke run skips the authentication setup and uses empty browser storage;
smoke tests must therefore work without a signed-in session. CI runs without
automatic retries to avoid multiplying requests when the site is unavailable.
Repository administrators can require only the `test` and branch policy checks,
leaving live smoke and visual checks optional. This permits merging without a
passing live-site run; failures remain visible in GitHub Actions.

Visual snapshot baselines are generated by the **Visual baseline** workflow on
`ubuntu-24.04`. It verifies the Chromium snapshot three times with retries
disabled, skips authentication setup using empty browser storage, and uploads
the baseline as the `visual-snapshot-baseline` artifact.
When adding or intentionally updating a visual test, download that artifact
from the pull request's workflow run, extract it into the test's
`*.spec.ts-snapshots/` directory, and commit the snapshot with the test.

Run the smoke tests locally with:

```powershell
npx playwright test --project=chromium --project=firefox --project=webkit --project=mobile --project=mobile-iphone --grep "@smoke"
```

## Accessibility tests

Run the NF-01 axe scans on Chromium with:

```powershell
npx playwright test accessibility.spec.ts --project=chromium
```

The tests scan the catalog, a product, a populated cart, and the guest checkout
details form. They fail on serious or critical violations and attach all axe
violations and incomplete results as JSON to each test in Allure. Incomplete
results need manual review. Automated scans do not replace manual accessibility
testing.

## Regression tests

The regression workflow runs the full configured Playwright suite in four
shards, one at a time, by manual dispatch only (the nightly schedule has been
removed). It does not run on every push to `main`. Each shard runs without retries and stops after its
first failure; the remaining tests in that shard will not run. Individual shard
reports are merged into the `playwright-regression-report` HTML artifact, even
when tests fail. If a shard cannot produce a report, the merge job fails and
any uploaded merged report is incomplete. Tests skipped by their own conditions
remain skipped.

The CI live-smoke job, regression, visual baseline, and manual report runs share
a queue to avoid accessing the site concurrently. Live checks may wait behind a
regression run; the CI `test` job does not use this queue. GitHub permits up to
100 pending runs in the queue; additional runs are canceled. Before testing,
each live test job makes one products API availability request; a response other
than HTTP 200, including HTTP 429, fails the job explicitly. A successful check
does not guarantee later requests will succeed. Other repositories and users can
still access the shared site, so rate limits remain possible.

Login tests reuse a generated account within each Playwright worker. Tests that
exercise registration, account isolation, carts, or orders continue to create
their own data. A new worker or shard creates a separate login account.

## Allure reports

Playwright writes Allure results to `allure-results/` alongside its existing
reports. Install Java 8 or later to use the Allure command-line tool. After a
test run, use `npm run report` to generate and open the report locally.

[View the latest main-branch Allure report](https://serrajkovic-byte.github.io/playwright-playground.com/).
After a Playwright CI push run on `main`, the Publish Allure Report workflow
publishes Chromium smoke results for successful, failed, and timed-out runs. Failed
or incomplete suites are identified in the report title. If CI produces no
results, publication fails and the previous report remains available. Cancelled
and skipped runs are not published. Pull requests from branches in this
repository receive a link to the latest **main** report, not a report for the
pull request itself. Pull requests from forks normally have a read-only token,
so the workflow cannot post the link for them.

Allure trends are retained in the `allure-history` branch (up to 20 runs);
historical report snapshots are not retained. Publications are serialized and
older commits cannot replace newer reports. If a publication fails after it
reserves the history branch, rerun that failed **Publish Allure Report**
workflow to complete it before publishing another run. If it cannot be rerun,
an administrator must inspect the Pages deployment and history branch. Only if
the pending report did not deploy and can be abandoned, run **Recover Allure
Publication** from Actions on the default branch. Enter the pending source run
ID and attempt from `publication.json`, the full current `allure-history` commit
SHA, and confirm the deployment was not published. Recovery restores the last
completed state without deleting history; if the state has changed, it fails
and must be reassessed. Do not recover when deployment may have succeeded:
reconcile the deployed report and history first. The abandoned run will not
appear in the trend. A new successful publication is still needed afterward.

Before deploying, the publication workflow checks for the uploaded Pages
artifact up to 12 times at five-second intervals. The check has a two-minute
step timeout. A timeout or artifact service error fails the publication and may
require the recovery procedure above.

Repository administrators must enable GitHub Pages with **GitHub Actions** as
the source and permit the workflow to write the `allure-history` branch and
deploy to the `github-pages` environment. The URL becomes available after the
first successful deployment. Pages reports and their attachments are publicly
accessible: use only demo data and review results for sensitive information.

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
