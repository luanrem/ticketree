import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { buildSandbox } from '../../scripts/sandbox.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { installSlowMergeTree } from '../../scripts/slow-merge-tree.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import type { GitPort } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

/** The example `git`, whose first reading of a branch waits until the test lets it go; every call to it is written down. */
function holdingFirstBranch(): { git: GitPort; calls: string[]; held: () => boolean; letGo: () => void } {
  const inner = createExampleGit('/workspace');
  const calls: string[] = [];
  let letGo: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => (letGo = resolve));
  let holding = false;
  const git = new Proxy(inner, {
    get(target, name, receiver) {
      const value: unknown = Reflect.get(target, name, receiver);
      if (typeof value !== 'function') return value;
      return async (...args: unknown[]) => {
        calls.push(String(name));
        if (name === 'currentBranch' && !holding) {
          holding = true;
          await gate;
        }
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
  return { git, calls, held: () => holding, letGo: () => letGo?.() };
}

/** Whether the promise has settled, after everything already queued has run. */
async function hasSettled(promise: Promise<unknown>): Promise<boolean> {
  let settled = false;
  void promise.then(
    () => (settled = true),
    () => (settled = true),
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
  return settled;
}

describe('turning the extension off, with the example data', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    host.setWorkspaceFolders(['/workspace']);
  });

  it('asks nothing more of git after it is turned off, even to go on with a reading that was running', async () => {
    const holding = holdingFirstBranch();
    const context = host.createContext();
    start(context, { disk: createExampleDisk('/workspace'), git: holding.git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.waitFor(() => expect(holding.held()).toBe(true));
    for (const subscription of context.subscriptions) subscription.dispose();
    const before = holding.calls.length;
    holding.letGo();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(holding.calls.slice(before)).toEqual([]);
  });

  it('waits for the work it left running when it was turned off, and no longer once that work answered', async () => {
    const holding = holdingFirstBranch();
    const context = host.createContext();
    const api = start(context, { disk: createExampleDisk('/workspace'), git: holding.git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.waitFor(() => expect(holding.held()).toBe(true));
    for (const subscription of context.subscriptions) subscription.dispose();
    const finished = api.workFinished();
    expect(await hasSettled(finished)).toBe(false);
    holding.letGo();
    expect(await hasSettled(finished)).toBe(true);
  });
});

describe('deleting the sandbox after the test, with the real adapters', () => {
  const turnedOn = createTurnedOn();
  let folder: string | undefined;

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  // Runs even when the test failed halfway; turning off again does nothing, and the folder may already be gone.
  afterEach(async () => {
    await turnedOn.turnOff();
    if (folder !== undefined) await rm(folder, { recursive: true, force: true });
    folder = undefined;
  });

  it('deletes the folder of the sandbox with no error when the extension is turned off while the preview of a conflict still writes into the clone', async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-turn-off-'));
    const sandbox = await buildSandbox(join(folder, 'sandbox'));
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const slow = await installSlowMergeTree(folder, { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' }, 3_000);
    host.setWorkspaceFolders([sandbox.workspace]);
    turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(createNodeGit({ env: slow.env })), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await vi.waitFor(() => expect(rm(slow.started)).resolves.toBeUndefined(), { timeout: 30_000, interval: 20 });
    await turnedOn.turnOff();
    await expect(rm(folder, { recursive: true, force: true })).resolves.toBeUndefined();
  });
});
