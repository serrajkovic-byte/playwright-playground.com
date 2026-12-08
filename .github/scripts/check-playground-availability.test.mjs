import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import process from 'node:process';
import { test } from 'node:test';

async function checkResponse(status, headers = {}) {
  let requests = 0;
  const server = createServer((request, response) => {
    requests += 1;
    assert.equal(request.url, '/api/shop/products');
    response.writeHead(status, headers);
    response.end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const { port } = server.address();
    const child = spawn(process.execPath, ['.github/scripts/check-playground-availability.mjs'], {
      env: { ...process.env, BASE_URL: `http://127.0.0.1:${port}` },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.stderr.on('data', (data) => (output += data));
    const [exitCode] = await once(child, 'close');
    return { exitCode, output, requests };
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test('accepts a successful products response', async () => {
  const result = await checkResponse(200);
  assert.equal(result.exitCode, 0);
  assert.equal(result.requests, 1);
});

test('reports rate limiting without retrying', async () => {
  const result = await checkResponse(429, { 'Retry-After': '60' });
  assert.equal(result.exitCode, 1);
  assert.equal(result.requests, 1);
  assert.match(result.output, /HTTP 429/);
  assert.match(result.output, /Retry-After: 60/);
});

test('fails explicitly for other unsuccessful responses', async () => {
  const result = await checkResponse(503);
  assert.equal(result.exitCode, 1);
  assert.equal(result.requests, 1);
  assert.match(result.output, /HTTP 503/);
});

test('rejects an unexpected successful status', async () => {
  const result = await checkResponse(204);
  assert.equal(result.exitCode, 1);
  assert.equal(result.requests, 1);
  assert.match(result.output, /HTTP 204/);
});
