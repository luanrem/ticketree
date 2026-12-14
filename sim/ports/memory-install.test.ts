import { describe, expect, it } from 'vitest';
import type { WorktreeStatus } from '../../src/core/ports.ts';
import { EXAMPLE_WORKTREES } from './example-worktrees.ts';
import { createExampleGit } from './example-git.ts';
import { createMemoryInstall } from './memory-install.ts';

const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

/** The example worktrees, with the generated folder of the hooks taken out of ACME-101. */
const withoutGenerated = EXAMPLE_WORKTREES.map((worktree) =>
  worktree.path.endsWith('ACME-101/billing-api') && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, huskyGenerated: false } } : worktree,
);

const hooksOf = (status: WorktreeStatus): unknown => status.kind === 'read' && [status.huskyGenerated, status.hooksPath];

describe('the in-memory install', () => {
  it('keeps each run asked, and installs by default', async () => {
    const install = createMemoryInstall();
    expect(await install.run(ACME_101, 'yarn install --frozen-lockfile', () => undefined)).toEqual({ kind: 'installed' });
    expect(install.runs).toEqual([{ folder: ACME_101, command: 'yarn install --frozen-lockfile' }]);
  });

  it('writes the lines it is given, in order', async () => {
    const lines: string[] = [];
    await createMemoryInstall(undefined, { lines: ['yarn install v1.22.22', 'Done in 3.21s.'] }).run(ACME_101, 'yarn install --frozen-lockfile', (line) => lines.push(line));
    expect(lines).toEqual(['yarn install v1.22.22', 'Done in 3.21s.']);
  });

  it('installs the hooks of Husky in the worktree of the git in memory when it works, as an install with Husky does', async () => {
    const git = createExampleGit('/workspace', withoutGenerated);
    expect(hooksOf(await git.readWorktreeStatus(ACME_101))).toEqual([false, '.husky/_']);
    await createMemoryInstall(git).run(ACME_101, 'yarn install --frozen-lockfile', () => undefined);
    expect(hooksOf(await git.readWorktreeStatus(ACME_101))).toEqual([true, '.husky/_']);
  });

  it('installs no hooks in a repo with no hooks of Husky', async () => {
    const git = createExampleGit('/workspace');
    const before = await git.readWorktreeStatus(ACME_202);
    await createMemoryInstall(git).run(ACME_202, 'pnpm install --frozen-lockfile', () => undefined);
    expect(await git.readWorktreeStatus(ACME_202)).toEqual(before);
  });

  it('gives the result it is told and changes nothing when it fails', async () => {
    const git = createExampleGit('/workspace', withoutGenerated);
    const install = createMemoryInstall(git, { result: { kind: 'failed', code: 1 } });
    expect(await install.run(ACME_101, 'yarn install --frozen-lockfile', () => undefined)).toEqual({ kind: 'failed', code: 1 });
    expect(hooksOf(await git.readWorktreeStatus(ACME_101))).toEqual([false, '.husky/_']);
  });

  it('holds each run until it is released, after writing its lines', async () => {
    const lines: string[] = [];
    const install = createMemoryInstall(undefined, { lines: ['first'] });
    install.hold();
    let ended = false;
    const run = install.run(ACME_101, 'yarn install --frozen-lockfile', (line) => lines.push(line)).then((result) => ((ended = true), result));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect([lines, ended]).toEqual([['first'], false]);
    install.release();
    expect(await run).toEqual({ kind: 'installed' });
  });
});
