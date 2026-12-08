import { setTimeout as delay } from 'node:timers/promises';
import { DefaultArtifactClient } from '@actions/artifact';

export async function waitForPagesArtifact(
  name,
  client = new DefaultArtifactClient(),
  sleep = delay,
) {
  for (let attempt = 1; attempt <= 12; attempt++) {
    const { artifacts } = await client.listArtifacts();
    const matches = artifacts.filter((artifact) => artifact.name === name);
    if (matches.length > 1) {
      throw new Error(`Multiple Pages artifacts named "${name}" were found.`);
    }
    if (matches.length === 1) return;
    if (attempt < 12) await sleep(5_000);
  }
  throw new Error(`Pages artifact "${name}" was not visible after 12 attempts.`);
}
