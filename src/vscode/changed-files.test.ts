import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { host } from '../../sim/vscode/host.ts';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';

describe('the changed files under a Sub-task, read from the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-changed-files-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  async function subtask(label: string): Promise<RowSnapshot | undefined> {
    host.setWorkspaceFolders([sandbox.workspace]);
    const api = start(host.createContext(), { disk: createNodeDisk(), git });
    await api.statusesRead();
    return findRow((await readView(VIEW, manifest)).rows, label);
  }

  it('gives ACME-101 two changed file rows after the branch, src/late-fee.test.ts and src/late-fee.ts, in that order', async () => {
    const row = await subtask('101 billing-api');
    expect(row?.children.map((child) => [child.contextValue, child.label])).toEqual([
      ['branch', 'ACME-101-late-fee'],
      ['changedFile', 'src/late-fee.test.ts'],
      ['changedFile', 'src/late-fee.ts'],
    ]);
  });

  it('gives each changed file row of ACME-101 an empty description, no tooltip, no arrow, the icon of a file and the address of the file in the worktree', async () => {
    const worktree = sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
    const files = (await subtask('101 billing-api'))?.children.filter((child) => child.contextValue === 'changedFile') ?? [];
    expect(files.map((child) => ({ description: child.description, tooltip: child.tooltip, collapsible: child.collapsible, icon: child.icon, resource: child.resource }))).toEqual(
      ['src/late-fee.test.ts', 'src/late-fee.ts'].map((path) => ({ description: '', tooltip: '', collapsible: 'none', icon: 'file', resource: `file://${worktree}/${path}` })),
    );
  });

  it('gives ACME-101 the same number of changed file rows as the number after ●', async () => {
    const row = await subtask('101 billing-api');
    expect([row?.description, row?.children.filter((child) => child.contextValue === 'changedFile').length]).toEqual(['↓3 ●2', 2]);
  });

  it('gives ACME-202, which has no local change, no changed file row', async () => {
    const row = await subtask('202 shared-types');
    expect(row?.children.map((child) => child.contextValue)).toEqual(['branch']);
  });

  it('gives a third file of ACME-101 that was changed and not staged a third row, like the other two', async () => {
    const readme = join(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'), 'README.md');
    await writeFile(readme, '# edited\n');
    try {
      const row = await subtask('101 billing-api');
      expect(row?.children.filter((child) => child.contextValue === 'changedFile').map((child) => child.label)).toEqual(['README.md', 'src/late-fee.test.ts', 'src/late-fee.ts']);
    } finally {
      await sandbox.git(sandbox.worktree('ACME-100', 'ACME-101', 'billing-api'), 'checkout', '--quiet', '--', 'README.md');
    }
  });
});
