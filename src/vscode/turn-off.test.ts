import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { buildSandbox } from '../../scripts/sandbox.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { installSlowMergeTree } from '../../scripts/slow-merge-tree.ts';
import { host } from '../../sim/vscode/host.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';

describe('deleting the sandbox after the test, with the real adapters', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('deletes the folder of the sandbox with no error while the preview of a conflict is still writing into the clone', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'ticketree-turn-off-'));
    const sandbox = await buildSandbox(join(folder, 'sandbox'));
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const slow = await installSlowMergeTree(folder, { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' }, 3_000);
    host.setWorkspaceFolders([sandbox.workspace]);
    start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(createNodeGit({ env: slow.env })), clock: createManualClock() });
    await vi.waitFor(() => expect(rm(slow.started)).resolves.toBeUndefined(), { timeout: 60_000, interval: 20 });
    await expect(rm(folder, { recursive: true, force: true })).resolves.toBeUndefined();
  });
});
