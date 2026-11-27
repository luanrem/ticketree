import { describe, expect, it } from 'vitest';
import { createMemoryGit } from './memory-git.ts';

describe('the in-memory git', () => {
  const git = createMemoryGit({
    '/ws/a/billing-api': { kind: 'branch', name: 'ACME-1-work' },
    '/ws/b/web-app/': { kind: 'detachedHead' },
  });

  it('confirms the folders it was given as worktree roots, and no other', async () => {
    expect(await git.isWorktreeRoot('/ws/a/billing-api')).toEqual({ root: true });
    expect(await git.isWorktreeRoot('/ws/b/web-app')).toEqual({ root: true });
    expect(await git.isWorktreeRoot('/ws/a/billing-api/src')).toEqual({ root: false });
    expect(await git.isWorktreeRoot('/ws/a')).toEqual({ root: false });
  });

  it('gives the branch of a worktree it was given, and says it failed for any other folder', async () => {
    expect(await git.currentBranch('/ws/a/billing-api')).toEqual({ kind: 'branch', name: 'ACME-1-work' });
    expect(await git.currentBranch('/ws/b/web-app')).toEqual({ kind: 'detachedHead' });
    expect(await git.currentBranch('/ws/a')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
  });
});
