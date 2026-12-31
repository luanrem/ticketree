import { describe, expect, it } from 'vitest';
import type { ConflictPreviewResult, FetchResult, ReferenceReading, WorktreeStatus } from '../../src/core/ports.ts';
import { changedFiles } from './changed-files.ts';
import { EXAMPLE_NOW } from './manual-clock.ts';
import { createMemoryGit } from './memory-git.ts';

const EXAMPLE_CLONE: ReferenceReading = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };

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

  it('confirms a Reference that is a clone as a worktree root, and not one that is no repo', async () => {
    const withClones = createMemoryGit({}, { '/ws/billing-api': EXAMPLE_CLONE, '/ws/notes': { kind: 'notARepo' } });
    expect(await withClones.isWorktreeRoot('/ws/billing-api')).toEqual({ root: true });
    expect(await withClones.isWorktreeRoot('/ws/notes')).toEqual({ root: false });
  });

  it('gives the branch of a worktree it was given, and says it failed for any other folder', async () => {
    expect(await git.currentBranch('/ws/a/billing-api')).toEqual({ kind: 'branch', name: 'ACME-1-work' });
    expect(await git.currentBranch('/ws/b/web-app')).toEqual({ kind: 'detachedHead' });
    expect(await git.currentBranch('/ws/a')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
  });

  describe('the Reference', () => {
    const billing: ReferenceReading = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };
    const reading = createMemoryGit({}, { '/ws/billing-api/': billing });

    it('gives what it was given for a folder, with or without a slash at the end', async () => {
      expect(await reading.readReference('/ws/billing-api')).toEqual(billing);
      expect(await reading.readReference('/ws/billing-api/')).toEqual(billing);
    });

    it('says a folder it was not given is not a repo, and so is a folder inside one', async () => {
      expect(await reading.readReference('/ws/web-app')).toEqual({ kind: 'notARepo' });
      expect(await reading.readReference('/ws/billing-api/src')).toEqual({ kind: 'notARepo' });
    });

    it('gives a reading that failed, and a clone with no default branch or with local changes, as they were given', async () => {
      const failed: ReferenceReading = { kind: 'failed', detail: 'fatal: broken' };
      const unknown: ReferenceReading = { ...billing, kind: 'repo', defaultBranch: undefined };
      const changed: ReferenceReading = { ...billing, kind: 'repo', localChanges: true };
      const git = createMemoryGit({}, { '/ws/a': failed, '/ws/b': unknown, '/ws/c': changed });
      expect([await git.readReference('/ws/a'), await git.readReference('/ws/b'), await git.readReference('/ws/c')]).toEqual([failed, unknown, changed]);
    });

    it('has no Reference when it is given none', async () => {
      expect(await createMemoryGit({}).readReference('/ws/billing-api')).toEqual({ kind: 'notARepo' });
    });
  });

  describe('the status of a worktree', () => {
    const given: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-1-work' },
      defaultBranch: 'main',
      commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
      behindDefault: 3,
      behindRemote: 0,
      unpushed: 0,
      localOnly: false,
      localChanges: changedFiles(2),
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };

    it('gives what it was given for a worktree', async () => {
      const git = createMemoryGit({ '/ws/a/billing-api': { kind: 'branch', name: 'ACME-1-work' } }, {}, { '/ws/a/billing-api/': given });
      expect(await git.readWorktreeStatus('/ws/a/billing-api')).toEqual(given);
    });

    it('says a worktree it was given no status for is level with everything, on its branch', async () => {
      const status = await createMemoryGit({ '/ws/a/billing-api': { kind: 'branch', name: 'ACME-1-work' } }).readWorktreeStatus('/ws/a/billing-api');
      expect(status).toEqual({
        ...given,
        commit: expect.stringMatching(/^[0-9a-f]{40}$/) as string,
        defaultCommit: expect.stringMatching(/^[0-9a-f]{40}$/) as string,
        behindDefault: 0,
        localChanges: [],
      });
      // Level with the default branch is on the commit of the default branch.
      expect(status).toMatchObject({ commit: (status as { defaultCommit: string }).defaultCommit });
    });

    it('says a worktree with no branch is level with everything and on no branch', async () => {
      expect(await createMemoryGit({ '/ws/a/billing-api': { kind: 'detachedHead' } }).readWorktreeStatus('/ws/a/billing-api')).toMatchObject({ kind: 'read', branch: { kind: 'detachedHead' } });
    });

    it('says it failed, with the same detail, for a worktree whose branch git cannot read', async () => {
      expect(await createMemoryGit({ '/ws/a': { kind: 'failed', detail: 'fatal: bad object HEAD' } }).readWorktreeStatus('/ws/a')).toEqual({ kind: 'failed', detail: 'fatal: bad object HEAD' });
    });

    it('says it failed for a folder that is no worktree', async () => {
      expect(await createMemoryGit({}).readWorktreeStatus('/ws/a')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the git folders of a worktree', () => {
    it('gives the folders it was given for a worktree, with or without a slash at the end', async () => {
      const folders = { gitDir: '/clones/billing-api/.git/worktrees/billing-api', commonDir: '/clones/billing-api/.git' };
      const placed = createMemoryGit({ '/ws/a/billing-api': { kind: 'branch', name: 'work' } }, {}, {}, { '/ws/a/billing-api/': folders });
      expect(await placed.worktreeGitFolders('/ws/a/billing-api')).toEqual({ kind: 'folders', ...folders });
      expect(await placed.worktreeGitFolders('/ws/a/billing-api/')).toEqual({ kind: 'folders', ...folders });
    });

    it('puts the folders of a worktree it was not told about outside the workspace, apart from the folders of every other worktree', async () => {
      const [a, b] = await Promise.all(['/ws/a/billing-api', '/ws/b/web-app'].map((path) => git.worktreeGitFolders(path)));
      expect(a).toEqual({ kind: 'folders', gitDir: '/git-of-memory/ws/a/billing-api/worktree', commonDir: '/git-of-memory/ws/a/billing-api/common' });
      expect(b).not.toEqual(a);
    });

    it('says it failed for a folder that is no worktree', async () => {
      expect(await git.worktreeGitFolders('/ws/a')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the files of the last commit', () => {
    const committed = createMemoryGit(
      { '/ws/a/billing-api': { kind: 'branch', name: 'work' } },
      {},
      {},
      {},
      { '/ws/a/billing-api/': { 'src/late-fee.ts': 'return 0;\n', 'logo.bin': Uint8Array.of(0, 255, 13, 10) } },
    );

    it('gives the bytes of a file it was given, with or without a slash at the end of the worktree, a text as its UTF-8 bytes', async () => {
      expect(await committed.readCommittedFile('/ws/a/billing-api', 'src/late-fee.ts')).toEqual({ kind: 'bytes', bytes: new TextEncoder().encode('return 0;\n') });
      expect(await committed.readCommittedFile('/ws/a/billing-api/', 'logo.bin')).toEqual({ kind: 'bytes', bytes: Uint8Array.of(0, 255, 13, 10) });
    });

    it('says it failed, as git does, for a path the last commit does not have', async () => {
      expect(await committed.readCommittedFile('/ws/a/billing-api', 'src/new.ts')).toEqual({ kind: 'failed', detail: "fatal: path 'src/new.ts' does not exist in 'HEAD'" });
    });

    it('says it failed for a worktree it was not given files of, and for a folder that is no worktree', async () => {
      expect(await git.readCommittedFile('/ws/a/billing-api', 'src/late-fee.ts')).toEqual({ kind: 'failed', detail: "fatal: path 'src/late-fee.ts' does not exist in 'HEAD'" });
      expect(await git.readCommittedFile('/ws/a', 'src/late-fee.ts')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the fetch and the advance of a Reference', () => {
    const refusal: FetchResult = { kind: 'failed', detail: "fatal: '/remotes/missing.git' does not appear to be a git repository", output: "fatal: '/remotes/missing.git' does not appear to be a git repository\nfatal: Could not read from remote repository." };
    const clone: ReferenceReading = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };
    const fetching = createMemoryGit({ '/ws/a/billing-api': { kind: 'branch', name: 'work' } }, { '/ws/billing-api/': clone, '/ws/legacy-reports': clone }, {}, {}, {}, { '/ws/legacy-reports/': refusal });

    it('fetches a clone, and a worktree, with or without a slash at the end, and fails as it was told for a folder it was given a failure for', async () => {
      expect(await fetching.fetch('/ws/billing-api')).toEqual({ kind: 'fetched' });
      expect(await fetching.fetch('/ws/a/billing-api/')).toEqual({ kind: 'fetched' });
      expect(await fetching.fetch('/ws/legacy-reports')).toEqual(refusal);
    });

    it('says it failed, as git does, for a folder that is no clone and no worktree', async () => {
      expect(await fetching.fetch('/ws/missing')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });

    it('advances a clone, and says it failed for a folder that is none', async () => {
      expect(await fetching.advanceReference('/ws/billing-api/', 'main')).toEqual({ kind: 'advanced' });
      expect(await fetching.advanceReference('/ws/missing', 'main')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the Unshallow', () => {
    const shallowClone: ReferenceReading = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: true };
    const shallowWorktree: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-3-work' },
      defaultBranch: 'main',
      commit: '0123456789abcdef0123456789abcdef01234567',
      defaultCommit: '0123456789abcdef0123456789abcdef01234567',
      behindDefault: 0,
      behindRemote: 0,
      unpushed: 0,
      localOnly: false,
      localChanges: changedFiles(1),
      shallow: true,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    const refusal: FetchResult = { kind: 'failed', detail: "fatal: '/remotes/missing.git' does not appear to be a git repository", output: "fatal: '/remotes/missing.git' does not appear to be a git repository\nfatal: Could not read from remote repository." };
    const unshallowing = () =>
      createMemoryGit(
        { '/ws/a/docs-site': { kind: 'branch', name: 'ACME-3-work' }, '/ws/b/web-app': { kind: 'branch', name: 'ACME-4-work' } },
        { '/ws/docs-site': shallowClone, '/ws/web-app': shallowClone, '/ws/legacy-reports': shallowClone },
        { '/ws/a/docs-site': shallowWorktree, '/ws/b/web-app': shallowWorktree },
        { '/ws/a/docs-site': { gitDir: '/ws/docs-site/.git/worktrees/docs-site', commonDir: '/ws/docs-site/.git' }, '/ws/b/web-app': { gitDir: '/ws/web-app/.git/worktrees/web-app', commonDir: '/ws/web-app/.git' } },
        {},
        { '/ws/legacy-reports': refusal },
      );

    it('completes the repo from its Reference: the Reference and its worktrees read shallow false, with the rest as it was, and another repo stays shallow', async () => {
      const git = unshallowing();
      expect(await git.unshallow('/ws/docs-site/')).toEqual({ kind: 'unshallowed' });
      expect(await git.readReference('/ws/docs-site')).toEqual({ ...shallowClone, shallow: false });
      expect(await git.readWorktreeStatus('/ws/a/docs-site')).toEqual({ ...shallowWorktree, shallow: false });
      expect(await git.readReference('/ws/web-app')).toEqual(shallowClone);
      expect(await git.readWorktreeStatus('/ws/b/web-app')).toEqual(shallowWorktree);
    });

    it('completes the repo from one of its worktrees, with or without a slash at the end', async () => {
      const git = unshallowing();
      expect(await git.unshallow('/ws/a/docs-site/')).toEqual({ kind: 'unshallowed' });
      expect(await git.readReference('/ws/docs-site')).toMatchObject({ shallow: false });
      expect(await git.readWorktreeStatus('/ws/a/docs-site')).toMatchObject({ shallow: false });
    });

    it('fails as the fetch was told to for the folder, and the repo stays shallow', async () => {
      const git = unshallowing();
      expect(await git.unshallow('/ws/legacy-reports')).toEqual(refusal);
      expect(await git.readReference('/ws/legacy-reports')).toEqual(shallowClone);
    });

    it('says it failed, as git does, for a folder that is no clone and no worktree', async () => {
      expect(await unshallowing().unshallow('/ws/missing')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the pull of a worktree', () => {
    const behind: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-2-work' },
      defaultBranch: 'main',
      commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 0,
      behindRemote: 4,
      unpushed: 0,
      localOnly: false,
      localChanges: changedFiles(1),
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    const worktrees = { '/ws/a/shared-types': { kind: 'branch', name: 'ACME-2-work' }, '/ws/b/shared-types': { kind: 'detachedHead' } } as const;

    it('takes a worktree that is behind its remote branch up to it: no ⇣, a new commit, and the local changes as they were', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/shared-types/': behind });
      expect(await git.pull('/ws/a/shared-types')).toEqual({ kind: 'pulled' });
      const after = await git.readWorktreeStatus('/ws/a/shared-types');
      expect(after).toEqual({ ...behind, behindRemote: 0, commit: expect.stringMatching(/^[0-9a-f]{40}$/) as string });
      expect(after).not.toMatchObject({ commit: behind.commit });
    });

    it('leaves a worktree that is not behind as it was, and says it pulled, as git says it is already up to date', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/shared-types': { ...behind, behindRemote: 0 } });
      expect(await git.pull('/ws/a/shared-types')).toEqual({ kind: 'pulled' });
      expect(await git.readWorktreeStatus('/ws/a/shared-types')).toEqual({ ...behind, behindRemote: 0 });
      expect(await createMemoryGit(worktrees).pull('/ws/a/shared-types')).toEqual({ kind: 'pulled' });
    });

    it('refuses a worktree that is behind its remote branch and has a commit of its own, as git does: the nine hint lines and the fatal one, and nothing changes', async () => {
      const diverged: WorktreeStatus = { ...behind, unpushed: 1 };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/shared-types': diverged });
      expect(await git.pull('/ws/a/shared-types')).toEqual({
        kind: 'failed',
        output: [
          "hint: Diverging branches can't be fast-forwarded, you need to either:",
          'hint:',
          'hint: \tgit merge --no-ff',
          'hint:',
          'hint: or:',
          'hint:',
          'hint: \tgit rebase',
          'hint:',
          'hint: Disable this message with "git config advice.diverging false"',
          'fatal: Not possible to fast-forward, aborting.',
        ].join('\n'),
      });
      expect(await git.readWorktreeStatus('/ws/a/shared-types')).toEqual(diverged);
    });

    it('takes a worktree that is behind its remote branch and has no commit of its own forward', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/shared-types': { ...behind, unpushed: 0, localOnly: false } });
      expect(await git.pull('/ws/a/shared-types')).toEqual({ kind: 'pulled' });
      expect(await git.readWorktreeStatus('/ws/a/shared-types')).toMatchObject({ behindRemote: 0, unpushed: 0 });
    });

    it('leaves a worktree with a commit of its own that is not behind as it was, and says it pulled, as git says it is already up to date', async () => {
      const ahead: WorktreeStatus = { ...behind, behindRemote: 0, unpushed: 2 };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/shared-types': ahead });
      expect(await git.pull('/ws/a/shared-types')).toEqual({ kind: 'pulled' });
      expect(await git.readWorktreeStatus('/ws/a/shared-types')).toEqual(ahead);
    });

    it('fails with detached HEAD for a worktree on no branch, and changes nothing', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/b/shared-types': { ...behind, branch: { kind: 'detachedHead' } } });
      expect(await git.pull('/ws/b/shared-types')).toEqual({ kind: 'failed', output: 'detached HEAD' });
      expect(await git.readWorktreeStatus('/ws/b/shared-types')).toMatchObject({ behindRemote: 4 });
    });

    it('says it failed, as git does, for a folder that is no worktree', async () => {
      const failure = 'fatal: not a git repository (or any of the parent directories): .git';
      expect(await createMemoryGit({}).pull('/ws/missing')).toEqual({ kind: 'failed', output: failure });
    });
  });

  describe('the push of a worktree', () => {
    const unpushed: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-2-work' },
      defaultBranch: 'main',
      commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      defaultCommit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      behindDefault: 0,
      behindRemote: 0,
      unpushed: 2,
      localOnly: true,
      localChanges: [{ path: 'src/a.ts', oldPath: undefined, code: ' M' }],
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    const worktrees = { '/ws/a/web-app': { kind: 'branch', name: 'ACME-2-work' } } as const;

    it('puts the commits and the branch on the remote: no unpushed and not local only, with the commit and the local changes as they were', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': unpushed });
      expect(await git.push('/ws/a/web-app', 'ACME-2-work')).toEqual({ kind: 'done' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual({ ...unpushed, unpushed: 0, localOnly: false });
    });

    it('says it pushed, and changes nothing, for a worktree with nothing to send or with no status given', async () => {
      const level: WorktreeStatus = { ...unpushed, unpushed: 0, localOnly: false };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': level });
      expect(await git.push('/ws/a/web-app', 'ACME-2-work')).toEqual({ kind: 'done' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(level);
      expect(await createMemoryGit(worktrees).push('/ws/a/web-app', 'ACME-2-work')).toEqual({ kind: 'done' });
    });

    it('says it failed, as git does, for a folder that is no worktree', async () => {
      expect(await createMemoryGit({}).push('/ws/missing', 'ACME-2-work')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the abort of a merge in a worktree', () => {
    const worktrees = { '/ws/a/web-app': { kind: 'branch', name: 'ACME-2-work' } } as const;
    const level: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-2-work' },
      defaultBranch: 'main',
      commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 5,
      behindRemote: 0,
      unpushed: 2,
      localOnly: false,
      localChanges: [{ path: 'notes.md', oldPath: undefined, code: '??' }, { path: 'src/app.ts', oldPath: undefined, code: ' M' }],
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    // The merge staged what main brought and left two files in conflict; the changes of the worktree that were not staged, which git lets a merge start with, are still there.
    const merging: WorktreeStatus = {
      ...level,
      merging: true,
      localChanges: [...level.localChanges, { path: 'docs/CHANGELOG.md', oldPath: undefined, code: 'A ' }, { path: 'src/filters.tsx', oldPath: undefined, code: 'UU' }, { path: 'src/list.tsx', oldPath: undefined, code: 'M ' }],
    };

    it('takes a worktree with a merge in progress back to no merge, on the same commit, with the changes the merge brought gone and those that were not staged before it kept, as git merge --abort does', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': merging });
      expect(await git.abortMerge('/ws/a/web-app')).toEqual({ kind: 'aborted' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(level);
    });

    it('refuses a worktree with no merge in progress, with the error of git, and changes nothing', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': level });
      expect(await git.abortMerge('/ws/a/web-app')).toEqual({ kind: 'failed', output: 'fatal: There is no merge to abort (MERGE_HEAD missing).' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(level);
    });

    it('says it failed, as git does, for a folder that is no worktree', async () => {
      expect(await createMemoryGit({}).abortMerge('/ws/missing')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the merge started from outside, as a git merge in a terminal', () => {
    const worktrees = { '/ws/a/web-app': { kind: 'branch', name: 'ACME-2-work' } } as const;
    const level: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-2-work' },
      defaultBranch: 'main',
      commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 5,
      behindRemote: 0,
      unpushed: 2,
      localOnly: false,
      localChanges: [{ path: 'notes.md', oldPath: undefined, code: '??' }],
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };

    it('gives a worktree with no merge a merge in progress, on the same commit, with nothing in conflict and the rest as it was', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': level });
      git.startMerge('/ws/a/web-app');
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual({ ...level, merging: true });
    });

    it('lets the Finish commit it and the Abort take it away, as with any merge in progress', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': level });
      git.startMerge('/ws/a/web-app');
      expect(await git.finishMerge('/ws/a/web-app')).toEqual({ kind: 'finished' });
      git.startMerge('/ws/a/web-app');
      expect(await git.abortMerge('/ws/a/web-app')).toEqual({ kind: 'aborted' });
    });

    it('commits, with no effect on what the port says, in a worktree it was given, and refuses a folder that is no worktree', async () => {
      const staged: WorktreeStatus = { ...level, localChanges: [{ path: 'src/late-fee.ts', oldPath: undefined, code: 'A ' }] };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': staged });
      expect(await git.commit('/ws/a/web-app', 'ACME-1: add it')).toEqual({ kind: 'committed' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(staged);
      expect(await git.commit('/ws/a', 'ACME-1: add it')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });

    it('gives no message of the branch, with no effect on what the port says, for a worktree it was given, and refuses a folder that is no worktree', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': level });
      expect(await git.readBranchMessages('/ws/a/web-app', 'main')).toEqual({ kind: 'messages', messages: [] });
      expect(await git.readBranchMessages('/ws/a/web-app', undefined)).toEqual({ kind: 'messages', messages: [] });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(level);
      expect(await git.readBranchMessages('/ws/a', 'main')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
    });

    it('changes nothing in a worktree that has a merge in progress, one that failed to be read, or a folder that is no worktree', async () => {
      const merging: WorktreeStatus = { ...level, merging: true };
      const failed: WorktreeStatus = { kind: 'failed', detail: 'fatal: index file corrupt' };
      const git = createMemoryGit({ ...worktrees, '/ws/a/api': { kind: 'branch', name: 'ACME-3-work' } }, {}, { '/ws/a/web-app': merging, '/ws/a/api': failed });
      git.startMerge('/ws/a/web-app');
      git.startMerge('/ws/a/api');
      git.startMerge('/ws/missing');
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(merging);
      expect(await git.readWorktreeStatus('/ws/a/api')).toEqual(failed);
    });
  });

  describe('the merge of the default branch into a worktree, which is the Update', () => {
    const worktrees = { '/ws/a/web-app': { kind: 'branch', name: 'ACME-2-work' } } as const;
    const behind: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-2-work' },
      defaultBranch: 'main',
      commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 5,
      behindRemote: 0,
      unpushed: 2,
      localOnly: false,
      localChanges: [],
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };

    it('merges a worktree whose preview is clean, as git merge does: on a new commit level with the default, with one more commit not pushed', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': behind });
      expect(await git.mergeDefault('/ws/a/web-app', 'main')).toEqual({ kind: 'merged' });
      const after = await git.readWorktreeStatus('/ws/a/web-app');
      expect(after).toMatchObject({ merging: false, behindDefault: 0, unpushed: 3, localChanges: [] });
      expect(after.kind === 'read' && after.commit).not.toBe(behind.kind === 'read' && behind.commit);
    });

    it('stops a worktree whose preview is in conflict with the merge in progress, the files of the preview not merged, and the branch where it was', async () => {
      const files = ['src/filters.tsx', 'src/list.tsx'];
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': behind }, {}, {}, {}, {}, { '/ws/a/web-app': { kind: 'conflict', files } });
      expect(await git.mergeDefault('/ws/a/web-app', 'main')).toMatchObject({ kind: 'failed', merging: true, conflicted: true });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual({ ...behind, merging: true, localChanges: files.map((path) => ({ path, oldPath: undefined, code: 'UU' })) });
    });

    it('refuses a worktree with a local change, as git refuses one in the way, and changes nothing', async () => {
      const dirty: WorktreeStatus = { ...behind, localChanges: [{ path: 'src/app.ts', oldPath: undefined, code: 'M ' }] };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': dirty });
      expect(await git.mergeDefault('/ws/a/web-app', 'main')).toEqual({
        kind: 'failed',
        output: 'error: Your local changes to the following files would be overwritten by merge:\n\tsrc/app.ts\nPlease commit your changes or stash them before you merge.\nAborting',
        merging: false,
        conflicted: false,
      });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(dirty);
    });

    it('refuses a worktree with a merge in progress, as git does, and says it is still there', async () => {
      const merging: WorktreeStatus = { ...behind, merging: true };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': merging });
      expect(await git.mergeDefault('/ws/a/web-app', 'main')).toEqual({ kind: 'failed', output: 'fatal: You have not concluded your merge (MERGE_HEAD exists).', merging: true, conflicted: false });
    });

    it('says it failed, as git does, for a folder that is no worktree', async () => {
      expect(await createMemoryGit({}).mergeDefault('/ws/missing', 'main')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git', merging: false, conflicted: false });
    });
  });

  describe('the finish of a merge in a worktree', () => {
    const worktrees = { '/ws/a/web-app': { kind: 'branch', name: 'ACME-2-work' } } as const;
    const level: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-2-work' },
      defaultBranch: 'main',
      commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 5,
      behindRemote: 0,
      unpushed: 2,
      localOnly: false,
      localChanges: [{ path: 'notes.md', oldPath: undefined, code: '??' }, { path: 'src/app.ts', oldPath: undefined, code: ' M' }],
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    // The merge staged what main brought and both files in conflict were resolved and staged; the changes that were not staged before it are still there.
    const ready: WorktreeStatus = {
      ...level,
      merging: true,
      localChanges: [...level.localChanges, { path: 'docs/CHANGELOG.md', oldPath: undefined, code: 'A ' }, { path: 'src/filters.tsx', oldPath: undefined, code: 'M ' }],
    };

    it('commits a merge ready to finish, as git commit --no-edit does: no merge, on a new commit level with the default, one more commit not pushed, and only the changes that were not staged', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': ready });
      expect(await git.finishMerge('/ws/a/web-app')).toEqual({ kind: 'finished' });
      const after = await git.readWorktreeStatus('/ws/a/web-app');
      expect(after).toMatchObject({ merging: false, behindDefault: 0, unpushed: 3, localChanges: level.localChanges });
      expect(after.kind === 'read' && after.commit).not.toBe(level.kind === 'read' && level.commit);
    });

    it('keeps the part not staged of a file staged and then changed again, as git does: MM and AM become  M', async () => {
      const changedAgain: WorktreeStatus = {
        ...ready,
        localChanges: [{ path: 'src/filters.tsx', oldPath: undefined, code: 'MM' }, { path: 'src/new.ts', oldPath: undefined, code: 'AM' }, { path: 'src/done.ts', oldPath: undefined, code: 'D ' }],
      };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': changedAgain });
      await git.finishMerge('/ws/a/web-app');
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toMatchObject({
        localChanges: [{ path: 'src/filters.tsx', oldPath: undefined, code: ' M' }, { path: 'src/new.ts', oldPath: undefined, code: ' M' }],
      });
    });

    it('refuses a merge with a file in conflict, with the error of git, and changes nothing', async () => {
      const conflict: WorktreeStatus = { ...ready, localChanges: [...level.localChanges, { path: 'src/filters.tsx', oldPath: undefined, code: 'UU' }] };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': conflict });
      const result = await git.finishMerge('/ws/a/web-app');
      expect(result).toMatchObject({ kind: 'failed', output: expect.stringMatching(/^error: Committing is not possible because you have unmerged files\./) as string });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(conflict);
    });

    it('refuses a worktree with no merge in progress, as git does when it has no message to use, and changes nothing', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': level });
      expect(await git.finishMerge('/ws/a/web-app')).toEqual({ kind: 'failed', output: 'Aborting commit due to empty commit message.' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(level);
    });

    it('says it failed, as git does, for a folder that is no worktree', async () => {
      expect(await createMemoryGit({}).finishMerge('/ws/missing')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the undo of the merge of an Update in a worktree', () => {
    const worktrees = { '/ws/a/web-app': { kind: 'branch', name: 'ACME-2-work' } } as const;
    const behind: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-2-work' },
      defaultBranch: 'main',
      commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 5,
      behindRemote: 0,
      unpushed: 2,
      localOnly: false,
      localChanges: [],
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    const commitOf = async (git: ReturnType<typeof createMemoryGit>): Promise<string> => {
      const status = await git.readWorktreeStatus('/ws/a/web-app');
      return status.kind === 'read' ? status.commit : '';
    };

    it('takes the branch from the commit of the merge it made back to the commit of before, behind the default as it was', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': behind });
      await git.mergeDefault('/ws/a/web-app', 'main');
      expect(await git.undoMerge('/ws/a/web-app', { branch: 'ACME-2-work', before: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21', merge: await commitOf(git) })).toEqual({ kind: 'undone' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(behind);
    });

    it('takes back a merge it made after a conflict, once the files in conflict were staged and the Finish made its commit', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': behind }, {}, {}, {}, {}, { '/ws/a/web-app': { kind: 'conflict', files: ['src/list.tsx'] } });
      await git.mergeDefault('/ws/a/web-app', 'main');
      git.stageConflicts('/ws/a/web-app');
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toMatchObject({ merging: true, localChanges: [{ path: 'src/list.tsx', code: 'M ' }] });
      expect(await git.finishMerge('/ws/a/web-app')).toEqual({ kind: 'finished' });
      expect(await git.undoMerge('/ws/a/web-app', { branch: 'ACME-2-work', before: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21', merge: await commitOf(git) })).toEqual({ kind: 'undone' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(behind);
    });

    it('takes back a merge it did not make, given in the data, to the commit of before with one commit fewer not pushed and the rest as it was', async () => {
      const merged: WorktreeStatus = { ...behind, commit: '5d7f9b1c3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c32', behindDefault: 0, unpushed: 3, localChanges: [{ path: 'notes.md', oldPath: undefined, code: '??' }] };
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': merged });
      expect(await git.undoMerge('/ws/a/web-app', { branch: 'ACME-2-work', before: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21', merge: '5d7f9b1c3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c32' })).toEqual({ kind: 'undone' });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual({ ...merged, commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21', unpushed: 2 });
    });

    it('refuses, as update-ref does, a branch no longer on the commit of the merge, and changes nothing', async () => {
      const git = createMemoryGit(worktrees, {}, { '/ws/a/web-app': behind });
      const result = await git.undoMerge('/ws/a/web-app', { branch: 'ACME-2-work', before: '0f1e2d3c4b5a69788796a5b4c3d2e1f0a9b8c7d6', merge: '5d7f9b1c3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c32' });
      expect(result).toEqual({
        kind: 'failed',
        output: "fatal: update_ref failed for ref 'refs/heads/ACME-2-work': cannot lock ref 'refs/heads/ACME-2-work': is at 2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21 but expected 5d7f9b1c3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c32",
      });
      expect(await git.readWorktreeStatus('/ws/a/web-app')).toEqual(behind);
    });

    it('says it failed, as git does, for a folder that is no worktree', async () => {
      expect(await createMemoryGit({}).undoMerge('/ws/missing', { branch: 'b', before: 'a1', merge: 'b2' })).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the last fetch', () => {
    const clone: ReferenceReading = { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false };
    const reading = createMemoryGit({}, { '/ws/billing-api': clone, '/ws/web-app': clone }, {}, {}, {}, {}, { '/ws/web-app/': { kind: 'never' } });

    it('says a clone was fetched when the example clock starts, unless it was given another reading, with or without a slash at the end', async () => {
      expect(await reading.readLastFetch('/ws/billing-api')).toEqual({ kind: 'fetched', time: EXAMPLE_NOW });
      expect(await reading.readLastFetch('/ws/web-app')).toEqual({ kind: 'never' });
    });

    it('says it could not read a folder that is no clone and no worktree', async () => {
      expect(await reading.readLastFetch('/ws/missing')).toEqual({ kind: 'unreadable', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });

  describe('the preview of a conflict', () => {
    const pair = { commit: '1'.repeat(40), defaultCommit: '2'.repeat(40) };
    const conflict: ConflictPreviewResult = { kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] };
    const previewing = createMemoryGit({ '/ws/a/web-app': { kind: 'branch', name: 'ACME-2-work' }, '/ws/b/billing-api': { kind: 'branch', name: 'ACME-1-work' } }, {}, {}, {}, {}, {}, {}, { '/ws/a/web-app/': conflict });

    it('gives the result it was given for a worktree, with or without a slash at the end', async () => {
      expect(await previewing.previewConflicts('/ws/a/web-app', pair)).toEqual(conflict);
      expect(await previewing.previewConflicts('/ws/a/web-app/', pair)).toEqual(conflict);
    });

    it('says a worktree it was given no result for merges clean', async () => {
      expect(await previewing.previewConflicts('/ws/b/billing-api', pair)).toEqual({ kind: 'clean' });
    });

    it('says it failed, as git does, for a folder that is no worktree', async () => {
      expect(await previewing.previewConflicts('/ws/missing', pair)).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
    });
  });
});

describe('the in-memory git, for the Start', () => {
  const clone = (branch: string, shallow = false): ReferenceReading => ({ kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow });
  const create = () =>
    createMemoryGit(
      { '/ws/z/ACME-1/ACME-11/web-app': { kind: 'branch', name: 'ACME-11-work' }, '/ws/z/ACME-1/ACME-12/billing-api': { kind: 'branch', name: 'ACME-12-other' } },
      { '/ws/web-app': clone('main'), '/ws/billing-api': clone('ACME-9-old'), '/ws/docs-site': clone('main', true) },
      {},
      { '/ws/z/ACME-1/ACME-11/web-app': { gitDir: '/ws/web-app/.git/worktrees/web-app', commonDir: '/ws/web-app/.git' }, '/ws/z/ACME-1/ACME-12/billing-api': { gitDir: '/ws/billing-api/.git/worktrees/billing-api', commonDir: '/ws/billing-api/.git' } },
    );

  it('lists, for a clone, the branch it is on, its default and the branch of each worktree of its repo, each once', async () => {
    const git = create();
    expect(await git.listLocalBranches('/ws/web-app')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work'] });
    expect(await git.listLocalBranches('/ws/billing-api/')).toEqual({ kind: 'branches', names: ['ACME-9-old', 'main', 'ACME-12-other'] });
  });

  it('fails the listing of a folder that is no clone', async () => {
    expect(await create().listLocalBranches('/ws/z')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
  });

  it('makes the folder a worktree of the clone on the new branch, level with the default and local only, and the clone has the branch', async () => {
    const git = create();
    const folder = '/ws/z/ACME-1/ACME-13/web-app';
    expect(await git.addWorktreeOnNewBranch('/ws/web-app', folder, 'ACME-13-new', 'main')).toEqual({ kind: 'added' });
    expect(await git.isWorktreeRoot(folder)).toEqual({ root: true });
    expect(await git.currentBranch(folder)).toEqual({ kind: 'branch', name: 'ACME-13-new' });
    expect(await git.readWorktreeStatus(folder)).toMatchObject({ kind: 'read', branch: { kind: 'branch', name: 'ACME-13-new' }, defaultBranch: 'main', behindDefault: 0, localOnly: true, shallow: false });
    expect(await git.worktreeGitFolders(folder)).toEqual({ kind: 'folders', gitDir: '/ws/web-app/.git/worktrees/web-app', commonDir: '/ws/web-app/.git' });
    expect(await git.listLocalBranches('/ws/web-app')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work', 'ACME-13-new'] });
  });

  it('gives a new worktree, on a new branch or on one of the remote, what a worktree of the same clone reads of its files: hooks of Husky, not installed, and the lockfile', async () => {
    const worktree = '/ws/z/ACME-1/ACME-11/web-app';
    const level: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-11-work' },
      defaultBranch: 'main',
      commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      defaultCommit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      behindDefault: 0,
      behindRemote: 0,
      unpushed: 0,
      localOnly: false,
      localChanges: [],
      shallow: false,
      merging: false,
      huskyCommitted: true,
      huskyGenerated: true,
      hooksPath: '.husky/_',
      lockfiles: ['package-lock.json'],
      dependenciesCommitted: false,
    };
    const git = createMemoryGit(
      { [worktree]: { kind: 'branch', name: 'ACME-11-work' } },
      { '/ws/web-app': clone('main') },
      { [worktree]: level },
      { [worktree]: { gitDir: '/ws/web-app/.git/worktrees/web-app', commonDir: '/ws/web-app/.git' } },
      {},
      {},
      {},
      {},
      { '/ws/web-app': ['main', 'ACME-14-shared'] },
    );
    await git.addWorktreeOnNewBranch('/ws/web-app', '/ws/z/ACME-1/ACME-13/web-app', 'ACME-13-new', 'main');
    await git.addWorktreeOnExistingBranch('/ws/web-app', '/ws/z/ACME-1/ACME-14/web-app', 'ACME-14-shared');
    const inherited = { huskyCommitted: true, huskyGenerated: false, hooksPath: '.husky/_', lockfiles: ['package-lock.json'], dependenciesCommitted: false };
    expect(await git.readWorktreeStatus('/ws/z/ACME-1/ACME-13/web-app')).toMatchObject(inherited);
    expect(await git.readWorktreeStatus('/ws/z/ACME-1/ACME-14/web-app')).toMatchObject(inherited);
  });

  it('gives a new worktree of a clone with no worktree it reads no hooks of Husky and no lockfile', async () => {
    const git = create();
    await git.addWorktreeOnNewBranch('/ws/web-app', '/ws/z/ACME-1/ACME-13/web-app', 'ACME-13-new', 'main');
    expect(await git.readWorktreeStatus('/ws/z/ACME-1/ACME-13/web-app')).toMatchObject({ huskyCommitted: false, huskyGenerated: false, hooksPath: undefined, lockfiles: [], dependenciesCommitted: false });
  });

  it('reads a worktree of a shallow clone as shallow', async () => {
    const git = create();
    await git.addWorktreeOnNewBranch('/ws/docs-site', '/ws/z/ACME-1/ACME-14/docs-site', 'ACME-14-page', 'main');
    expect(await git.readWorktreeStatus('/ws/z/ACME-1/ACME-14/docs-site')).toMatchObject({ shallow: true });
  });

  it.each([
    ['a folder that is no clone', '/ws/nothing', '/ws/z/ACME-1/ACME-13/web-app', 'ACME-13-new', 'fatal: not a git repository (or any of the parent directories): .git'],
    ['a branch the clone already has', '/ws/web-app', '/ws/z/ACME-1/ACME-13/web-app', 'ACME-11-work', "fatal: a branch named 'ACME-11-work' already exists"],
    ['a folder that is already a worktree', '/ws/web-app', '/ws/z/ACME-1/ACME-12/billing-api', 'ACME-13-new', "fatal: '/ws/z/ACME-1/ACME-12/billing-api' already exists"],
  ])('refuses %s, and nothing changes', async (_name, from, folder, branch, output) => {
    const git = create();
    expect(await git.addWorktreeOnNewBranch(from, folder, branch, 'main')).toEqual({ kind: 'failed', output });
    expect(await git.listLocalBranches('/ws/web-app')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work'] });
  });

  it('forgets a worktree it takes away, and its branch with it', async () => {
    const git = create();
    const folder = '/ws/z/ACME-1/ACME-13/web-app';
    await git.addWorktreeOnNewBranch('/ws/web-app', folder, 'ACME-13-new', 'main');
    expect(await git.removeWorktree('/ws/web-app', folder)).toEqual({ kind: 'removed' });
    expect(await git.isWorktreeRoot(folder)).toEqual({ root: false });
    expect(await git.listLocalBranches('/ws/web-app')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work'] });
  });

  it.each([
    ['a folder that is no clone', '/ws/nothing', '/ws/z/ACME-1/ACME-11/web-app', 'fatal: not a git repository (or any of the parent directories): .git'],
    ['a worktree of another clone', '/ws/web-app', '/ws/z/ACME-1/ACME-12/billing-api', "fatal: '/ws/z/ACME-1/ACME-12/billing-api' is not a working tree"],
  ])('refuses to take away a worktree from %s', async (_name, from, folder, output) => {
    expect(await create().removeWorktree(from, folder)).toEqual({ kind: 'failed', output });
  });

  it.each([
    ['the branch of a worktree', 'ACME-11-work', "error: cannot delete branch 'ACME-11-work' used by worktree at '/ws/z/ACME-1/ACME-11/web-app'"],
    ['the branch the clone is on', 'main', "error: cannot delete branch 'main' used by worktree at '/ws/web-app'"],
    ['a branch the clone does not have', 'ACME-99-none', "error: branch 'ACME-99-none' not found"],
  ])('refuses to delete %s, as git does', async (_name, branch, output) => {
    expect(await create().deleteBranch('/ws/web-app', branch)).toEqual({ kind: 'failed', output });
  });

  describe('the branches of the remote', () => {
    const MISSING = "fatal: '/remotes/missing.git' does not appear to be a git repository";
    const withRemotes = () =>
      createMemoryGit(
        { '/ws/z/ACME-1/ACME-11/web-app': { kind: 'branch', name: 'ACME-11-work' } },
        { '/ws/web-app': clone('main'), '/ws/billing-api': clone('main'), '/ws/legacy-reports': clone('main') },
        {},
        { '/ws/z/ACME-1/ACME-11/web-app': { gitDir: '/ws/web-app/.git/worktrees/web-app', commonDir: '/ws/web-app/.git' } },
        {},
        { '/ws/legacy-reports': { kind: 'failed', detail: MISSING, output: `${MISSING}\nfatal: Could not read from remote repository.` } },
        {},
        {},
        { '/ws/web-app/': ['main', 'ACME-11-work', 'ACME-15-shared'] },
      );

    it('lists the branches given for the remote of a clone, with or without a slash at the end, and only the default for a clone given none', async () => {
      const git = withRemotes();
      expect(await git.listRemoteBranches('/ws/web-app/')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work', 'ACME-15-shared'] });
      expect(await git.listRemoteBranches('/ws/billing-api')).toEqual({ kind: 'branches', names: ['main'] });
    });

    it.each([
      ['a clone whose fetch fails, with the error of the fetch', '/ws/legacy-reports', `${MISSING}\nfatal: Could not read from remote repository.`],
      ['a folder that is no clone', '/ws/nothing', 'fatal: not a git repository (or any of the parent directories): .git'],
    ])('fails the listing of %s', async (_name, folder, output) => {
      expect(await withRemotes().listRemoteBranches(folder)).toEqual({ kind: 'failed', output });
    });

    it('gets ready a branch the remote has, and refuses one it has not, as the fetch of git does', async () => {
      const git = withRemotes();
      expect(await git.prepareExistingBranch('/ws/web-app', 'ACME-15-shared')).toEqual({ kind: 'prepared', addedFetchLine: false });
      expect(await git.prepareExistingBranch('/ws/web-app', 'ACME-16-none')).toEqual({ kind: 'failed', output: "fatal: couldn't find remote ref ACME-16-none", addedFetchLine: false });
      expect(await git.prepareExistingBranch('/ws/legacy-reports', 'main')).toMatchObject({ kind: 'failed', output: expect.stringMatching(/^fatal: '\/remotes\/missing.git'/) as unknown });
    });

    it('has no line of fetch to take away in a clone it has, and refuses a folder that is no clone', async () => {
      const git = withRemotes();
      expect(await git.removeFetchLine('/ws/web-app', 'ACME-15-shared')).toEqual({ kind: 'removed' });
      expect(await git.removeFetchLine('/ws/nothing', 'ACME-15-shared')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
    });

    it('makes the folder a worktree of the clone on the branch of the remote, tracking it, level with it and with the default', async () => {
      const git = withRemotes();
      const folder = '/ws/z/ACME-1/ACME-15/web-app';
      expect(await git.addWorktreeOnExistingBranch('/ws/web-app', folder, 'ACME-15-shared')).toEqual({ kind: 'added' });
      expect(await git.currentBranch(folder)).toEqual({ kind: 'branch', name: 'ACME-15-shared' });
      expect(await git.readWorktreeStatus(folder)).toMatchObject({ kind: 'read', branch: { kind: 'branch', name: 'ACME-15-shared' }, behindDefault: 0, behindRemote: 0, unpushed: 0, localOnly: false });
      expect(await git.listLocalBranches('/ws/web-app')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work', 'ACME-15-shared'] });
    });

    it.each([
      ['a branch a worktree is on', 'ACME-11-work', "fatal: 'ACME-11-work' is already used by worktree at '/ws/z/ACME-1/ACME-11/web-app'"],
      ['the branch the clone is on', 'main', "fatal: 'main' is already used by worktree at '/ws/web-app'"],
      ['a branch neither the clone nor the remote has', 'ACME-16-none', 'fatal: invalid reference: ACME-16-none'],
    ])('refuses to make a worktree on %s, as git does, and nothing changes', async (_name, branch, output) => {
      const git = withRemotes();
      expect(await git.addWorktreeOnExistingBranch('/ws/web-app', '/ws/z/ACME-1/ACME-16/web-app', branch)).toEqual({ kind: 'failed', output });
      expect(await git.isWorktreeRoot('/ws/z/ACME-1/ACME-16/web-app')).toEqual({ root: false });
    });
  });
});

describe('the in-memory git, for the removal of a worktree', () => {
  const clone = (branch: string): ReferenceReading => ({ kind: 'repo', branch: { kind: 'branch', name: branch }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false });
  const WEB_APP = '/ws/z/ACME-1/ACME-11/web-app';
  const BILLING_API = '/ws/z/ACME-1/ACME-12/billing-api';
  const level = (branch: string, counts: Partial<Extract<WorktreeStatus, { kind: 'read' }>>): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: branch },
    defaultBranch: 'main',
    commit: '1'.repeat(40),
    defaultCommit: '1'.repeat(40),
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...counts,
  });
  const create = () =>
    createMemoryGit(
      { [WEB_APP]: { kind: 'branch', name: 'ACME-11-work' }, [BILLING_API]: { kind: 'branch', name: 'ACME-12-other' } },
      { '/ws/web-app': clone('main'), '/ws/billing-api': clone('main') },
      { [WEB_APP]: level('ACME-11-work', { unpushed: 2 }), [BILLING_API]: level('ACME-12-other', {}) },
      { [WEB_APP]: { gitDir: '/ws/web-app/.git/worktrees/web-app', commonDir: '/ws/web-app/.git' }, [BILLING_API]: { gitDir: '/ws/billing-api/.git/worktrees/billing-api', commonDir: '/ws/billing-api/.git' } },
      {},
      {},
      {},
      {},
      {},
      { [WEB_APP]: ['.env', 'node_modules/x/index.js'] },
    );

  it('lists the ignored files it was given for a worktree, none for one it was given none, and fails for a folder that is no worktree', async () => {
    const git = create();
    expect(await git.listIgnoredFiles(WEB_APP)).toEqual({ kind: 'files', paths: ['.env', 'node_modules/x/index.js'] });
    expect(await git.listIgnoredFiles(BILLING_API)).toEqual({ kind: 'files', paths: [] });
    expect(await git.listIgnoredFiles('/ws/nothing')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
  });

  it('gives the folder that holds the folder of git of a worktree as its clone, and fails for a folder that is no worktree', async () => {
    const git = create();
    expect(await git.readCloneFolder(WEB_APP)).toEqual({ kind: 'clone', folder: '/ws/web-app' });
    expect(await git.readCloneFolder('/ws/billing-api')).toEqual({ kind: 'clone', folder: '/ws/billing-api' });
    expect(await git.readCloneFolder('/ws/nothing')).toEqual({ kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' });
  });

  it('takes away a worktree and keeps its branch in the clone, which the removal of the Start does not', async () => {
    const git = create();
    expect(await git.removeRegisteredWorktree('/ws/web-app', WEB_APP)).toEqual({ kind: 'removed' });
    expect(await git.isWorktreeRoot(WEB_APP)).toEqual({ root: false });
    expect(await git.listLocalBranches('/ws/web-app')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work'] });
    // The other worktree of the repo of billing-api, and the one of web-app that the Start takes away, are as they were.
    expect(await git.isWorktreeRoot(BILLING_API)).toEqual({ root: true });
    expect(await git.removeWorktree('/ws/billing-api', BILLING_API)).toEqual({ kind: 'removed' });
    expect(await git.listLocalBranches('/ws/billing-api')).toEqual({ kind: 'branches', names: ['main'] });
  });

  it.each([
    ['a folder that is no clone', '/ws/nothing', WEB_APP, 'fatal: not a git repository (or any of the parent directories): .git'],
    ['a worktree of another clone', '/ws/billing-api', WEB_APP, `fatal: '${WEB_APP}' is not a working tree`],
    ['a folder that is no worktree', '/ws/web-app', '/ws/z/ACME-1/ACME-13/web-app', "fatal: '/ws/z/ACME-1/ACME-13/web-app' is not a working tree"],
  ])('refuses to take away a worktree of %s, with the first line git gives, and nothing changes', async (_name, from, folder, output) => {
    const git = create();
    expect(await git.removeRegisteredWorktree(from, folder)).toEqual({ kind: 'failed', output });
    expect(await git.isWorktreeRoot(WEB_APP)).toEqual({ root: true });
  });

  it('deletes the branch of a worktree that was level with its remote and refuses the branch that has commits not pushed, as not merged, which stays', async () => {
    const git = create();
    await git.removeRegisteredWorktree('/ws/web-app', WEB_APP);
    await git.removeRegisteredWorktree('/ws/billing-api', BILLING_API);
    expect(await git.deleteBranchIfMerged('/ws/billing-api', 'ACME-12-other')).toEqual({ kind: 'deleted' });
    expect(await git.listLocalBranches('/ws/billing-api')).toEqual({ kind: 'branches', names: ['main'] });
    const refused = await git.deleteBranchIfMerged('/ws/web-app', 'ACME-11-work');
    expect(refused.kind === 'notMerged' && refused.output).toBe(
      "error: the branch 'ACME-11-work' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ACME-11-work'\nhint: Disable this message with \"git config advice.forceDeleteBranch false\"",
    );
    expect(await git.listLocalBranches('/ws/web-app')).toEqual({ kind: 'branches', names: ['main', 'ACME-11-work'] });
  });

  it('refuses the branch to delete, as git does, when a worktree is on it, when the clone does not have it and when the folder is no clone', async () => {
    const git = create();
    expect(await git.deleteBranchIfMerged('/ws/web-app', 'ACME-11-work')).toEqual({ kind: 'failed', output: `error: cannot delete branch 'ACME-11-work' used by worktree at '${WEB_APP}'` });
    expect(await git.deleteBranchIfMerged('/ws/web-app', 'ACME-99-none')).toEqual({ kind: 'failed', output: "error: branch 'ACME-99-none' not found" });
    expect(await git.deleteBranchIfMerged('/ws/nothing', 'ACME-11-work')).toEqual({ kind: 'failed', output: 'fatal: not a git repository (or any of the parent directories): .git' });
  });

  it('keeps the name of a branch that is kept taken: a new worktree on that name is refused as the clone has it', async () => {
    const git = create();
    await git.removeRegisteredWorktree('/ws/web-app', WEB_APP);
    expect(await git.addWorktreeOnNewBranch('/ws/web-app', '/ws/z/ACME-1/ACME-13/web-app', 'ACME-11-work', 'main')).toEqual({ kind: 'failed', output: "fatal: a branch named 'ACME-11-work' already exists" });
  });
});
