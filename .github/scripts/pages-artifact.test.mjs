import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createServer } from 'node:http';
import process from 'node:process';
import test from 'node:test';
import { waitForPagesArtifact } from './pages-artifact.mjs';

test('waits for the matching artifact to become visible', async () => {
  let calls = 0;
  let waits = 0;
  const client = {
    listArtifacts: async () => ({
      artifacts: ++calls === 3 ? [{ name: 'github-pages-2' }] : [{ name: 'other' }],
    }),
  };
  await waitForPagesArtifact('github-pages-2', client, async () => {
    waits++;
  });
  assert.equal(calls, 3);
  assert.equal(waits, 2);
});

test('fails after a bounded wait when the artifact is missing', async () => {
  let calls = 0;
  const waits = [];
  await assert.rejects(
    waitForPagesArtifact(
      'github-pages-2',
      { listArtifacts: async () => (calls++, { artifacts: [] }) },
      async (milliseconds) => {
        waits.push(milliseconds);
      },
    ),
    /not visible after 12 attempts/,
  );
  assert.equal(calls, 12);
  assert.deepEqual(waits, Array(11).fill(5_000));
});

test('surfaces artifact lookup failures without retrying deployment', async () => {
  const failure = new Error('Artifact service unavailable');
  await assert.rejects(
    waitForPagesArtifact('github-pages-2', {
      listArtifacts: async () => {
        throw failure;
      },
    }),
    failure,
  );
});

test('rejects duplicate matching artifacts', async () => {
  await assert.rejects(
    waitForPagesArtifact('github-pages-2', {
      listArtifacts: async () => ({
        artifacts: [{ name: 'github-pages-2' }, { name: 'github-pages-2' }],
      }),
    }),
    /Multiple Pages artifacts/,
  );
});

test('queries the current workflow artifact service', async () => {
  const requests = [];
  const server = createServer((request, response) => {
    requests.push(request.url);
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ artifacts: [{ name: 'github-pages-2', databaseId: '1' }] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const previousUrl = process.env.ACTIONS_RESULTS_URL;
  const previousToken = process.env.ACTIONS_RUNTIME_TOKEN;
  try {
    process.env.ACTIONS_RESULTS_URL = `http://127.0.0.1:${server.address().port}`;
    const claims = Buffer.from(JSON.stringify({ scp: 'Actions.Results:run:job' })).toString(
      'base64url',
    );
    process.env.ACTIONS_RUNTIME_TOKEN = `e30.${claims}.signature`;
    await waitForPagesArtifact('github-pages-2');
    assert.deepEqual(requests, [
      '/twirp/github.actions.results.api.v1.ArtifactService/ListArtifacts',
    ]);
  } finally {
    if (previousUrl === undefined) delete process.env.ACTIONS_RESULTS_URL;
    else process.env.ACTIONS_RESULTS_URL = previousUrl;
    if (previousToken === undefined) delete process.env.ACTIONS_RUNTIME_TOKEN;
    else process.env.ACTIONS_RUNTIME_TOKEN = previousToken;
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
