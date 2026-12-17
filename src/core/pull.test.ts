import { describe, expect, it } from 'vitest';
import { indicatorsOf } from './indicators.ts';
import type { WorktreeStatus } from './ports.ts';
import { pullApplies, pullRefused, type PullTarget } from './pull.ts';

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
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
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
  ['a merge in progress, behind its own remote branch', status({ behindRemote: 4, merging: true }), false],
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
      expect(pullApplies(reading), name).toBe(indicatorsOf(reading, TARGET.worktree).description.includes('⇣'));
    }
  });

  it('does not depend on the repo being out of access, which the indicators add as a piece of their own', () => {
    const behind = status({ behindRemote: 4 });
    expect(indicatorsOf(behind, TARGET.worktree, { detail: 'fatal: nope' }).description).toBe('⇣4 from remote no access');
    expect(pullApplies(behind)).toBe(true);
  });
});

const TARGET: PullTarget = { worktree: '/workspace/z-tickets/ACME-200/ACME-202/shared-types', repo: 'shared-types', shortKey: '202' };

const FAST_FORWARD_HINTS = [
  "hint: Diverging branches can't be fast-forwarded, you need to either:",
  'hint:',
  'hint: \tgit merge --no-ff',
  'hint:',
  'hint: or:',
  'hint:',
  'hint: \tgit rebase',
  'hint:',
  'hint: Disable this message with "git config advice.diverging false"',
].join('\n');

const REFUSALS: [string, string, string, string[]][] = [
  ['a local commit that the remote does not have, with the hints before the error', `${FAST_FORWARD_HINTS}\nfatal: Not possible to fast-forward, aborting.`, 'fatal: Not possible to fast-forward, aborting.', ['fatal: Not possible to fast-forward, aborting.']],
  [
    'a file that was created and not added, with the files in the lines below',
    'error: The following untracked working tree files would be overwritten by merge:\n\tdocs/filters.md\nPlease move or remove them before you merge.\nAborting',
    'error: The following untracked working tree files would be overwritten by merge:',
    ['error: The following untracked working tree files would be overwritten by merge:', '\tdocs/filters.md', 'Please move or remove them before you merge.', 'Aborting'],
  ],
  [
    'a file in the stage, with the files in the lines below',
    'error: Your local changes to the following files would be overwritten by merge:\n\tdocs/filters.md\nPlease commit your changes or stash them before you merge.\nAborting\n',
    'error: Your local changes to the following files would be overwritten by merge:',
    ['error: Your local changes to the following files would be overwritten by merge:', '\tdocs/filters.md', 'Please commit your changes or stash them before you merge.', 'Aborting'],
  ],
  ['a worktree on no branch', 'detached HEAD', 'detached HEAD', ['detached HEAD']],
  [
    'an error with a user and a password in an address',
    "fatal: unable to access 'https://usuario:segredo@host/r.git/': Could not resolve host: host\nfatal: could not read Password for 'https://usuario:segredo@host': terminal prompts disabled",
    "fatal: unable to access 'https://host/r.git/': Could not resolve host: host",
    ["fatal: unable to access 'https://host/r.git/': Could not resolve host: host", "fatal: could not read Password for 'https://host': terminal prompts disabled"],
  ],
];

describe('the notice of a Pull that git refused', () => {
  it.each(REFUSALS)('says Pull failed in the repo and the short key, and the first line that is not a hint, for %s', (_name, output, first) => {
    const warning = pullRefused(TARGET, { output });
    expect(warning.text).toBe(`Pull failed in shared-types (202). ${first}`);
    expect(warning.button).toBe('Show output');
  });

  it('gives a local commit the text Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.', () => {
    const warning = pullRefused(TARGET, { output: `${FAST_FORWARD_HINTS}\nfatal: Not possible to fast-forward, aborting.` });
    expect(warning.text).toBe('Pull failed in shared-types (202). fatal: Not possible to fast-forward, aborting.');
  });

  it.each(REFUSALS)(
    'writes the folder and the first line, and then the whole error with no hint, one line each, for %s',
    (_name, output, first, lines) => {
      const warning = pullRefused(TARGET, { output });
      expect(warning.outputLine).toBe(`${TARGET.worktree}: ${first}`);
      expect(warning.moreOutputLines).toEqual(lines);
    },
  );

  it('keeps the files that blocked the Pull in the lines of the output channel', () => {
    const warning = pullRefused(TARGET, {
      output: 'error: Your local changes to the following files would be overwritten by merge:\n\tdocs/filters.md\nPlease commit your changes or stash them before you merge.\nAborting',
    });
    expect(warning.moreOutputLines?.some((line) => line.includes('docs/filters.md'))).toBe(true);
  });

  it('takes the user and the password of an address out of the text and of every line of the output channel', () => {
    const warning = pullRefused(TARGET, { output: 'fatal: unable to access https://usuario:segredo@host/r.git' });
    expect(warning.text).toBe('Pull failed in shared-types (202). fatal: unable to access https://host/r.git');
    expect([warning.text, warning.outputLine, ...(warning.moreOutputLines ?? [])].join('\n')).not.toMatch(/usuario|segredo/);
  });

  it.each([
    ['nothing but hints', 'hint: one\nhint:\nhint: two'],
    ['nothing at all', ''],
    ['nothing but blank lines', '  \n\r\n'],
  ])('says git failed and writes nothing under the folder line when the whole error is %s', (_name, output) => {
    const warning = pullRefused(TARGET, { output });
    expect(warning.text).toBe('Pull failed in shared-types (202). git failed');
    expect(warning.outputLine).toBe(`${TARGET.worktree}: git failed`);
    expect(warning.moreOutputLines).toEqual([]);
  });

  it('leaves the hints and the blank lines at the ends of the error out of the lines of the output channel', () => {
    const warning = pullRefused(TARGET, { output: `\n  \nhint: one\nfatal: refused\n\nAborting\n\n` });
    expect(warning.moreOutputLines).toEqual(['fatal: refused', '', 'Aborting']);
  });

  it('reads an error whose lines end at a carriage return and a line feed, and a hint that has a space before it', () => {
    const warning = pullRefused(TARGET, { output: '  hint: one\r\nfatal: refused\r\nAborting\r\n' });
    expect(warning.text).toBe('Pull failed in shared-types (202). fatal: refused');
    expect(warning.moreOutputLines).toEqual(['fatal: refused', 'Aborting']);
  });
});
