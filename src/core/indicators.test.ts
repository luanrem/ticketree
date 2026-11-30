import { describe, expect, it } from 'vitest';
import { indicatorsOf } from './indicators.ts';
import type { WorktreeStatus } from './ports.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** A worktree on a branch that the remote has, level with everything. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-101-late-fee' },
    defaultBranch: 'main',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: 0,
    shallow: false,
    ...changes,
  };
}

describe('the indicators of a worktree', () => {
  it('has an empty description, with no space, when the worktree is level with everything', () => {
    expect(indicatorsOf(status())).toEqual({ description: '', severity: undefined, tooltip: [] });
  });

  it('writes the four pieces as ↓3 ⇣4 from remote ↑2 ●1, in that order and with one space between them', () => {
    expect(indicatorsOf(status({ behindDefault: 3, behindRemote: 4, unpushed: 2, localChanges: 1 })).description).toBe('↓3 ⇣4 from remote ↑2 ●1');
  });

  it.each([
    ['behind the default', { behindDefault: 3 }, '↓3'],
    ['behind its own remote branch', { behindRemote: 4 }, '⇣4 from remote'],
    ['with commits not pushed', { unpushed: 2 }, '↑2'],
    ['with local changes', { localChanges: 2 }, '●2'],
    ['on a branch that is not on the remote, with no new commit', { localOnly: true }, 'local only'],
  ])('writes only the piece of a worktree that is %s', (_name, changes, description) => {
    expect(indicatorsOf(status(changes)).description).toBe(description);
  });

  it('writes local only in the place of the ↑, with no ↑, whether the branch has new commits or none', () => {
    expect(indicatorsOf(status({ localOnly: true, unpushed: 0, localChanges: 1 })).description).toBe('local only ●1');
    expect(indicatorsOf(status({ localOnly: true, unpushed: 3, localChanges: 1 })).description).toBe('local only ●1');
    expect(indicatorsOf(status({ behindDefault: 2, localOnly: true, unpushed: 3 })).description).toBe('↓2 local only');
  });

  it('hides ↓ and ⇣ of a shallow clone and writes shallow after the ●', () => {
    expect(indicatorsOf(status({ shallow: true, behindDefault: 3, behindRemote: 4, localChanges: 1 })).description).toBe('●1 shallow');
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
      expect(indicatorsOf(status({ unpushed: 2, localChanges: 1 })).severity).toBeUndefined();
    });

    it('is none for local only', () => {
      expect(indicatorsOf(status({ localOnly: true })).severity).toBeUndefined();
    });
  });

  describe('the tooltip, one line for each piece, in the order of the pieces', () => {
    it('says each piece in full, with the name of the default branch', () => {
      expect(indicatorsOf(status({ behindDefault: 3, behindRemote: 4, unpushed: 2, localChanges: 5 })).tooltip).toEqual([
        '3 commits behind main',
        '4 commits behind its remote branch',
        '2 commits not pushed',
        '5 files with local changes',
      ]);
    });

    it('says the singular for one commit and one file', () => {
      expect(indicatorsOf(status({ behindDefault: 1, behindRemote: 1, unpushed: 1, localChanges: 1 })).tooltip).toEqual([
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
      expect(indicatorsOf(status({ localOnly: true, localChanges: 2 })).tooltip).toEqual(['Branch not on the remote yet', '2 files with local changes']);
    });

    it('says what a shallow clone cannot count, and leaves out the behind lines', () => {
      expect(indicatorsOf(status({ shallow: true, behindDefault: 3, localChanges: 2 })).tooltip).toEqual(['2 files with local changes', 'Shallow clone: behind counts unavailable']);
    });
  });

  it('shows nothing for a reading that failed', () => {
    expect(indicatorsOf({ kind: 'failed', detail: 'fatal: broken' })).toEqual({ description: '', severity: undefined, tooltip: [] });
  });
});
