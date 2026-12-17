import { describe, expect, it } from 'vitest';
import type { WorktreeStatus } from './ports.ts';
import { abortUpdateApplies, abortUpdateConfirmation, abortUpdateRefused, type UpdateTarget } from './update.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The worktree of ACME-201, on its branch, 5 commits behind the default with 2 commits not pushed, and no merge in progress. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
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
    ...changes,
  };
}

const CONFLICTED = [
  { path: 'src/invoices/filters.tsx', oldPath: undefined, code: 'UU' },
  { path: 'src/invoices/list.tsx', oldPath: undefined, code: 'UU' },
];

const PRIMARY: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };
const EXTRA: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/web-app', repo: 'web-app', shortKey: '101', extra: true };

describe('when the Abort update applies to a worktree', () => {
  it.each<[string, WorktreeStatus | undefined, boolean]>([
    ['a merge in progress with files in conflict', status({ merging: true, localChanges: CONFLICTED }), true],
    ['a merge in progress ready to finish', status({ merging: true }), true],
    ['a merge in progress in a shallow clone', status({ merging: true, localChanges: CONFLICTED, shallow: true }), true],
    ['a merge in progress on a detached HEAD', status({ merging: true, branch: { kind: 'detachedHead' } }), true],
    ['no merge in progress, behind the default', status(), false],
    ['no merge in progress, with files git gives as not merged', status({ localChanges: CONFLICTED }), false],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }, false],
    ['a reading that did not arrive yet, or a Sub-task with no worktree', undefined, false],
  ])('is decided for %s', (_name, reading, applies) => {
    expect(abortUpdateApplies(reading)).toBe(applies);
  });
});

describe('the confirmation of the Abort update', () => {
  it('asks Abort the update of 201?, with the detail of what is lost and the button Abort update, for the primary worktree of ACME-201', () => {
    expect(abortUpdateConfirmation(PRIMARY, status({ merging: true, localChanges: CONFLICTED }))).toEqual({
      title: 'Abort the update of 201?',
      detail: 'Discards the merge in progress, including the files already resolved.',
      button: 'Abort update',
    });
  });

  it('puts the repo in the title for an extra worktree: Abort the update of 101 web-app?', () => {
    expect(abortUpdateConfirmation(EXTRA, status({ merging: true }))?.title).toBe('Abort the update of 101 web-app?');
  });

  it('asks nothing when the reading of the click says no merge is in progress, or failed', () => {
    expect(abortUpdateConfirmation(PRIMARY, status())).toBeUndefined();
    expect(abortUpdateConfirmation(PRIMARY, { kind: 'failed', detail: 'fatal: not a git repository' })).toBeUndefined();
    expect(abortUpdateConfirmation(PRIMARY, undefined)).toBeUndefined();
  });
});

describe('the error notice of an Abort update that git refused', () => {
  it('says Abort failed in {repo} ({shortKey}) with the first line of the error that is not a hint, and the button Show output', () => {
    const output = 'hint: something to try\nerror: Entry \'src/invoices/list.tsx\' not uptodate. Cannot merge.\nfatal: Could not reset index file to revision \'HEAD\'.';
    expect(abortUpdateRefused(PRIMARY, { output })).toEqual({
      text: "Abort failed in web-app (201). error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.",
      button: 'Show output',
      outputLine: "/workspace/z-tickets/ACME-200/ACME-201/web-app: error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.",
      moreOutputLines: ["error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.", "fatal: Could not reset index file to revision 'HEAD'."],
    });
  });

  it('says the repo of the extra worktree, Abort failed in web-app (101)', () => {
    expect(abortUpdateRefused(EXTRA, { output: 'fatal: There is no merge to abort (MERGE_HEAD missing).' }).text).toBe('Abort failed in web-app (101). fatal: There is no merge to abort (MERGE_HEAD missing).');
  });

  it('says git failed, with only the line of the folder in the channel, for an error of nothing but hints or of nothing at all', () => {
    for (const output of ['', 'hint: only a hint']) {
      expect(abortUpdateRefused(PRIMARY, { output })).toEqual({ text: 'Abort failed in web-app (201). git failed', button: 'Show output', outputLine: `${PRIMARY.worktree}: git failed`, moreOutputLines: [] });
    }
  });

  it('takes the user and the password of an address out of the notice and of the channel', () => {
    const warning = abortUpdateRefused(PRIMARY, { output: "fatal: unable to access 'https://usuario:segredo@host/r.git/': error 401" });
    expect(JSON.stringify(warning)).not.toMatch(/usuario|segredo/);
  });
});
