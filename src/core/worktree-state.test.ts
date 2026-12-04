import { describe, expect, it } from 'vitest';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { indicatorsOf } from './indicators.ts';
import type { ConflictPreviewResult, GitPort, WorktreeStatus } from './ports.ts';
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
    async previewConflicts(folder, defaultBranch) {
      previews.push(`${folder} against ${defaultBranch}`);
      if (preview instanceof Error) throw preview;
      return preview ?? base.previewConflicts(folder, defaultBranch);
    },
  };
  return { git, previews };
}

async function readStatus(path: string): Promise<Read> {
  const status = await createExampleGit(ROOT).readWorktreeStatus(path);
  if (status.kind !== 'read') throw new Error(status.detail);
  return status;
}

describe('the reading of a worktree with the preview of its conflict', () => {
  it('gives the status and the preview of a clean worktree that is behind, together: ACME-201 has a conflict in 2 files', async () => {
    const { git, previews } = gitWith({});
    const reading = await readWorktreeState(git, ACME_201);
    expect(reading.state).toEqual({ status: await readStatus(ACME_201), preview: { kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] } });
    expect(reading.previewFailure).toBeUndefined();
    expect(previews).toEqual([`${ACME_201} against main`]);
  });

  it('gives a clean preview for a clean worktree that is behind with nothing in conflict', async () => {
    const { git } = gitWith({ [ACME_101]: { ...(await readStatus(ACME_101)), localChanges: [] } });
    expect((await readWorktreeState(git, ACME_101)).state.preview).toEqual({ kind: 'clean' });
  });

  it('leaves a worktree with local changes with no preview, and does not ask git for one: ACME-101 with two staged files', async () => {
    const { git, previews } = gitWith({});
    const reading = await readWorktreeState(git, ACME_101);
    expect(reading.state.preview).toBeUndefined();
    expect(indicatorsOf(reading.state.status).description).toBe('↓3 ●2');
    expect(previews).toEqual([]);
  });

  it('does not ask git for the preview of a worktree that is not behind the default branch: ACME-202', async () => {
    const { git, previews } = gitWith({});
    expect((await readWorktreeState(git, ACME_202)).state.preview).toBeUndefined();
    expect(previews).toEqual([]);
  });

  it('does not ask git for the preview of a worktree of a shallow clone, nor of one whose default branch is unknown', async () => {
    const behind = await readStatus(ACME_201);
    const { git, previews } = gitWith({ [ACME_201]: { ...behind, shallow: true }, [ACME_101]: { ...behind, defaultBranch: undefined, behindDefault: 0 } });
    expect((await readWorktreeState(git, ACME_201)).state.preview).toBeUndefined();
    expect((await readWorktreeState(git, ACME_101)).state.preview).toBeUndefined();
    expect(previews).toEqual([]);
  });

  it('asks git for the preview of a clean worktree on a detached HEAD that is behind: ↓3 · no conflicts', async () => {
    const behind = { ...(await readStatus(ACME_101)), branch: { kind: 'detachedHead' } as const, localChanges: [] };
    const { git, previews } = gitWith({ [ACME_101]: behind });
    const { state } = await readWorktreeState(git, ACME_101);
    expect(previews).toEqual([`${ACME_101} against main`]);
    expect(indicatorsOf(state.status, undefined, state.preview).description).toBe('↓3 · no conflicts');
  });

  it('asks git against the default branch the clone says, not against main', async () => {
    const behind = { ...(await readStatus(ACME_201)), defaultBranch: 'trunk' };
    const { git, previews } = gitWith({ [ACME_201]: behind });
    await readWorktreeState(git, ACME_201);
    expect(previews).toEqual([`${ACME_201} against trunk`]);
  });

  it('leaves ACME-201 with two changed files with no preview', async () => {
    const { git } = gitWith({ [ACME_201]: { ...(await readStatus(ACME_201)), localChanges: changedFiles(2) } });
    expect((await readWorktreeState(git, ACME_201)).state.preview).toBeUndefined();
  });

  describe('when the calculation fails', () => {
    it('gives no preview and the first line of the error, so that the line says ↓5 ↑2, with no other effect', async () => {
      const { git } = gitWith({}, { kind: 'failed', detail: 'fatal: refusing to merge unrelated histories' });
      const reading = await readWorktreeState(git, ACME_201);
      expect(reading.state.preview).toBeUndefined();
      expect(reading.previewFailure).toBe('fatal: refusing to merge unrelated histories');
      expect(indicatorsOf(reading.state.status, undefined, reading.state.preview).description).toBe('↓5 ↑2');
      expect(reading.state.status).toEqual(await readStatus(ACME_201));
    });

    it('takes a git port that throws for a failure of the calculation, and not for a failure of the reading', async () => {
      const { git } = gitWith({}, new Error('spawn git ENOENT'));
      const reading = await readWorktreeState(git, ACME_201);
      expect(reading.state.preview).toBeUndefined();
      expect(reading.previewFailure).toBe('spawn git ENOENT');
      expect(reading.state.status.kind).toBe('read');
    });
  });

  describe('when the reading of the worktree fails', () => {
    it('gives the status that failed, with no preview, and does not ask git for one', async () => {
      const { git, previews } = gitWith({ [ACME_201]: { kind: 'failed', detail: 'fatal: broken' } });
      expect(await readWorktreeState(git, ACME_201)).toEqual({ state: { status: { kind: 'failed', detail: 'fatal: broken' }, preview: undefined }, previewFailure: undefined });
      expect(previews).toEqual([]);
    });

    it('takes a git port that throws for a status that failed, with the message of the error', async () => {
      const { git } = gitWith({ [ACME_201]: new Error('spawn git EACCES') });
      expect((await readWorktreeState(git, ACME_201)).state).toEqual({ status: { kind: 'failed', detail: 'spawn git EACCES' }, preview: undefined });
    });
  });
});
