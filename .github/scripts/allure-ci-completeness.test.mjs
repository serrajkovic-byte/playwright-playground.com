import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const workflow = await readFile('.github/workflows/allure-pages.yml', 'utf8');
const script = workflow.match(
  / {12}const jobs = await github\.paginate[\s\S]*? {12}core\.setOutput\('complete', String\(complete\)\);/,
)?.[0];
assert.ok(script, 'Allure completeness script was not found');
const check = runInNewContext(`(async (github, context, core) => { ${script} })`);

async function completeness(jobs) {
  let output;
  await check(
    {
      paginate: async () => jobs,
      rest: { actions: { listJobsForWorkflowRunAttempt: {} } },
    },
    { repo: {}, payload: { workflow_run: { id: 1, run_attempt: 1 } } },
    { setOutput: (_name, value) => (output = value) },
  );
  return output;
}

const success = (name) => ({ name, conclusion: 'success' });

test('uses the live smoke job for current runs', async () => {
  assert.equal(
    await completeness([{ name: 'live-smoke', steps: [success('Run Chromium smoke tests')] }]),
    'true',
  );
});

test('does not mark a failed live job complete using another job', async () => {
  assert.equal(
    await completeness([
      { name: 'test', steps: [success('Run Chromium smoke tests')] },
      { name: 'live-smoke', steps: [] },
    ]),
    'false',
  );
});

test('recognizes successful historical CI jobs', async () => {
  assert.equal(
    await completeness([
      {
        name: 'test',
        steps: [
          success('Run full suite excluding smoke tests'),
          success('Run smoke tests across desktop and mobile'),
        ],
      },
    ]),
    'true',
  );
  assert.equal(
    await completeness([{ name: 'test', steps: [success('Run Chromium smoke tests')] }]),
    'true',
  );
});

test('treats missing or incomplete jobs as incomplete', async () => {
  assert.equal(await completeness([]), 'false');
  assert.equal(
    await completeness([
      { name: 'test', steps: [success('Run full suite excluding smoke tests')] },
    ]),
    'false',
  );
});
