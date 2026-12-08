# API response-time checks

`checkResponseTime` measures elapsed time around an API request using a monotonic clock.
The measurement includes client and network overhead, and is not server-only processing time.
The callback must make the request; passing an already completed response cannot measure its duration.

```typescript
const response = await checkResponseTime(() => cartApi.getCart(), {
  expectedStatus: 200,
  thresholdMs: 1000,
  soft: true,
});
```

`expectedStatus` is required and is asserted (hard) before the timing is evaluated or
attached, so an unexpected response such as a 401 or 400 can never produce a passing
performance check.

The helper returns the original Playwright response. The default threshold is 1,000 ms,
and the response must take **less than** the threshold. `soft` defaults to `true`:
the test continues after a slow response, but Playwright still marks the test as failed
and CI may fail. Set `soft: false` to stop immediately on a slow response.
Request errors propagate normally.

An Allure step contains a JSON attachment with the URL, status, measured
`responseTimeMs`, `thresholdMs`, and `passed`. Timings are not available if the
request itself fails before returning a response.

Run the local helper tests without contacting the demo site:

```powershell
npx playwright test tests/api/performance/response-time-checks.spec.ts --project=api --no-deps --retries=0
```

To run the NF-05 endpoint tests against the configured site, use:

```powershell
npx playwright test tests/api/performance/response-time-nf05.spec.ts --project=api --no-deps --workers=1 --retries=0
```

That command sends real requests, including fixture setup and cleanup. If the site
returns HTTP 429 or cannot load, inspect the trace and wait for the rate-limit reset
instead of repeatedly rerunning the tests. Do not assume a particular reset interval.
