import * as allure from 'allure-js-commons';
import { expect, type APIResponse } from '@playwright/test';

type ResponseTimeCheckOptions = {
  /** Status the endpoint must return. A different status fails the check, never the timing. */
  expectedStatus: number;
  thresholdMs?: number;
  soft?: boolean;
};

const DEFAULT_THRESHOLD_MS = 1000;

export async function checkResponseTime(
  request: () => Promise<APIResponse>,
  options: ResponseTimeCheckOptions,
): Promise<APIResponse> {
  const { expectedStatus, thresholdMs = DEFAULT_THRESHOLD_MS, soft = true } = options;

  const start = performance.now();
  const response = await request();
  const responseTime = performance.now() - start;
  const url = response.url();
  const status = response.status();

  // A timing for an unexpected response says nothing about the endpoint, so this is always hard.
  expect(status, `Unexpected status for ${url}; its response time was not evaluated`).toBe(
    expectedStatus,
  );

  await allure.step(`Response time check for ${status} ${url}`, async () => {
    await allure.attachment(
      'Response Details',
      JSON.stringify(
        {
          url,
          status,
          responseTimeMs: responseTime,
          thresholdMs,
          passed: responseTime < thresholdMs,
        },
        null,
        2,
      ),
      'application/json',
    );
  });

  const message = `API response time should be under ${thresholdMs}ms for ${url}`;

  if (soft) {
    expect.soft(responseTime, message).toBeLessThan(thresholdMs);
  } else {
    expect(responseTime, message).toBeLessThan(thresholdMs);
  }

  return response;
}
