# Using Response Time Checks in Tests

## Overview

The `response-time-checks` utility provides a simple way to monitor and assert API response times with Allure reporting.

## Basic Usage

### Simple Response Time Check

```typescript
import { checkResponseTime } from '../utils/response-time-checks';

test('API endpoint responds quickly', async ({ request }) => {
  const response = await request.get('/api/endpoint');

  await checkResponseTime(response, {
    thresholdMs: 1000, // 1 second threshold
    soft: true, // Don't fail the test, just report
  });

  expect(response.status()).toBe(200);
});
```

### Multiple Endpoints

```typescript
import { checkMultipleResponseTimes } from '../utils/response-time-checks';

test('all endpoints are performant', async ({ cartApi, shopApi }) => {
  const cartResponse = await cartApi.getCart();
  const productResponse = await shopApi.getProductBySlug('compact-hd-tv');

  const timings = await checkMultipleResponseTimes([cartResponse, productResponse], {
    thresholdMs: 1000,
    soft: true,
  });

  // timings is a Map<url, responseTime>
  timings.forEach((time, url) => {
    console.log(`${url}: ${time}ms`);
  });
});
```

## Options

### `thresholdMs`

- **Type**: `number`
- **Default**: `1000`
- **Description**: The maximum acceptable response time in milliseconds

### `soft`

- **Type**: `boolean`
- **Default**: `true`
- **Description**:
  - `true`: Use soft assertions (test continues on failure, still marked as failed)
  - `false`: Use hard assertions (test stops immediately on failure)

## Return Value

Both functions return the response time in milliseconds:

```typescript
const responseTime = await checkResponseTime(response, { thresholdMs: 1000 });
console.log(`Response took ${responseTime}ms`);
```

## Allure Report Output

Each call to `checkResponseTime()` creates:

1. **Allure Step**: Shows up in test report with step name
   - "Response time check for [STATUS] [URL]"

2. **JSON Attachment**: Contains detailed metrics
   ```json
   {
     "url": "https://api.example.com/cart",
     "status": 200,
     "responseTimeMs": 245,
     "thresholdMs": 1000,
     "passed": true
   }
   ```

## Soft Assertions Explained

Soft assertions are perfect for performance tests because they:

✅ **Allow multiple checks**: All checks run even if one fails  
✅ **Don't block deployment**: Test marked as failed but doesn't stop other tests  
✅ **Catch trends**: Can track performance degradation over time  
✅ **Non-disruptive**: Won't cause flaky test failures

Example with multiple soft assertions:

```typescript
test('all endpoints respond quickly', async ({ cartApi, shopApi }) => {
  // First check fails
  await checkResponseTime(cartApi.getCart(), { soft: true });

  // But second check still runs
  await checkResponseTime(shopApi.getProductBySlug('tv'), { soft: true });

  // Test marked as failed if ANY soft assertion failed
  expect(response.status()).toBe(200); // This hard assertion would stop execution
});
```

## Practical Examples

### NF-05 Test Pattern

```typescript
const ALLURE = { epic: 'Non-functional', feature: 'API Response Time' };
const RESPONSE_TIME_THRESHOLD_MS = 1000;

test('NF-05-01: Cart endpoint responds within 1s', async ({ cartApi }) => {
  await setAllureLabels({ ...ALLURE, severity: Severity.NORMAL });

  const response = await cartApi.getCart();

  await checkResponseTime(response, {
    thresholdMs: RESPONSE_TIME_THRESHOLD_MS,
    soft: true,
  });

  expect(response.status()).toBe(200);
});
```

### Scenario with Different Thresholds

```typescript
test('endpoints meet their performance targets', async ({ cartApi }) => {
  // Cart operations: 500ms threshold
  await checkResponseTime(cartApi.getCart(), {
    thresholdMs: 500,
    soft: true,
  });

  // Search operations: 1000ms threshold
  await checkResponseTime(shopApi.getProducts('TV'), {
    thresholdMs: 1000,
    soft: true,
  });
});
```

## Integration with CI/CD

Since soft assertions don't fail the build:

- Tests run to completion
- All metrics are collected and visible in Allure
- Teams can identify performance issues without blocking merges
- Performance improvements can be tracked over time

## Viewing Results

1. **In Terminal**: Tests marked as "passed" or "failed" based on soft assertions
2. **In Allure Report**:
   - View response time steps within each test
   - Examine JSON attachments for detailed metrics
   - Filter by "Non-functional" epic to see all performance tests

```bash
# Generate HTML report
npm run test -- --grep "NF-05"
npm run report
```

## Future Enhancements

The utility is designed to support:

- Network interception for actual timing measurement
- Per-endpoint threshold configuration
- Performance trending and alerts
- Comparison with baseline metrics
