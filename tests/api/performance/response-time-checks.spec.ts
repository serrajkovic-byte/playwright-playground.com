import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { expect, test } from '@playwright/test';
import { checkResponseTime } from '../../../src/utils/response-time-checks';

let server: Server;
let url: string;

test.beforeAll(async () => {
  server = createServer((_request, response) => {
    setTimeout(() => {
      response.writeHead(200);
      response.end('ok');
    }, 75);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
});

test('returns the response when a request meets the threshold', async ({ request }) => {
  const response = await checkResponseTime(() => request.get(url), {
    expectedStatus: 200,
    thresholdMs: 2000,
  });

  expect(response.status()).toBe(200);
});

test('a slow request throws in hard assertion mode', async ({ request }) => {
  await expect(
    checkResponseTime(() => request.get(url), {
      expectedStatus: 200,
      thresholdMs: 25,
      soft: false,
    }),
  ).rejects.toThrow('API response time should be under 25ms');
});

test('an unexpected status fails even when the request is fast', async ({ request }) => {
  await expect(
    checkResponseTime(() => request.get(url), { expectedStatus: 201, thresholdMs: 2000 }),
  ).rejects.toThrow('Unexpected status');
});

test('propagates request errors', async () => {
  await expect(
    checkResponseTime(() => Promise.reject(new Error('request failed')), { expectedStatus: 200 }),
  ).rejects.toThrow('request failed');
});

test('the threshold is exclusive', async ({ request }) => {
  const response = await request.get(url);
  const originalNow = Object.getOwnPropertyDescriptor(performance, 'now');
  let calls = 0;
  Object.defineProperty(performance, 'now', {
    configurable: true,
    value: () => (calls++ === 0 ? 0 : 1000),
  });

  try {
    await expect(
      checkResponseTime(() => Promise.resolve(response), {
        expectedStatus: 200,
        thresholdMs: 1000,
        soft: false,
      }),
    ).rejects.toThrow('API response time should be under 1000ms');
  } finally {
    if (originalNow) {
      Object.defineProperty(performance, 'now', originalNow);
    } else {
      Reflect.deleteProperty(performance, 'now');
    }
  }
});
