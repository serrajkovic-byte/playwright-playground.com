import * as allure from 'allure-js-commons';
import { expect, type APIResponse } from '@playwright/test';

type ResponseTimeCheckOptions = {
  thresholdMs?: number;
  soft?: boolean;
};

const DEFAULT_THRESHOLD_MS = 1000;

export async function checkResponseTime(
  request: () => Promise<APIResponse>,
  options: ResponseTimeCheckOptions = {},
): Promise<APIResponse> {
  const { thresholdMs = DEFAULT_THRESHOLD_MS, soft = true } = options;

  const start = performance.now();
  const response = await request();
  const responseTime = performance.now() - start;
  const url = response.url();
  const status = response.status();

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
