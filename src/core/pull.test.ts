import { describe, expect, it } from 'vitest';
import { indicatorsOf } from './indicators.ts';
import type { WorktreeStatus } from './ports.ts';
import { pullApplies } from './pull.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** A worktree on a branch that the remote has, level with everything. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-202-filter-types' },
    defaultBranch: 'main',
    commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42',
    defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
    behindDefault: 0,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    ...changes,
  };
}

const CASES: [string, WorktreeStatus | undefined, boolean][] = [
  ['4 commits behind its own remote branch', status({ behindRemote: 4 }), true],
  ['1 commit behind its own remote branch', status({ behindRemote: 1 }), true],
  ['behind its own remote branch with commits not pushed, a diverged branch', status({ behindRemote: 4, unpushed: 2 }), true],
  ['behind its own remote branch with local changes', status({ behindRemote: 4, localChanges: [{ path: 'src/filters.ts', oldPath: undefined, code: ' M' }] }), true],
  ['behind its own remote branch and behind the default', status({ behindRemote: 4, behindDefault: 3 }), true],
  ['level with its own remote branch', status({ behindRemote: 0 }), false],
  ['level with its remote branch, with commits not pushed', status({ unpushed: 2 }), false],
  ['a shallow clone, which counts nothing', status({ behindRemote: 4, shallow: true }), false],
  ['a detached HEAD', status({ branch: { kind: 'detachedHead' }, behindRemote: 4 }), false],
  ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }, false],
  ['a reading that did not arrive yet, or a Sub-task with no worktree', undefined, false],
];

describe('when the Pull applies to a worktree', () => {
  it.each(CASES)('is decided for %s', (_name, reading, applies) => {
    expect(pullApplies(reading)).toBe(applies);
  });

  it('applies exactly when the indicators of the worktree show the ⇣ piece', () => {
    for (const [name, reading] of CASES) {
      if (reading === undefined) continue;
      expect(pullApplies(reading), name).toBe(indicatorsOf(reading).description.includes('⇣'));
    }
  });

  it('does not depend on the repo being out of access, which the indicators add as a piece of their own', () => {
    const behind = status({ behindRemote: 4 });
    expect(indicatorsOf(behind, { detail: 'fatal: nope' }).description).toBe('⇣4 from remote no access');
    expect(pullApplies(behind)).toBe(true);
  });
});
