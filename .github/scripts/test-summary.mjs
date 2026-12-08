import { Buffer } from 'node:buffer';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const RESPONSE_TIME_ATTACHMENT = 'response-time';

function* walkTests(suite, file = suite.file) {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      yield { title: spec.title, file: spec.file ?? file, test };
    }
  }
  for (const child of suite.suites ?? []) {
    yield* walkTests(child, child.file ?? file);
  }
}

function readResponseTimes(test) {
  const times = [];
  for (const result of test.results ?? []) {
    for (const attachment of result.attachments ?? []) {
      if (attachment.name !== RESPONSE_TIME_ATTACHMENT || !attachment.body) continue;
      times.push(JSON.parse(Buffer.from(attachment.body, 'base64').toString('utf8')));
    }
  }
  return times;
}

export function collect(reports) {
  const data = { passed: 0, failed: [], flaky: [], skipped: 0, responseTimes: [] };
  for (const report of reports) {
    for (const suite of report.suites ?? []) {
      for (const { title, file, test } of walkTests(suite)) {
        const name = `${file} › ${title}`;
        if (test.status === 'expected') data.passed += 1;
        else if (test.status === 'skipped') data.skipped += 1;
        else if (test.status === 'flaky') data.flaky.push(name);
        else data.failed.push(name);
        // Helper tests deliberately create slow responses; only NF-05 endpoint tests are reported.
        if (title.includes('NF-05')) {
          for (const time of readResponseTimes(test)) data.responseTimes.push({ name, ...time });
        }
      }
    }
  }
  return data;
}

export function buildSummary(title, data) {
  const total = data.passed + data.failed.length + data.flaky.length + data.skipped;
  const slow = data.responseTimes.filter((time) => !time.passed);
  const failed = data.failed.length > 0 || total === 0;
  const lines = [
    `## ${title}`,
    '',
    failed
      ? `**Conclusion: ❌ failed** — ${total === 0 ? 'no tests were reported' : `${data.failed.length} of ${total} test(s) failed`}.`
      : `**Conclusion: ✅ passed** — ${total} test(s) ran${data.flaky.length ? `, ${data.flaky.length} flaky` : ''}.`,
    '',
    '| Passed | Failed | Flaky | Skipped |',
    '| ---: | ---: | ---: | ---: |',
    `| ${data.passed} | ${data.failed.length} | ${data.flaky.length} | ${data.skipped} |`,
    '',
  ];

  if (data.failed.length) {
    lines.push('### Failed tests', '', ...data.failed.map((name) => `- ${name}`), '');
  }

  lines.push('### Flaky tests', '');
  lines.push(
    data.flaky.length
      ? data.flaky.map((name) => `- ⚠️ ${name} (passed only after a retry)`).join('\n')
      : 'None detected.',
    '',
  );

  if (data.responseTimes.length) {
    lines.push(
      '### API response times (NF-05)',
      '',
      slow.length
        ? `❌ ${slow.length} of ${data.responseTimes.length} endpoint(s) exceeded their threshold.`
        : `✅ All ${data.responseTimes.length} endpoint(s) responded within their threshold.`,
      '',
      '| Endpoint | Status | Time (ms) | Threshold (ms) | Result |',
      '| --- | ---: | ---: | ---: | :---: |',
      ...data.responseTimes.map(
        (time) =>
          `| ${time.url} | ${time.status} | ${Math.round(time.responseTimeMs)} | ${time.thresholdMs} | ${time.passed ? '✅' : '❌'} |`,
      ),
      '',
    );
  }

  return `${lines.join('\n')}\n`;
}

function main() {
  const [dir, title = 'Test summary'] = process.argv.slice(2);
  const reports = existsSync(dir)
    ? readdirSync(dir)
        .filter((file) => file.endsWith('.json'))
        .map((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')))
    : [];
  const summary = buildSummary(title, collect(reports));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  else process.stdout.write(summary);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main();
