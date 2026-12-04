import { describe, expect, it } from 'vitest';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { indicatorsOf } from './indicators.ts';
import type { ConflictPreview, WorktreeStatus } from './ports.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** A worktree on a branch that the remote has, level with everything. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    ...changes,
  };
}

describe('the indicators of a worktree', () => {
  it('has an empty description, with no space, when the worktree is level with everything', () => {
    expect(indicatorsOf(status())).toEqual({ description: '', severity: undefined, tooltip: [] });
  });

  it('writes the four pieces as ↓3 ⇣4 from remote ↑2 ●1, in that order and with one space between them', () => {
    expect(indicatorsOf(status({ behindDefault: 3, behindRemote: 4, unpushed: 2, localChanges: changedFiles(1) })).description).toBe('↓3 ⇣4 from remote ↑2 ●1');
  });

  it.each([
    ['behind the default', { behindDefault: 3 }, '↓3'],
    ['behind its own remote branch', { behindRemote: 4 }, '⇣4 from remote'],
    ['with commits not pushed', { unpushed: 2 }, '↑2'],
    ['with local changes', { localChanges: changedFiles(2) }, '●2'],
    ['on a branch that is not on the remote, with no new commit', { localOnly: true }, 'local only'],
  ])('writes only the piece of a worktree that is %s', (_name, changes, description) => {
    expect(indicatorsOf(status(changes)).description).toBe(description);
  });

  it('writes local only in the place of the ↑, with no ↑, whether the branch has new commits or none', () => {
    expect(indicatorsOf(status({ localOnly: true, unpushed: 0, localChanges: changedFiles(1) })).description).toBe('local only ●1');
    expect(indicatorsOf(status({ localOnly: true, unpushed: 3, localChanges: changedFiles(1) })).description).toBe('local only ●1');
    expect(indicatorsOf(status({ behindDefault: 2, localOnly: true, unpushed: 3 })).description).toBe('↓2 local only');
  });

  describe('a shallow clone', () => {
    it('writes only ●1 shallow, with no ↓, ⇣ or ↑, when it has commits not pushed and a changed file', () => {
      expect(indicatorsOf(status({ shallow: true, behindDefault: 3, behindRemote: 4, unpushed: 2, localChanges: changedFiles(1) })).description).toBe('●1 shallow');
    });

    it('writes no local only, even on a branch that the remote has not got', () => {
      expect(indicatorsOf(status({ shallow: true, localOnly: true, unpushed: 2, localChanges: changedFiles(1) })).description).toBe('●1 shallow');
    });

    it('writes only shallow, in attention, when nothing is changed', () => {
      expect(indicatorsOf(status({ shallow: true, localOnly: true }))).toEqual({
        description: 'shallow',
        severity: 'attention',
        tooltip: ['Shallow clone: behind counts unavailable'],
      });
    });

    it('says only the ● and the shallow lines in the tooltip, with no line for the lines that are hidden', () => {
      expect(indicatorsOf(status({ shallow: true, behindDefault: 3, behindRemote: 4, unpushed: 2, localOnly: true, localChanges: changedFiles(2) })).tooltip).toEqual([
        '2 files with local changes',
        'Shallow clone: behind counts unavailable',
      ]);
    });

    it('says no line about an unknown default, because the shallow line already says why the ↓ is missing', () => {
      expect(indicatorsOf(status({ shallow: true, defaultBranch: undefined })).tooltip).toEqual(['Shallow clone: behind counts unavailable']);
    });
  });

  describe('a default branch that is unknown', () => {
    it('writes no ↓ and puts the line about the default branch in the tooltip, in the place of the ↓ line', () => {
      expect(indicatorsOf(status({ defaultBranch: undefined, behindRemote: 4, unpushed: 2, localChanges: changedFiles(1) }))).toEqual({
        description: '⇣4 from remote ↑2 ●1',
        severity: 'attention',
        tooltip: [
          'Default branch unknown: behind count unavailable',
          '4 commits behind its remote branch',
          '2 commits not pushed',
          '1 file with local changes',
        ],
      });
    });

    it('does not paint the label for it', () => {
      expect(indicatorsOf(status({ defaultBranch: undefined }))).toEqual({
        description: '',
        severity: undefined,
        tooltip: ['Default branch unknown: behind count unavailable'],
      });
    });

    it('does not say the line when the default is known, even with nothing behind it', () => {
      expect(indicatorsOf(status({ defaultBranch: 'master' })).tooltip).toEqual([]);
    });
  });

  describe('a detached HEAD', () => {
    const detached = { branch: { kind: 'detachedHead' } as const };

    it('keeps ↓, ↑ and ● and has no ⇣ and no local only', () => {
      expect(indicatorsOf(status({ ...detached, behindDefault: 3, unpushed: 2, localChanges: changedFiles(1) })).description).toBe('↓3 ↑2 ●1');
    });

    it('has no ⇣ even if it was given a count, and no local only', () => {
      expect(indicatorsOf(status({ ...detached, behindRemote: 4, localOnly: true })).description).toBe('');
    });

    it('says the lines of the pieces that are there', () => {
      expect(indicatorsOf(status({ ...detached, behindDefault: 1, unpushed: 1, localChanges: changedFiles(1) })).tooltip).toEqual([
        '1 commit behind main',
        '1 commit not pushed',
        '1 file with local changes',
      ]);
    });
  });

  describe('the severity that paints the label', () => {
    it('is attention when the worktree is behind the default', () => {
      expect(indicatorsOf(status({ behindDefault: 1 })).severity).toBe('attention');
    });

    it('is attention when the worktree is behind its own remote branch', () => {
      expect(indicatorsOf(status({ behindRemote: 1 })).severity).toBe('attention');
    });

    it('is attention for a shallow clone', () => {
      expect(indicatorsOf(status({ shallow: true })).severity).toBe('attention');
    });

    it('is none for ↑2 ●1, which is work in progress and not a problem', () => {
      expect(indicatorsOf(status({ unpushed: 2, localChanges: changedFiles(1) })).severity).toBeUndefined();
    });

    it('is none for local only', () => {
      expect(indicatorsOf(status({ localOnly: true })).severity).toBeUndefined();
    });
  });

  describe('the tooltip, one line for each piece, in the order of the pieces', () => {
    it('says each piece in full, with the name of the default branch', () => {
      expect(indicatorsOf(status({ behindDefault: 3, behindRemote: 4, unpushed: 2, localChanges: changedFiles(5) })).tooltip).toEqual([
        '3 commits behind main',
        '4 commits behind its remote branch',
        '2 commits not pushed',
        '5 files with local changes',
      ]);
    });

    it('says the singular for one commit and one file', () => {
      expect(indicatorsOf(status({ behindDefault: 1, behindRemote: 1, unpushed: 1, localChanges: changedFiles(1) })).tooltip).toEqual([
        '1 commit behind main',
        '1 commit behind its remote branch',
        '1 commit not pushed',
        '1 file with local changes',
      ]);
    });

    it('takes the name of the default branch from the repo, so that master says master', () => {
      expect(indicatorsOf(status({ defaultBranch: 'master', behindDefault: 2 })).tooltip).toEqual(['2 commits behind master']);
    });

    it('says that the branch is not on the remote yet for local only', () => {
      expect(indicatorsOf(status({ localOnly: true, localChanges: changedFiles(2) })).tooltip).toEqual(['Branch not on the remote yet', '2 files with local changes']);
    });

    it('says what a shallow clone cannot count, and leaves out the behind lines', () => {
      expect(indicatorsOf(status({ shallow: true, behindDefault: 3, localChanges: changedFiles(2) })).tooltip).toEqual(['2 files with local changes', 'Shallow clone: behind counts unavailable']);
    });
  });

  it('shows nothing for a reading that failed', () => {
    expect(indicatorsOf({ kind: 'failed', detail: 'fatal: broken' })).toEqual({ description: '', severity: undefined, tooltip: [] });
  });

  describe('a repo whose last fetch failed, so that it has no access', () => {
    const noAccess = { detail: "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository" };

    it('writes no access alone for a worktree that is level with everything, in error, with the first line of the error in the tooltip', () => {
      expect(indicatorsOf(status(), noAccess)).toEqual({ description: 'no access', severity: 'error', tooltip: [noAccess.detail] });
    });

    it('writes no access last, after every other piece', () => {
      expect(indicatorsOf(status({ behindDefault: 3, behindRemote: 4, unpushed: 2, localChanges: changedFiles(1) }), noAccess).description).toBe('↓3 ⇣4 from remote ↑2 ●1 no access');
      expect(indicatorsOf(status({ localOnly: true }), noAccess).description).toBe('local only no access');
    });

    it('has the severity error even when a piece of attention is there, because error wins over attention', () => {
      expect(indicatorsOf(status({ behindDefault: 3 }), noAccess).severity).toBe('error');
    });

    it('says the line of the error after the lines of the pieces in the tooltip', () => {
      expect(indicatorsOf(status({ behindDefault: 1, localChanges: changedFiles(2) }), noAccess).tooltip).toEqual(['1 commit behind main', '2 files with local changes', noAccess.detail]);
    });

    it('writes no access after shallow in a shallow clone, as ●1 shallow no access, because it is no count that would come out wrong', () => {
      expect(indicatorsOf(status({ shallow: true, localChanges: changedFiles(1) }), noAccess)).toEqual({
        description: '●1 shallow no access',
        severity: 'error',
        tooltip: ['1 file with local changes', 'Shallow clone: behind counts unavailable', noAccess.detail],
      });
    });

    it('shows nothing for a reading that failed, even for a repo with no access, because there is no worktree read to put the piece in', () => {
      expect(indicatorsOf({ kind: 'failed', detail: 'fatal: broken' }, noAccess)).toEqual({ description: '', severity: undefined, tooltip: [] });
    });

    it('writes nothing of it for a repo whose fetch did not fail', () => {
      expect(indicatorsOf(status({ behindDefault: 3 }), undefined)).toEqual(indicatorsOf(status({ behindDefault: 3 })));
    });
  });

  describe('the preview of a conflict', () => {
    const clean: ConflictPreview = { kind: 'clean' };
    const conflict = (...files: string[]): ConflictPreview => ({ kind: 'conflict', files });
    const noAccess = { detail: "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository" };

    it('writes ↓3 · no conflicts in attention, with the line ending in no conflicts expected, for a preview that is clean', () => {
      expect(indicatorsOf(status({ behindDefault: 3, unpushed: 1 }), undefined, clean)).toEqual({
        description: '↓3 · no conflicts ↑1',
        severity: 'attention',
        tooltip: ['3 commits behind main, no conflicts expected', '1 commit not pushed'],
      });
    });

    it('writes ↓5 · conflict in 2 files in error, with the line ending in a colon and a path for each file below it', () => {
      expect(indicatorsOf(status({ behindDefault: 5, unpushed: 2 }), undefined, conflict('src/invoices/filters.tsx', 'src/invoices/list.tsx'))).toEqual({
        description: '↓5 · conflict in 2 files ↑2',
        severity: 'error',
        tooltip: ['5 commits behind main, conflict in 2 files:', 'src/invoices/filters.tsx', 'src/invoices/list.tsx', '2 commits not pushed'],
      });
    });

    it('writes conflict in 1 file, and 1 commit behind main, conflict in 1 file:, for a conflict in one file', () => {
      expect(indicatorsOf(status({ behindDefault: 1 }), undefined, conflict('src/late-fee.ts'))).toEqual({
        description: '↓1 · conflict in 1 file',
        severity: 'error',
        tooltip: ['1 commit behind main, conflict in 1 file:', 'src/late-fee.ts'],
      });
    });

    it('says all of 40 files in conflict in the tooltip, in the order git gave them, with no cut', () => {
      const files = Array.from({ length: 40 }, (_, index) => `src/module-${String(40 - index).padStart(2, '0')}/index.ts`);
      const { description, tooltip } = indicatorsOf(status({ behindDefault: 5 }), undefined, conflict(...files));
      expect(description).toBe('↓5 · conflict in 40 files');
      expect(tooltip).toEqual(['5 commits behind main, conflict in 40 files:', ...files]);
    });

    it('says the whole path of each file, so that two index.ts of different folders are told apart', () => {
      expect(indicatorsOf(status({ behindDefault: 2 }), undefined, conflict('src/billing/index.ts', 'src/invoices/index.ts')).tooltip).toEqual([
        '2 commits behind main, conflict in 2 files:',
        'src/billing/index.ts',
        'src/invoices/index.ts',
      ]);
    });

    it('keeps the piece the first one, before ⇣, ↑ and ●, and no access the last one, with the label in error', () => {
      expect(indicatorsOf(status({ behindDefault: 5, behindRemote: 1, unpushed: 2 }), noAccess, conflict('a.ts', 'b.ts')).description).toBe('↓5 · conflict in 2 files ⇣1 from remote ↑2 no access');
      expect(indicatorsOf(status({ behindDefault: 5, unpushed: 2 }), noAccess, conflict('a.ts', 'b.ts'))).toEqual({
        description: '↓5 · conflict in 2 files ↑2 no access',
        severity: 'error',
        tooltip: ['5 commits behind main, conflict in 2 files:', 'a.ts', 'b.ts', '2 commits not pushed', noAccess.detail],
      });
    });

    it('keeps the label in attention, with no access in error over it, for a preview that is clean', () => {
      expect(indicatorsOf(status({ behindDefault: 3 }), undefined, clean).severity).toBe('attention');
      expect(indicatorsOf(status({ behindDefault: 3 }), noAccess, clean).description).toBe('↓3 · no conflicts no access');
    });

    it('writes the preview of a worktree on a detached HEAD, with ↓3 · no conflicts and no more', () => {
      expect(indicatorsOf(status({ branch: { kind: 'detachedHead' }, behindDefault: 3 }), undefined, clean)).toEqual({
        description: '↓3 · no conflicts',
        severity: 'attention',
        tooltip: ['3 commits behind main, no conflicts expected'],
      });
    });

    it('writes only ↓5 ↑2, as with no preview, when there is none to give', () => {
      expect(indicatorsOf(status({ behindDefault: 5, unpushed: 2 }), undefined, undefined)).toEqual(indicatorsOf(status({ behindDefault: 5, unpushed: 2 })));
      expect(indicatorsOf(status({ behindDefault: 5, unpushed: 2 })).description).toBe('↓5 ↑2');
    });

    it('writes nothing of the preview for a worktree that is not behind the default branch', () => {
      expect(indicatorsOf(status({ behindDefault: 0 }), undefined, clean)).toEqual({ description: '', severity: undefined, tooltip: [] });
    });

    it('writes nothing of the preview for a shallow clone, where it would be wrong', () => {
      expect(indicatorsOf(status({ shallow: true, behindDefault: 3 }), undefined, clean).description).toBe('shallow');
    });
  });
});
