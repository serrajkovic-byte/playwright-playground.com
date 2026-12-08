/* global console, fetch, process, URL */

import 'dotenv/config';
import { spawn } from 'node:child_process';

const baseUrl = process.env.BASE_URL || 'https://playwright-playground.com';
const runCount = Number(process.env.T08_REPEAT_COUNT || 5);
const projects = ['api', 'chromium', 'firefox', 'webkit', 'mobile', 'mobile-iphone'];

if (process.env.T08_ALLOW_SANDBOX_RESET !== '1') {
  console.error(
    'This command resets the test sandbox before every pass. Set T08_ALLOW_SANDBOX_RESET=1 to confirm.',
  );
  process.exitCode = 1;
} else if (!Number.isInteger(runCount) || runCount < 1) {
  console.error('T08_REPEAT_COUNT must be a positive integer.');
  process.exitCode = 1;
} else {
  runStabilityPasses().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}

async function resetSandbox(passNumber, project) {
  const resetUrl = new URL('/api/reset', baseUrl);
  console.log(`\nResetting sandbox before pass ${passNumber}/${runCount}, project ${project}`);

  const response = await fetch(resetUrl, { method: 'POST' });
  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(
      `Sandbox reset failed (${response.status} ${response.statusText}): ${responseText}`,
    );
  }

  if (responseText) {
    console.log(responseText);
  }
}

function runPlaywright(project) {
  return new Promise((resolve, reject) => {
    const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    const child = spawn(command, ['test', '--', `--project=${project}`], {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });

    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(
        new Error(`Playwright failed (exit code ${code ?? 'none'}, signal ${signal ?? 'none'}).`),
      );
    });
  });
}

async function runStabilityPasses() {
  for (let passNumber = 1; passNumber <= runCount; passNumber += 1) {
    for (const project of projects) {
      await resetSandbox(passNumber, project);
      console.log(`Running ${project} project, pass ${passNumber}/${runCount}`);
      await runPlaywright(project);
    }
  }

  console.log(`\nAll projects passed in all ${runCount} stability passes.`);
}
