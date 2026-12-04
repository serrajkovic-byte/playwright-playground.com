import { spawnSync } from 'node:child_process';
import console from 'node:console';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ref = 'refs/remotes/origin/allure-history';
const remoteRef = 'refs/heads/allure-history';

function git(args, options = {}) {
  const result = spawnSync('git', args, {
    encoding: 'utf8',
    env: options.env || process.env,
    input: options.input,
  });
  if (result.error) throw result.error;
  if (result.status !== 0 && !options.allowedStatuses?.includes(result.status)) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
  }
  return result;
}

function sourceRun(env) {
  const run = {
    sha: env.SOURCE_SHA,
    id: Number(env.SOURCE_RUN_ID),
    number: Number(env.SOURCE_RUN_NUMBER),
    attempt: Number(env.SOURCE_RUN_ATTEMPT),
  };
  if (
    !/^[0-9a-f]{40}$/i.test(run.sha || '') ||
    ![run.id, run.number, run.attempt].every((value) => Number.isSafeInteger(value) && value > 0)
  ) {
    throw new Error('Invalid source workflow run identity.');
  }
  return run;
}

function sameRun(a, b) {
  return a.sha === b.sha && a.id === b.id && a.number === b.number && a.attempt === b.attempt;
}

function decision(current, previous, isAncestor) {
  if (!previous) return 'publish';
  if (previous.state === 'pending') {
    if (sameRun(current, previous.run)) return 'publish';
    throw new Error(
      `Publication for run ${previous.run.id}, attempt ${previous.run.attempt} is unfinished. Rerun its Publish Allure Report workflow before publishing another run.`,
    );
  }
  if (current.sha === previous.run.sha) {
    if (current.number < previous.run.number) return 'skip';
    if (current.number === previous.run.number && current.attempt <= previous.run.attempt) {
      return 'skip';
    }
    return 'publish';
  }
  if (isAncestor(current.sha, previous.run.sha)) return 'skip';
  if (isAncestor(previous.run.sha, current.sha)) return 'publish';
  throw new Error(
    'Published and incoming commits have diverged; resolve publication order manually.',
  );
}

function isAncestor(older, newer) {
  return git(['merge-base', '--is-ancestor', older, newer], { allowedStatuses: [1] }).status === 0;
}

function fetchHistory() {
  const result = git(['ls-remote', '--exit-code', '--heads', 'origin', remoteRef], {
    allowedStatuses: [2],
  });
  if (result.status === 2) return false;
  git(['fetch', '--no-tags', 'origin', `+${remoteRef}:${ref}`]);
  return true;
}

function readState() {
  const text = git(['show', `${ref}:publication.json`]).stdout;
  const state = JSON.parse(text);
  if (
    !state ||
    !['pending', 'completed'].includes(state.state) ||
    typeof state.hasHistory !== 'boolean' ||
    (state.state === 'completed' && !state.hasHistory) ||
    !state.run ||
    !/^[0-9a-f]{40}$/i.test(state.run.sha || '') ||
    ![state.run.id, state.run.number, state.run.attempt].every(
      (value) => Number.isSafeInteger(value) && value > 0,
    )
  ) {
    throw new Error('The saved Allure publication state is invalid.');
  }
  if (state.hasHistory) git(['cat-file', '-e', `${ref}:history`]);
  return state;
}

function writeState(state, historyExists, includeHistory) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'allure-publication-'));
  const env = { ...process.env, GIT_INDEX_FILE: path.join(temp, 'index') };
  try {
    git(['read-tree', historyExists && !includeHistory ? ref : '--empty'], { env });
    const addBlob = (name, input) => {
      const blob = git(['hash-object', '-w', '--stdin'], { env, input }).stdout.trim();
      git(['update-index', '--add', '--cacheinfo', `100644,${blob},${name}`], { env });
    };
    addBlob('publication.json', JSON.stringify(state));
    if (includeHistory) {
      const historyDir = path.resolve('allure-report', 'history');
      if (!fs.statSync(historyDir).isDirectory()) throw new Error('Allure history is missing.');
      const addDirectory = (directory, prefix) => {
        for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
          const file = path.join(directory, entry.name);
          const name = `${prefix}/${entry.name}`;
          if (entry.isDirectory()) addDirectory(file, name);
          else if (entry.isFile()) addBlob(name, fs.readFileSync(file));
          else throw new Error(`Unexpected history entry: ${file}`);
        }
      };
      addDirectory(historyDir, 'history');
    }
    const tree = git(['write-tree'], { env }).stdout.trim();
    const args = [
      '-c',
      'user.name=github-actions[bot]',
      '-c',
      'user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'commit-tree',
      tree,
    ];
    if (historyExists) args.push('-p', ref);
    args.push(
      '-m',
      `${state.state === 'pending' ? 'Reserve' : 'Save'} Allure publication for run ${state.run.id}`,
      '-m',
      'Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>',
    );
    const commit = git(args, { env }).stdout.trim();
    git(['push', 'origin', `${commit}:${remoteRef}`], { env });
    git(['update-ref', ref, commit], { env });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function main(command) {
  const run = sourceRun(process.env);
  const historyExists = fetchHistory();
  const previous = historyExists ? readState() : null;
  if (command === 'reserve') {
    if (decision(run, previous, isAncestor) === 'skip') {
      console.log('A newer or identical report has already been published.');
      fs.appendFileSync(process.env.GITHUB_OUTPUT, 'publish=false\n');
      return;
    }
    const hasHistory = previous?.hasHistory || false;
    writeState({ state: 'pending', run, hasHistory }, historyExists, false);
    fs.appendFileSync(process.env.GITHUB_OUTPUT, `publish=true\nhistory=${hasHistory}\n`);
  } else if (command === 'finish') {
    if (!previous || previous.state !== 'pending' || !sameRun(run, previous.run)) {
      throw new Error('The current run does not own the Allure publication reservation.');
    }
    writeState({ state: 'completed', run, hasHistory: true }, true, true);
  } else {
    throw new Error(`Unknown publication command: ${command}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2]);
}

export { decision };
