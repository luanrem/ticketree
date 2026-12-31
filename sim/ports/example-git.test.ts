import { describe, expect, it } from 'vitest';
import type { WorktreeStatus } from '../../src/core/ports.ts';
import { createExampleGit } from './example-git.ts';
import { EXAMPLE_REFERENCES } from './example-references.ts';
import { afterCommit } from './example-worktrees.ts';

describe('the example git, fetching as the sandbox does', () => {
  const git = createExampleGit('/workspace');

  it('fails the fetch of legacy-reports, whose remote is gone, with the first line of the error and the rest of it', async () => {
    const result = await git.fetch('/workspace/legacy-reports');
    if (result.kind !== 'failed') throw new Error('the fetch of legacy-reports should have failed');
    expect(result.detail).toMatch(/^fatal: '.*missing\.git' does not appear to be a git repository$/);
    expect(result.output.split('\n')[0]).toBe(result.detail);
    expect(result.output.split('\n').length).toBeGreaterThan(1);
  });

  it('fetches the other five Reference, and the worktrees', async () => {
    const others = EXAMPLE_REFERENCES.filter(({ name }) => name !== 'legacy-reports');
    expect(others).toHaveLength(5);
    for (const { name } of others) expect(await git.fetch(`/workspace/${name}`), name).toEqual({ kind: 'fetched' });
    expect(await git.fetch('/workspace/z-tickets/ACME-200/ACME-201/web-app')).toEqual({ kind: 'fetched' });
  });

  it('lists the branches of the remote of billing-api as the sandbox has them, with the ones a test pushed, and fails the listing of legacy-reports as its fetch fails', async () => {
    expect(await git.listRemoteBranches('/workspace/billing-api')).toEqual({ kind: 'branches', names: ['main', 'ACME-101-late-fee'] });
    expect(await createExampleGit('/workspace', undefined, { 'billing-api': ['ACME-301-export-csv'] }).listRemoteBranches('/workspace/billing-api')).toEqual({ kind: 'branches', names: ['main', 'ACME-101-late-fee', 'ACME-301-export-csv'] });
    expect(await git.listRemoteBranches('/workspace/legacy-reports')).toMatchObject({ kind: 'failed', output: expect.stringMatching(/does not appear to be a git repository/) as unknown });
  });

  it('unshallows docs-site, the shallow Reference, which then reads shallow false', async () => {
    const example = createExampleGit('/workspace');
    expect(await example.readReference('/workspace/docs-site')).toMatchObject({ kind: 'repo', shallow: true });
    expect(await example.unshallow('/workspace/docs-site')).toEqual({ kind: 'unshallowed' });
    expect(await example.readReference('/workspace/docs-site')).toMatchObject({ kind: 'repo', shallow: false });
  });

  it('fails the Unshallow of legacy-reports as its fetch fails, since its remote is gone', async () => {
    expect(await git.unshallow('/workspace/legacy-reports')).toEqual(await git.fetch('/workspace/legacy-reports'));
  });

  it('previews the conflict of ACME-201 in the two files of the sandbox, and ACME-101 as clean once it is committed', async () => {
    const pair = { commit: '1'.repeat(40), defaultCommit: '2'.repeat(40) };
    expect(await git.previewConflicts('/workspace/z-tickets/ACME-200/ACME-201/web-app', pair)).toEqual({ kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] });
    expect(await git.previewConflicts('/workspace/z-tickets/ACME-100/ACME-101/billing-api', pair)).toEqual({ kind: 'clean' });
  });

  describe('the commits of the worktrees', () => {
    const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
    const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
    const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

    async function read(path: string): Promise<Extract<WorktreeStatus, { kind: 'read' }>> {
      const status = await git.readWorktreeStatus(path);
      if (status.kind !== 'read') throw new Error(status.detail);
      return status;
    }

    it('gives each worktree the commit it is on and the one of origin/main, both whole, and not the same', async () => {
      for (const path of [ACME_101, ACME_201, ACME_202]) {
        const { commit, defaultCommit } = await read(path);
        expect(commit, path).toMatch(/^[0-9a-f]{40}$/);
        expect(defaultCommit, path).toMatch(/^[0-9a-f]{40}$/);
        expect(commit, path).not.toBe(defaultCommit);
      }
    });

    it('gives the three worktrees three different commits, so that what is remembered for one is not taken for another', async () => {
      const commits = await Promise.all([ACME_101, ACME_201, ACME_202].map(async (path) => (await read(path)).commit));
      expect(new Set(commits).size).toBe(3);
    });

    it('gives ACME-101 another commit when it is committed, with nothing local, one more commit not pushed, and the same commit of origin/main', async () => {
      const before = await read(ACME_101);
      const after = afterCommit(before);
      expect(after.commit).not.toBe(before.commit);
      expect(after.commit).toMatch(/^[0-9a-f]{40}$/);
      expect(after).toMatchObject({ defaultCommit: before.defaultCommit, localChanges: [], unpushed: before.unpushed + 1 });
    });

    it('gives another commit also when the one to change starts with the digit that the change uses', async () => {
      const status = { ...(await read(ACME_101)), commit: `f${'0'.repeat(39)}` };
      expect(afterCommit(status).commit).toBe('0'.repeat(40));
    });
  });

  describe('taking away a worktree and its branch', () => {
    const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
    const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';

    it('lists the ignored files of ACME-101 and ACME-201 as the sandbox does, the one Husky generates, and none for ACME-202', async () => {
      expect(await git.listIgnoredFiles(ACME_101)).toEqual({ kind: 'files', paths: ['.husky/_/.gitignore'] });
      expect(await git.listIgnoredFiles(ACME_201)).toEqual({ kind: 'files', paths: ['.husky/_/.gitignore'] });
      expect(await git.listIgnoredFiles('/workspace/z-tickets/ACME-200/ACME-202/shared-types')).toEqual({ kind: 'files', paths: [] });
    });

    it('gives the Reference of billing-api as the clone of the worktree of ACME-101', async () => {
      expect(await git.readCloneFolder(ACME_101)).toEqual({ kind: 'clone', folder: '/workspace/billing-api' });
      expect(await git.readCloneFolder(ACME_201)).toEqual({ kind: 'clone', folder: '/workspace/web-app' });
    });

    it('takes away the worktree of ACME-101, then deletes its branch, which is the same as its remote one', async () => {
      const example = createExampleGit('/workspace');
      expect(await example.removeRegisteredWorktree('/workspace/billing-api', ACME_101)).toEqual({ kind: 'removed' });
      expect(await example.isWorktreeRoot(ACME_101)).toEqual({ root: false });
      expect(await example.listLocalBranches('/workspace/billing-api')).toEqual({ kind: 'branches', names: expect.arrayContaining(['main', 'ACME-101-late-fee']) as unknown });
      expect(await example.deleteBranchIfMerged('/workspace/billing-api', 'ACME-101-late-fee')).toEqual({ kind: 'deleted' });
      expect(await example.listLocalBranches('/workspace/billing-api')).toEqual({ kind: 'branches', names: ['main'] });
    });

    it('takes away the worktree of ACME-201 and refuses to delete its branch as not merged, which stays', async () => {
      const example = createExampleGit('/workspace');
      expect(await example.removeRegisteredWorktree('/workspace/web-app', ACME_201)).toEqual({ kind: 'removed' });
      const result = await example.deleteBranchIfMerged('/workspace/web-app', 'ACME-201-invoice-filters');
      expect(result.kind === 'notMerged' && result.output.split('\n')[0]).toBe("error: the branch 'ACME-201-invoice-filters' is not fully merged");
      const branches = await example.listLocalBranches('/workspace/web-app');
      expect(branches.kind === 'branches' && branches.names).toContain('ACME-201-invoice-filters');
    });
  });
});
