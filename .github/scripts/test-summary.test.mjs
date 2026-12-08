import { Buffer } from 'node:buffer';
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildSummary, collect } from './test-summary.mjs';

const attachment = (details) => ({
  name: 'response-time',
  body: Buffer.from(JSON.stringify(details)).toString('base64'),
});

const report = {
  suites: [
    {
      file: 'a.spec.ts',
      specs: [
        {
          title: 'NF-05-01: fast',
          tests: [
            {
              status: 'expected',
              results: [
                {
                  attachments: [
                    attachment({
                      url: 'https://x/api/cart',
                      status: 200,
                      responseTimeMs: 120.4,
                      thresholdMs: 1000,
                      passed: true,
                    }),
                  ],
                },
              ],
            },
          ],
        },
        { title: 'unstable', tests: [{ status: 'flaky', results: [] }] },
        { title: 'broken', tests: [{ status: 'unexpected', results: [] }] },
      ],
      suites: [{ specs: [{ title: 'nested', tests: [{ status: 'expected', results: [] }] }] }],
    },
  ],
};

test('collects statuses, flaky tests and response times', () => {
  const data = collect([report]);

  assert.equal(data.passed, 2);
  assert.deepEqual(data.failed, ['a.spec.ts › broken']);
  assert.deepEqual(data.flaky, ['a.spec.ts › unstable']);
  assert.equal(data.responseTimes[0].status, 200);
});

test('summary states a failed conclusion and lists flaky tests and timings', () => {
  const summary = buildSummary('API', collect([report]));

  assert.match(summary, /Conclusion: ❌ failed/);
  assert.match(summary, /⚠️ a\.spec\.ts › unstable/);
  assert.match(summary, /\| https:\/\/x\/api\/cart \| 200 \| 120 \| 1000 \| ✅ \|/);
});

test('summary fails when no tests were reported', () => {
  assert.match(buildSummary('API', collect([])), /no tests were reported/);
});
