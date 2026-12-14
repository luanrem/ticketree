import { describe, expect, it } from 'vitest';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { afterCommit } from '../../sim/ports/example-worktrees.ts';
import { indicatorsOf } from './indicators.ts';
import type { ConflictPreviewResult, GitPort, WorktreeStatus } from './ports.ts';
import { createRememberedPreviews } from './remembered-previews.ts';
import { readWorktreeState } from './worktree-state.ts';

const ROOT = '/workspace';
const ACME_101 = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
const ACME_201 = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
const ACME_202 = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example git, with the status of a worktree told by the test and every preview asked of git counted. */
function gitWith(told: Record<string, WorktreeStatus | Error>, preview?: ConflictPreviewResult | Error): { git: GitPort; previews: string[] } {
  const base = createExampleGit(ROOT);
  const previews: string[] = [];
  const git: GitPort = {
    ...base,
    async readWorktreeStatus(path) {
      const given = told[path];
      if (given instanceof Error) throw given;
      return given ?? base.readWorktreeStatus(path);
    },
    async previewConflicts(folder, pair) {
      previews.push(`${folder} between ${pair.commit} and ${pair.defaultCommit}`);
      if (preview instanceof Error) throw preview;
      return preview ?? base.previewConflicts(folder, pair);
    },
  };
  return { git, previews };
}

/** The line `gitWith` keeps for a preview asked of git, from what the status of the worktree says of its two commits. */
function askedFor(path: string, status: Read): string {
  return `${path} between ${status.commit} and ${status.defaultCommit ?? ''}`;
}

async function readStatus(path: string): Promise<Read> {
  const status = await createExampleGit(ROOT).readWorktreeStatus(path);
  if (status.kind !== 'read') throw new Error(status.detail);
  return status;
}

describe('the reading of a worktree with the preview of its conflict', () => {
  it('gives the status and the preview of a clean worktree that is behind, together: ACME-201 has a conflict in 2 files', async () => {
    const { git, previews } = gitWith({});
    const reading = await readWorktreeState(git, ACME_201, createRememberedPreviews());
    expect(reading.state).toEqual({ status: await readStatus(ACME_201), preview: { kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] } });
    expect(reading.previewFailure).toBeUndefined();
    expect(previews).toEqual([askedFor(ACME_201, await readStatus(ACME_201))]);
  });

  it('gives a clean preview for a clean worktree that is behind with nothing in conflict', async () => {
    const { git } = gitWith({ [ACME_101]: { ...(await readStatus(ACME_101)), localChanges: [] } });
    expect((await readWorktreeState(git, ACME_101, createRememberedPreviews())).state.preview).toEqual({ kind: 'clean' });
  });

  it('leaves a worktree with local changes with no preview, and does not ask git for one: ACME-101 with two staged files', async () => {
    const { git, previews } = gitWith({});
    const reading = await readWorktreeState(git, ACME_101, createRememberedPreviews());
    expect(reading.state.preview).toBeUndefined();
    expect(indicatorsOf(reading.state.status, ACME_101).description).toBe('↓3 ●2');
    expect(previews).toEqual([]);
  });

  it('does not ask git for the preview of a worktree that is not behind the default branch: ACME-202', async () => {
    const { git, previews } = gitWith({});
    expect((await readWorktreeState(git, ACME_202, createRememberedPreviews())).state.preview).toBeUndefined();
    expect(previews).toEqual([]);
  });

  it('does not ask git for the preview of a worktree of a shallow clone, nor of one whose default branch is unknown', async () => {
    const behind = await readStatus(ACME_201);
    const { git, previews } = gitWith({ [ACME_201]: { ...behind, shallow: true }, [ACME_101]: { ...behind, defaultBranch: undefined, defaultCommit: undefined, behindDefault: 0 } });
    expect((await readWorktreeState(git, ACME_201, createRememberedPreviews())).state.preview).toBeUndefined();
    expect((await readWorktreeState(git, ACME_101, createRememberedPreviews())).state.preview).toBeUndefined();
    expect(previews).toEqual([]);
  });

  it('asks git for the preview of a clean worktree on a detached HEAD that is behind: ↓3 · no conflicts', async () => {
    const behind = { ...(await readStatus(ACME_101)), branch: { kind: 'detachedHead' } as const, localChanges: [] };
    const { git, previews } = gitWith({ [ACME_101]: behind });
    const { state } = await readWorktreeState(git, ACME_101, createRememberedPreviews());
    expect(previews).toEqual([askedFor(ACME_101, behind)]);
    expect(indicatorsOf(state.status, ACME_101, undefined, state.preview).description).toBe('↓3 · no conflicts');
  });

  it('asks git for the preview with the commit of the worktree and the one of the default branch that the reading gave, whichever the default branch is called', async () => {
    const behind = { ...(await readStatus(ACME_201)), defaultBranch: 'trunk' };
    const { git, previews } = gitWith({ [ACME_201]: behind });
    await readWorktreeState(git, ACME_201, createRememberedPreviews());
    expect(previews).toEqual([askedFor(ACME_201, behind)]);
  });

  it('leaves ACME-201 with two changed files with no preview', async () => {
    const { git } = gitWith({ [ACME_201]: { ...(await readStatus(ACME_201)), localChanges: changedFiles(2) } });
    expect((await readWorktreeState(git, ACME_201, createRememberedPreviews())).state.preview).toBeUndefined();
  });

  describe('when the calculation fails', () => {
    it('gives no preview and the first line of the error, so that the line says ↓5 ↑2, with no other effect', async () => {
      const { git } = gitWith({}, { kind: 'failed', detail: 'fatal: refusing to merge unrelated histories' });
      const reading = await readWorktreeState(git, ACME_201, createRememberedPreviews());
      expect(reading.state.preview).toBeUndefined();
      expect(reading.previewFailure).toBe('fatal: refusing to merge unrelated histories');
      expect(indicatorsOf(reading.state.status, ACME_201, undefined, reading.state.preview).description).toBe('↓5 ↑2');
      expect(reading.state.status).toEqual(await readStatus(ACME_201));
    });

    it('takes the first line of the error that a git port throws in the calculation', async () => {
      const { git } = gitWith({}, new Error('\nfatal: not a git repository\nmore'));
      expect((await readWorktreeState(git, ACME_201, createRememberedPreviews())).previewFailure).toBe('fatal: not a git repository');
    });

    it('takes a git port that throws for a failure of the calculation, and not for a failure of the reading', async () => {
      const { git } = gitWith({}, new Error('spawn git ENOENT'));
      const reading = await readWorktreeState(git, ACME_201, createRememberedPreviews());
      expect(reading.state.preview).toBeUndefined();
      expect(reading.previewFailure).toBe('spawn git ENOENT');
      expect(reading.state.status.kind).toBe('read');
    });
  });

  describe('when the reading of the worktree fails', () => {
    it('gives the status that failed, with no preview, and does not ask git for one', async () => {
      const { git, previews } = gitWith({ [ACME_201]: { kind: 'failed', detail: 'fatal: broken' } });
      expect(await readWorktreeState(git, ACME_201, createRememberedPreviews())).toEqual({ state: { status: { kind: 'failed', detail: 'fatal: broken' }, preview: undefined }, previewFailure: undefined });
      expect(previews).toEqual([]);
    });

    it('takes the first line of the error that a git port throws in the reading', async () => {
      const { git } = gitWith({ [ACME_201]: new Error('\nfatal: not a git repository\nmore') });
      expect((await readWorktreeState(git, ACME_201, createRememberedPreviews())).state.status).toEqual({ kind: 'failed', detail: 'fatal: not a git repository' });
    });

    it('takes a git port that throws for a status that failed, with the message of the error', async () => {
      const { git } = gitWith({ [ACME_201]: new Error('spawn git EACCES') });
      expect((await readWorktreeState(git, ACME_201, createRememberedPreviews())).state).toEqual({ status: { kind: 'failed', detail: 'spawn git EACCES' }, preview: undefined });
    });
  });

  describe('when the commits have not moved', () => {
    it('asks git for the preview of ACME-201 once for two readings in a row, with the same commit of the branch and the same of main', async () => {
      const { git, previews } = gitWith({});
      const remembered = createRememberedPreviews();
      const first = await readWorktreeState(git, ACME_201, remembered);
      const second = await readWorktreeState(git, ACME_201, remembered);
      expect(previews).toEqual([askedFor(ACME_201, await readStatus(ACME_201))]);
      expect(second.state).toEqual(first.state);
      expect(second.state.preview).toEqual({ kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] });
    });

    it('remembers a preview with no conflict as it remembers one with a conflict', async () => {
      const clean = { ...(await readStatus(ACME_101)), localChanges: [] };
      const { git, previews } = gitWith({ [ACME_101]: clean });
      const remembered = createRememberedPreviews();
      await readWorktreeState(git, ACME_101, remembered);
      expect((await readWorktreeState(git, ACME_101, remembered)).state.preview).toEqual({ kind: 'clean' });
      expect(previews).toHaveLength(1);
    });

    it('asks git again in a new window, which remembers nothing', async () => {
      const { git, previews } = gitWith({});
      await readWorktreeState(git, ACME_201, createRememberedPreviews());
      await readWorktreeState(git, ACME_201, createRememberedPreviews());
      expect(previews).toHaveLength(2);
    });

    it('does not mix the previews of two worktrees that are on other commits', async () => {
      const { git, previews } = gitWith({ [ACME_101]: { ...(await readStatus(ACME_101)), localChanges: [] } });
      const remembered = createRememberedPreviews();
      expect((await readWorktreeState(git, ACME_201, remembered)).state.preview).toMatchObject({ kind: 'conflict' });
      expect((await readWorktreeState(git, ACME_101, remembered)).state.preview).toEqual({ kind: 'clean' });
      expect(previews).toHaveLength(2);
    });
  });

  describe('when a commit moves', () => {
    it('asks git again for ACME-201 after a new commit of the branch, and not for the reading after that', async () => {
      const behind = await readStatus(ACME_201);
      const told: Record<string, WorktreeStatus> = {};
      const { git, previews } = gitWith(told);
      const remembered = createRememberedPreviews();
      await readWorktreeState(git, ACME_201, remembered);
      told[ACME_201] = afterCommit(behind);
      await readWorktreeState(git, ACME_201, remembered);
      await readWorktreeState(git, ACME_201, remembered);
      expect(previews).toHaveLength(2);
    });

    it('asks git again for ACME-201 after a fetch moved origin/main, and not for the reading after that', async () => {
      const behind = await readStatus(ACME_201);
      const told: Record<string, WorktreeStatus> = {};
      const { git, previews } = gitWith(told);
      const remembered = createRememberedPreviews();
      await readWorktreeState(git, ACME_201, remembered);
      told[ACME_201] = { ...behind, defaultCommit: 'd'.repeat(40), behindDefault: behind.behindDefault + 1 };
      const moved = await readWorktreeState(git, ACME_201, remembered);
      await readWorktreeState(git, ACME_201, remembered);
      expect(previews).toHaveLength(2);
      expect(indicatorsOf(moved.state.status, ACME_201, undefined, moved.state.preview).description).toBe('↓6 · conflict in 2 files ↑2');
    });
  });

  describe('when the commit of the worktree moves between the reading and the calculation', () => {
    /** A git whose worktree is read at the commit it is on and moves to the next one right after, as a commit or a reset made in that time does; each commit has a preview of its own, and the preview is the one of the commit it is asked for. */
    function movingGit(commits: string[], previewOf: Record<string, ConflictPreviewResult>): { git: GitPort; asked: string[] } {
      const base = createExampleGit(ROOT);
      const asked: string[] = [];
      let now = 0;
      const git: GitPort = {
        ...base,
        async readWorktreeStatus(path) {
          const status = await readStatus(path);
          const read = { ...status, commit: commits[now] ?? '' };
          now = Math.min(now + 1, commits.length - 1);
          return read;
        },
        previewConflicts(_folder, pair) {
          asked.push(pair.commit);
          return Promise.resolve(previewOf[pair.commit] ?? { kind: 'failed', detail: `no preview for ${pair.commit}` });
        },
      };
      return { git, asked };
    }
    const FIRST = 'a'.repeat(40);
    const SECOND = 'b'.repeat(40);
    const CONFLICT: ConflictPreviewResult = { kind: 'conflict', files: ['src/invoices/list.tsx'] };

    it('gives and remembers the preview of the commit that was read, and calculates the next reading of the new commit again', async () => {
      const { git, asked } = movingGit([FIRST, SECOND, SECOND], { [FIRST]: CONFLICT, [SECOND]: { kind: 'clean' } });
      const remembered = createRememberedPreviews();
      expect((await readWorktreeState(git, ACME_201, remembered)).state.preview).toEqual(CONFLICT);
      expect((await readWorktreeState(git, ACME_201, remembered)).state.preview).toEqual({ kind: 'clean' });
      expect((await readWorktreeState(git, ACME_201, remembered)).state.preview).toEqual({ kind: 'clean' });
      expect(asked).toEqual([FIRST, SECOND]);
    });

    it('shows the preview of the old commit, and not one of another moment, when the worktree goes back to it', async () => {
      const { git, asked } = movingGit([FIRST, SECOND, FIRST], { [FIRST]: CONFLICT, [SECOND]: { kind: 'clean' } });
      const remembered = createRememberedPreviews();
      await readWorktreeState(git, ACME_201, remembered);
      await readWorktreeState(git, ACME_201, remembered);
      expect((await readWorktreeState(git, ACME_201, remembered)).state.preview).toEqual(CONFLICT);
      expect(asked).toEqual([FIRST, SECOND]);
    });
  });

  describe('when the calculation fails', () => {
    it('does not remember the failure: the next reading asks git again, and remembers what it says', async () => {
      const base = createExampleGit(ROOT);
      const answers: ConflictPreviewResult[] = [{ kind: 'failed', detail: 'fatal: unable to access the remote' }];
      let asked = 0;
      const git: GitPort = { ...base, previewConflicts: (folder, pair) => (asked++, Promise.resolve(answers.shift() ?? base.previewConflicts(folder, pair))) };
      const remembered = createRememberedPreviews();
      const failed = await readWorktreeState(git, ACME_201, remembered);
      expect(failed.state.preview).toBeUndefined();
      expect(failed.previewFailure).toBe('fatal: unable to access the remote');
      const retried = await readWorktreeState(git, ACME_201, remembered);
      expect(retried.state.preview).toEqual({ kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] });
      expect(retried.previewFailure).toBeUndefined();
      await readWorktreeState(git, ACME_201, remembered);
      expect(asked).toBe(2);
    });

    it('does not remember a git port that throws either', async () => {
      const base = createExampleGit(ROOT);
      let asked = 0;
      const git: GitPort = { ...base, previewConflicts: (folder, pair) => (asked++ === 0 ? Promise.reject(new Error('spawn git ENOENT')) : base.previewConflicts(folder, pair)) };
      const remembered = createRememberedPreviews();
      expect((await readWorktreeState(git, ACME_201, remembered)).previewFailure).toBe('spawn git ENOENT');
      expect((await readWorktreeState(git, ACME_201, remembered)).state.preview).toMatchObject({ kind: 'conflict' });
    });
  });
});
