import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath, URL } from 'node:url';

import { decision } from './allure-publication.mjs';

const old = { sha: 'a'.repeat(40), id: 1, number: 1, attempt: 1 };
const newer = { sha: 'b'.repeat(40), id: 2, number: 2, attempt: 1 };
const isAncestor = (a, b) => a === old.sha && b === newer.sha;

test('orders commits before run numbers and distinguishes attempts', () => {
  assert.equal(decision(newer, { state: 'completed', run: old }, isAncestor), 'publish');
  assert.equal(
    decision({ ...old, number: 3 }, { state: 'completed', run: newer }, isAncestor),
    'skip',
  );
  assert.equal(decision(old, { state: 'completed', run: old }, isAncestor), 'skip');
  assert.equal(
    decision({ ...old, attempt: 2 }, { state: 'completed', run: old }, isAncestor),
    'publish',
  );
  assert.throws(
    () => decision({ ...old, sha: 'c'.repeat(40) }, { state: 'completed', run: newer }, isAncestor),
    /diverged/,
  );
});

test('an unfinished publication blocks other runs but permits recovery', () => {
  const pending = { state: 'pending', run: old };
  assert.equal(decision(old, pending, isAncestor), 'publish');
  assert.throws(() => decision(newer, pending, isAncestor), /unfinished/);
});

test('reservation and history survive deployment recovery and reject stale runs', () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'allure-publication-test-'));
  const repo = path.join(temp, 'repo');
  const remote = path.join(temp, 'remote.git');
  const script = fileURLToPath(new URL('./allure-publication.mjs', import.meta.url));
  const output = path.join(temp, 'output');
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
  try {
    fs.mkdirSync(repo);
    git('init', '--bare', remote);
    git('init', '-b', 'main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
    git('remote', 'add', 'origin', remote);
    fs.writeFileSync(path.join(repo, 'test.txt'), 'first');
    git('add', 'test.txt');
    git('commit', '-m', 'first');
    const first = git('rev-parse', 'HEAD');
    fs.writeFileSync(path.join(repo, 'test.txt'), 'second');
    git('commit', '-am', 'second');
    const second = git('rev-parse', 'HEAD');
    fs.writeFileSync(output, '');
    const run = (command, sha, id, number, attempt = 1, extra = {}) =>
      spawnSync(process.execPath, [script, command], {
        cwd: repo,
        encoding: 'utf8',
        env: {
          ...process.env,
          GITHUB_OUTPUT: output,
          SOURCE_SHA: sha,
          SOURCE_RUN_ID: String(id),
          SOURCE_RUN_NUMBER: String(number),
          SOURCE_RUN_ATTEMPT: String(attempt),
          ...extra,
        },
      });

    assert.equal(run('reserve', first, 1, 1).status, 0);
    assert.match(fs.readFileSync(output, 'utf8'), /history=false/);
    const initialRecovery = {
      RECOVERY_RUN_ID: '1',
      RECOVERY_RUN_ATTEMPT: '1',
      RECOVERY_HISTORY_SHA: git('rev-parse', 'refs/remotes/origin/allure-history'),
      RECOVERY_CONFIRMED: 'true',
    };
    assert.equal(run('recover', first, 1, 1, 1, initialRecovery).status, 0);
    assert.equal(
      JSON.parse(git('show', 'refs/remotes/origin/allure-history:publication.json')).state,
      'abandoned',
    );
    assert.equal(run('reserve', first, 1, 1).status, 0);
    const blocked = run('reserve', second, 2, 2);
    assert.notEqual(blocked.status, 0);
    assert.match(blocked.stderr, /unfinished/);
    assert.notEqual(run('finish', second, 2, 2).status, 0);
    assert.equal(run('reserve', first, 1, 1).status, 0);
    fs.mkdirSync(path.join(repo, 'allure-report', 'history'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'allure-report', 'history', 'history.json'), '{"test":1}');
    assert.equal(run('finish', first, 1, 1).status, 0);
    assert.equal(
      git('show', 'refs/remotes/origin/allure-history:history/history.json'),
      '{"test":1}',
    );
    fs.writeFileSync(output, '');
    assert.equal(run('reserve', second, 2, 2).status, 0);
    assert.match(fs.readFileSync(output, 'utf8'), /history=true/);
    assert.equal(
      git('show', 'refs/remotes/origin/allure-history:history/history.json'),
      '{"test":1}',
    );
    assert.equal(run('reserve', second, 2, 2).status, 0);
    const pendingSha = git('rev-parse', 'refs/remotes/origin/allure-history');
    const recovery = {
      RECOVERY_RUN_ID: '2',
      RECOVERY_RUN_ATTEMPT: '1',
      RECOVERY_HISTORY_SHA: pendingSha,
      RECOVERY_CONFIRMED: 'true',
    };
    for (const invalid of [
      { RECOVERY_CONFIRMED: 'false' },
      { RECOVERY_RUN_ID: '3' },
      { RECOVERY_RUN_ATTEMPT: '2' },
      { RECOVERY_HISTORY_SHA: '0'.repeat(40) },
    ]) {
      assert.notEqual(run('recover', second, 2, 2, 1, { ...recovery, ...invalid }).status, 0);
      assert.equal(git('rev-parse', 'refs/remotes/origin/allure-history'), pendingSha);
    }
    assert.equal(run('recover', second, 2, 2, 1, recovery).status, 0);
    const restored = JSON.parse(git('show', 'refs/remotes/origin/allure-history:publication.json'));
    assert.equal(restored.state, 'completed');
    assert.equal(restored.run.id, 1);
    assert.equal(
      git('show', 'refs/remotes/origin/allure-history:history/history.json'),
      '{"test":1}',
    );
    assert.equal(run('reserve', second, 2, 2).status, 0);
    assert.equal(run('finish', second, 2, 2).status, 0);
    fs.writeFileSync(output, '');
    assert.equal(run('reserve', first, 3, 3).status, 0);
    assert.equal(fs.readFileSync(output, 'utf8'), 'publish=false\n');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
