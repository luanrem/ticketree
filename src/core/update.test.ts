import { describe, expect, it } from 'vitest';
import type { AbortMergeResult, ConflictPreview, FinishMergeResult, MergeDefaultResult, UndoMergeResult, WorktreeStatus } from './ports.ts';
import type { UpdatePoint } from './update-point.ts';
import { createUpdateQueue } from './update-queue.ts';
import {
  abortUpdate,
  abortUpdateApplies,
  abortUpdateConfirmation,
  abortUpdateRefused,
  finishUpdate,
  finishUpdateApplies,
  finishUpdateRefused,
  type AbortUpdatePorts,
  type FinishUpdatePorts,
  type UndoUpdatePorts,
  type UpdatePorts,
  type UpdateTarget,
  undoUpdate,
  undoUpdateApplies,
  undoUpdateConfirmation,
  undoUpdateRefused,
  update,
  updateApplies,
  updateConfirmation,
  updateRefused,
  updateUnavailableLines,
} from './update.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The commit of `status()`, which the Update starts from, and that of the merge an Update made on top of it. */
const BEFORE = '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21';
const MERGE_COMMIT = '5d7f9b1c3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c32';

/** The Update point of ACME-201 kept before its merge ran, which waits for the commit of the merge; and the one of the Update that made it. */
const WAITING: UpdatePoint = { branch: 'ACME-201-invoice-filters', before: BEFORE, merge: undefined };
const DONE: UpdatePoint = { ...WAITING, merge: MERGE_COMMIT };

/** The worktree of ACME-201, on its branch, 5 commits behind the default with 2 commits not pushed, and no merge in progress. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    defaultBranch: 'main',
    commit: BEFORE,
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

/** What an imitation writes to `done` when the point of the worktree is kept, `point {before}..{merge}`, or taken away, `point gone`. */
function pointDone(point: UpdatePoint | undefined): string {
  return point === undefined ? 'point gone' : `point ${point.branch} ${point.before.slice(0, 7)}..${point.merge?.slice(0, 7) ?? ''}`;
}

const PRIMARY: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };
const EXTRA: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/web-app', repo: 'web-app', shortKey: '101', extra: true };

/** Lets the promises that are due run: one turn of the event loop. */
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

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

/** The Abort with git, the reading, the modal and the guards imitated: each thing it does goes to `done`, in order. */
function imitated(options: { readings?: WorktreeStatus[]; confirm?: boolean; busy?: boolean[]; claimed?: boolean; start?: boolean; abort?: AbortMergeResult; point?: UpdatePoint } = {}): { ports: AbortUpdatePorts; done: string[] } {
  const done: string[] = [];
  const readings = [...(options.readings ?? [status({ merging: true, localChanges: CONFLICTED }), status()])];
  const busy = [...(options.busy ?? [])];
  const ports: AbortUpdatePorts = {
    git: { abortMerge: (folder) => (done.push(`abort ${folder}`), Promise.resolve(options.abort ?? { kind: 'aborted' })) },
    read: () => (done.push('read'), Promise.resolve(readings.length > 0 ? { status: readings.shift() as WorktreeStatus, preview: undefined } : undefined)),
    claim: () => (done.push('claim'), !(options.claimed ?? false)),
    release: () => void done.push('release'),
    confirm: (confirmation) => (done.push(`confirm ${confirmation.title}`), Promise.resolve(options.confirm ?? true)),
    busy: () => busy.shift() ?? false,
    start: (state) => (done.push(`start ${state?.status.kind === 'read' && state.status.merging ? 'merging' : 'other'}`), options.start ?? true),
    finish: () => void done.push('finish'),
    point: () => options.point,
    keepPoint: (point) => (done.push(pointDone(point)), Promise.resolve(true)),
  };
  return { ports, done };
}

describe('the Abort update, in order', () => {
  it('reads the worktree, asks, puts it in running with the reading of the click, aborts, takes the Update point away, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitated({ point: WAITING });
    expect(await abortUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Abort the update of 201?', 'start merging', `abort ${PRIMARY.worktree}`, 'point gone', 'read', 'finish', 'release']);
  });

  it('stops after the reading, with no question and no abort, when the merge was over by the click', async () => {
    const { ports, done } = imitated({ readings: [status()] });
    expect(await abortUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'release']);
  });

  it('stops after the question, with no abort and nothing in running, when the modal is cancelled', async () => {
    const { ports, done } = imitated({ confirm: false });
    expect(await abortUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Abort the update of 201?', 'release']);
  });

  it('gives the error notice of the refusal after reading the worktree again, keeps the Update point, and takes it out of running', async () => {
    const { ports, done } = imitated({ readings: [status({ merging: true }), status({ merging: true })], abort: { kind: 'failed', output: 'fatal: nope' } });
    expect((await abortUpdate(ports, PRIMARY))?.text).toBe('Abort failed in web-app (201). fatal: nope');
    expect(done).toEqual(['claim', 'read', 'confirm Abort the update of 201?', 'start merging', `abort ${PRIMARY.worktree}`, 'read', 'finish', 'release']);
  });

  it('does nothing, not even a reading, for a click while another click of the Abort on the worktree is not over', async () => {
    const { ports, done } = imitated({ claimed: true });
    expect(await abortUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim']);
  });

  it('does nothing, not even a reading, for a click on a worktree that is busy', async () => {
    const { ports, done } = imitated({ busy: [true] });
    expect(await abortUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'release']);
  });

  it('aborts nothing when the worktree became busy while the modal was open, or could not be put in running', async () => {
    for (const options of [{ busy: [false, true] }, { start: false }]) {
      const { ports, done } = imitated(options);
      expect(await abortUpdate(ports, PRIMARY)).toBeUndefined();
      expect(done).not.toContain(`abort ${PRIMARY.worktree}`);
      expect(done).not.toContain('finish');
      expect(done.at(-1)).toBe('release');
    }
  });

  it('takes the worktree out of running and lets go of the click when git throws', async () => {
    const { ports, done } = imitated();
    ports.git.abortMerge = () => Promise.reject(new Error('spawn git ENOENT'));
    await expect(abortUpdate(ports, PRIMARY)).rejects.toThrow('ENOENT');
    expect(done.slice(-2)).toEqual(['finish', 'release']);
  });
});

describe('when the Finish update applies to a worktree', () => {
  it.each<[string, WorktreeStatus | undefined, boolean]>([
    ['a merge in progress ready to finish', status({ merging: true, localChanges: [{ path: 'docs/CHANGELOG.md', oldPath: undefined, code: 'A ' }] }), true],
    ['a merge in progress with nothing left to stage', status({ merging: true }), true],
    ['a merge in progress with a file resolved but not staged, which git still gives as not merged', status({ merging: true, localChanges: [{ path: 'src/invoices/filters.tsx', oldPath: undefined, code: 'UU' }] }), false],
    ['a merge in progress with files in conflict', status({ merging: true, localChanges: CONFLICTED }), false],
    ['a merge in progress with a file deleted on one side', status({ merging: true, localChanges: [{ path: 'src/old.ts', oldPath: undefined, code: 'UD' }] }), false],
    ['no merge in progress, behind the default', status(), false],
    ['no merge in progress, with a file staged', status({ localChanges: [{ path: 'src/a.ts', oldPath: undefined, code: 'M ' }] }), false],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }, false],
    ['a reading that did not arrive yet, or a Sub-task with no worktree', undefined, false],
  ])('is decided for %s', (_name, reading, applies) => {
    expect(finishUpdateApplies(reading)).toBe(applies);
  });
});

describe('the error notice of a Finish update that git refused', () => {
  it('says Finish failed in {repo} ({shortKey}) with the first line of the hook that refused, and the button Show output', () => {
    expect(finishUpdateRefused(PRIMARY, { output: 'commit-msg: the message must start with a key\nhusky - commit-msg script failed (code 1)' })).toEqual({
      text: 'Finish failed in web-app (201). commit-msg: the message must start with a key',
      button: 'Show output',
      outputLine: `${PRIMARY.worktree}: commit-msg: the message must start with a key`,
      moreOutputLines: ['commit-msg: the message must start with a key', 'husky - commit-msg script failed (code 1)'],
    });
  });

  it('says the repo of the extra worktree, Finish failed in web-app (101), and skips the hints of git', () => {
    const output = "error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nfatal: Exiting because of an unresolved conflict.";
    const warning = finishUpdateRefused(EXTRA, { output });
    expect(warning.text).toBe('Finish failed in web-app (101). error: Committing is not possible because you have unmerged files.');
    expect(warning.moreOutputLines).toEqual(['error: Committing is not possible because you have unmerged files.', 'fatal: Exiting because of an unresolved conflict.']);
  });

  it('says git failed, with only the line of the folder in the channel, for an error of nothing but hints or of nothing at all', () => {
    for (const output of ['', 'hint: only a hint']) {
      expect(finishUpdateRefused(PRIMARY, { output })).toEqual({ text: 'Finish failed in web-app (201). git failed', button: 'Show output', outputLine: `${PRIMARY.worktree}: git failed`, moreOutputLines: [] });
    }
  });
});

/** The Finish with git, the reading and the guards imitated: each thing it does goes to `done`, in order. */
function imitatedFinish(options: { readings?: WorktreeStatus[]; busy?: boolean; claimed?: boolean; start?: boolean; finish?: FinishMergeResult; point?: UpdatePoint } = {}): { ports: FinishUpdatePorts; done: string[] } {
  const done: string[] = [];
  const readings = [...(options.readings ?? [status({ merging: true }), status({ commit: MERGE_COMMIT, behindDefault: 0, unpushed: 3 })])];
  const ports: FinishUpdatePorts = {
    git: { finishMerge: (folder) => (done.push(`finish merge ${folder}`), Promise.resolve(options.finish ?? { kind: 'finished' })) },
    read: () => (done.push('read'), Promise.resolve(readings.length > 0 ? { status: readings.shift() as WorktreeStatus, preview: undefined } : undefined)),
    claim: () => (done.push('claim'), !(options.claimed ?? false)),
    release: () => void done.push('release'),
    busy: () => options.busy ?? false,
    start: () => (done.push('start'), options.start ?? true),
    finish: () => void done.push('finish'),
    point: () => options.point,
    keepPoint: (point) => (done.push(pointDone(point)), Promise.resolve(true)),
  };
  return { ports, done };
}

describe('the Finish update, in order', () => {
  it('puts the worktree in running at the click, reads it, with no question commits the merge, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitatedFinish();
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'start', 'read', `finish merge ${PRIMARY.worktree}`, 'read', 'finish', 'release']);
  });

  it.each<[string, WorktreeStatus]>([
    ['the merge was over by the click', status()],
    ['a file is in conflict again by the click', status({ merging: true, localChanges: CONFLICTED })],
  ])('takes the worktree out of running after the reading, with no commit, when %s', async (_name, reading) => {
    const { ports, done } = imitatedFinish({ readings: [reading] });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'start', 'read', 'finish', 'release']);
  });

  it('keeps the commit of the merge in the Update point that waits for it, the one whose commit of before is the commit the merge started on, the first parent of the new commit', async () => {
    const { ports, done } = imitatedFinish({ point: WAITING });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'start', 'read', `finish merge ${PRIMARY.worktree}`, 'read', pointDone(DONE), 'finish', 'release']);
  });

  it.each<[string, UpdatePoint | undefined]>([
    ['a merge the Update did not start, with no Update point', undefined],
    ['a merge the Update did not start, with an old Update point of another commit', { ...WAITING, before: '0f1e2d3c4b5a69788796a5b4c3d2e1f0a9b8c7d6' }],
  ])('keeps no Update point for %s', async (_name, point) => {
    const { ports, done } = imitatedFinish({ point });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done.filter((step) => step.startsWith('point'))).toEqual([]);
  });

  it('keeps no commit of the merge when the reading of the end failed', async () => {
    const { ports, done } = imitatedFinish({ point: WAITING, readings: [status({ merging: true }), { kind: 'failed', detail: 'fatal: index file corrupt' }] });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done.filter((step) => step.startsWith('point'))).toEqual([]);
  });

  it('gives the error notice of a refusal after reading the worktree again, keeps the Update point waiting, and takes it out of running', async () => {
    const { ports, done } = imitatedFinish({ point: WAITING, readings: [status({ merging: true }), status({ merging: true })], finish: { kind: 'failed', output: 'commit-msg: the message must start with a key' } });
    expect((await finishUpdate(ports, PRIMARY))?.text).toBe('Finish failed in web-app (201). commit-msg: the message must start with a key');
    expect(done).toEqual(['claim', 'start', 'read', `finish merge ${PRIMARY.worktree}`, 'read', 'finish', 'release']);
  });

  it('does nothing, not even a reading, for a click while another click of the Finish on the worktree is not over', async () => {
    const { ports, done } = imitatedFinish({ claimed: true });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim']);
  });

  it('does nothing, not even a reading, for a click on a worktree that is busy, or that could not be put in running', async () => {
    for (const options of [{ busy: true }, { start: false }]) {
      const { ports, done } = imitatedFinish(options);
      expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
      expect(done).not.toContain('read');
      expect(done).not.toContain('finish');
      expect(done.at(-1)).toBe('release');
    }
  });

  it('takes the worktree out of running and lets go of the click when git throws', async () => {
    const { ports, done } = imitatedFinish();
    ports.git.finishMerge = () => Promise.reject(new Error('spawn git ENOENT'));
    await expect(finishUpdate(ports, PRIMARY)).rejects.toThrow('ENOENT');
    expect(done.slice(-2)).toEqual(['finish', 'release']);
  });
});

describe('when the Update applies to a worktree, and the lines of why it does not', () => {
  const STAGED = [
    { path: 'src/late-fee.test.ts', oldPath: undefined, code: 'A ' },
    { path: 'src/late-fee.ts', oldPath: undefined, code: 'M ' },
  ];

  it.each<[string, WorktreeStatus | undefined, boolean, string[]]>([
    ['a clean worktree on its branch, behind the default', status(), true, []],
    ['ACME-101 with two files staged', status({ behindDefault: 3, localChanges: STAGED }), false, ['Update unavailable: local changes']],
    ['a detached HEAD behind the default by 3', status({ behindDefault: 3, branch: { kind: 'detachedHead' } }), false, ['Update unavailable: detached HEAD']],
    ['a detached HEAD with local changes, both lines in this order', status({ branch: { kind: 'detachedHead' }, localChanges: STAGED }), false, ['Update unavailable: detached HEAD', 'Update unavailable: local changes']],
    ['a worktree of the shallow docs-site, with no ↓, as a shallow clone does not count it', status({ shallow: true, behindDefault: 0 }), false, ['Update unavailable: shallow clone']],
    ['a worktree of a shallow clone with local changes on a detached HEAD, which shows no ↓ whatever git counts', status({ shallow: true, branch: { kind: 'detachedHead' }, localChanges: STAGED }), false, ['Update unavailable: shallow clone']],
    ['a clean worktree level with the default, with no ↓', status({ behindDefault: 0 }), false, []],
    ['a worktree with no ↓ and local changes, on a detached HEAD', status({ behindDefault: 0, branch: { kind: 'detachedHead' }, localChanges: STAGED }), false, []],
    ['a worktree whose default is unknown', status({ defaultBranch: undefined, defaultCommit: undefined, behindDefault: 0, localChanges: STAGED }), false, []],
    ['a merge in progress, whose line is the merge itself', status({ merging: true, localChanges: CONFLICTED }), false, []],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }, false, []],
    ['a reading that did not arrive yet, or a Sub-task with no worktree', undefined, false, []],
  ])('is decided for %s', (_name, reading, applies, lines) => {
    expect(updateApplies(reading)).toBe(applies);
    expect(updateUnavailableLines(reading)).toEqual(lines);
  });
});

describe('the confirmation of the Update', () => {
  const ACME_101: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', extra: false };
  /** ACME-101 with its two files committed: 3 commits behind main, nothing local. */
  const committed = status({ branch: { kind: 'branch', name: 'ACME-101-late-fee' }, behindDefault: 3, unpushed: 1 });

  it('asks Update 101 with main?, with how many commits come in, that no conflicts are expected and the button Update, for ACME-101 committed', () => {
    expect(updateConfirmation(ACME_101, { status: committed, preview: { kind: 'clean' } })).toEqual({
      title: 'Update 101 with main?',
      detail: 'Merges 3 commits from origin/main into ACME-101-late-fee.\nNo conflicts expected.',
      button: 'Update',
    });
  });

  it('says Merges 1 commit with one commit behind', () => {
    expect(updateConfirmation(ACME_101, { status: { ...committed, behindDefault: 1 } as WorktreeStatus, preview: { kind: 'clean' } })?.detail).toBe('Merges 1 commit from origin/main into ACME-101-late-fee.\nNo conflicts expected.');
  });

  it('lists the files of the preview of ACME-201 in conflict, one per line, with the singular for one file', () => {
    const files = ['src/invoices/filters.tsx', 'src/invoices/list.tsx'];
    expect(updateConfirmation(PRIMARY, { status: status(), preview: { kind: 'conflict', files } })?.detail).toBe(
      'Merges 5 commits from origin/main into ACME-201-invoice-filters.\nConflicts expected in 2 files:\nsrc/invoices/filters.tsx\nsrc/invoices/list.tsx',
    );
    expect(updateConfirmation(PRIMARY, { status: status(), preview: { kind: 'conflict', files: ['src/invoices/list.tsx'] } })?.detail).toBe(
      'Merges 5 commits from origin/main into ACME-201-invoice-filters.\nConflicts expected in 1 file:\nsrc/invoices/list.tsx',
    );
  });

  it('says Conflicts could not be checked. when the preview failed', () => {
    expect(updateConfirmation(PRIMARY, { status: status(), preview: undefined })?.detail).toBe('Merges 5 commits from origin/main into ACME-201-invoice-filters.\nConflicts could not be checked.');
  });

  it('puts the repo in the title for an extra worktree, Update 101 web-app with main?, and keeps the primary with its short key alone', () => {
    expect(updateConfirmation(EXTRA, { status: status({ branch: { kind: 'branch', name: 'ACME-101-invoice-late-fee' } }), preview: { kind: 'clean' } })?.title).toBe('Update 101 web-app with main?');
    expect(updateConfirmation(PRIMARY, { status: status(), preview: { kind: 'clean' } })?.title).toBe('Update 201 with main?');
  });

  it('asks nothing when the reading of the click says the Update no longer applies, or there is none', () => {
    expect(updateConfirmation(PRIMARY, { status: status({ localChanges: CONFLICTED.map((change) => ({ ...change, code: 'A ' })) }), preview: undefined })).toBeUndefined();
    expect(updateConfirmation(PRIMARY, { status: status({ behindDefault: 0 }), preview: undefined })).toBeUndefined();
    expect(updateConfirmation(PRIMARY, undefined)).toBeUndefined();
  });
});

describe('the error notice of an Update that git refused', () => {
  const UNTRACKED = 'error: The following untracked working tree files would be overwritten by merge:\n\tdocs/CHANGELOG.md\nPlease move or remove them before you merge.\nAborting\nMerge with strategy ort failed.';

  it('says Update failed in {repo} ({shortKey}) with the first line of the error, the button Show output, and the whole error with no hint in the channel, as the Pull', () => {
    const target: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', extra: false };
    expect(updateRefused(target, { output: `hint: a hint\n${UNTRACKED}` })).toEqual({
      text: 'Update failed in billing-api (101). error: The following untracked working tree files would be overwritten by merge:',
      button: 'Show output',
      outputLine: `${target.worktree}: error: The following untracked working tree files would be overwritten by merge:`,
      moreOutputLines: UNTRACKED.split('\n'),
    });
  });

  it('writes one more line to the channel, the folder and the first line of its error, when the undoing of a merge a hook stopped failed too', () => {
    const warning = updateRefused(PRIMARY, { output: "commit-msg: the message must start with a key\nNot committing merge; use 'git commit' to complete the merge." }, { output: 'fatal: could not reset index file' });
    expect(warning.text).toBe('Update failed in web-app (201). commit-msg: the message must start with a key');
    expect(warning.moreOutputLines).toEqual(['commit-msg: the message must start with a key', "Not committing merge; use 'git commit' to complete the merge.", `${PRIMARY.worktree}: fatal: could not reset index file`]);
  });

  it('says git failed for an error of nothing but hints or of nothing at all', () => {
    expect(updateRefused(EXTRA, { output: '' })).toEqual({ text: 'Update failed in web-app (101). git failed', button: 'Show output', outputLine: `${EXTRA.worktree}: git failed`, moreOutputLines: [] });
  });
});

/** The Update with git, the reading, the modal and the guards imitated: each thing it does goes to `done`, in order. */
function imitatedUpdate(
  options: {
    readings?: WorktreeStatus[];
    preview?: ConflictPreview;
    confirm?: boolean;
    busy?: boolean[];
    claimed?: boolean;
    start?: boolean;
    merge?: MergeDefaultResult;
    abort?: AbortMergeResult;
    point?: UpdatePoint;
    queue?: UpdatePorts['queue'];
    /** What each keeping of the Update point gives, in order: whether it worked; true for those that are not here. */
    keeps?: boolean[];
  } = {},
): { ports: UpdatePorts; git: Parameters<typeof createUpdateQueue>[0]; done: string[] } {
  const done: string[] = [];
  // The readings of the click, of the turn in the queue, and of the end.
  const readings = [...(options.readings ?? [status(), status(), status({ commit: MERGE_COMMIT, behindDefault: 0, unpushed: 3 })])];
  const busy = [...(options.busy ?? [])];
  const keeps = [...(options.keeps ?? [])];
  const git: Parameters<typeof createUpdateQueue>[0] = {
    mergeDefault: (folder, defaultBranch) => (done.push(`merge origin/${defaultBranch} into ${folder}`), Promise.resolve(options.merge ?? { kind: 'merged' })),
    abortMerge: (folder) => (done.push(`abort ${folder}`), Promise.resolve(options.abort ?? { kind: 'aborted' })),
  };
  const ports: UpdatePorts = {
    queue: options.queue ?? createUpdateQueue(git),
    read: () => (done.push('read'), Promise.resolve(readings.length > 0 ? { status: readings.shift() as WorktreeStatus, preview: options.preview ?? { kind: 'clean' } } : undefined)),
    claim: () => (done.push('claim'), !(options.claimed ?? false)),
    release: () => void done.push('release'),
    confirm: (confirmation) => (done.push(`confirm ${confirmation.title}`), Promise.resolve(options.confirm ?? true)),
    busy: () => busy.shift() ?? false,
    start: (state) => (done.push(`start ${state?.status.kind === 'read' ? `↓${state.status.behindDefault}` : 'other'}`), options.start ?? true),
    finish: () => void done.push('finish'),
    point: () => options.point,
    keepPoint: (point) => (done.push(pointDone(point)), Promise.resolve(keeps.shift() ?? true)),
  };
  return { ports, git, done };
}

describe('the Update, in order', () => {
  const MERGE = `merge origin/main into ${PRIMARY.worktree}`;

  it('reads the worktree, asks, puts it in running with the reading of the click, keeps the Update point, merges origin/{default}, reads it again, keeps the commit of the merge in the point, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitatedUpdate();
    expect(await update(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Update 201 with main?', 'start ↓5', 'read', pointDone(WAITING), MERGE, 'read', pointDone(DONE), 'finish', 'release']);
  });

  it('changes the Update point of the worktree that an Update before kept for the next Update', async () => {
    const { ports, done } = imitatedUpdate({ point: { ...DONE, before: '0f1e2d3c4b5a69788796a5b4c3d2e1f0a9b8c7d6', merge: '1a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d' } });
    expect(await update(ports, PRIMARY)).toBeUndefined();
    expect(done.filter((step) => step.startsWith('point'))).toEqual([pointDone(WAITING), pointDone(DONE)]);
  });

  it.each<[string, WorktreeStatus | undefined]>([
    ['failed', { kind: 'failed', detail: 'fatal: index file corrupt' }],
    ['did not arrive', undefined],
    ['is on another branch', status({ commit: MERGE_COMMIT, branch: { kind: 'branch', name: 'ACME-201-other' } })],
  ])('keeps no commit of the merge when the reading of the end %s, and the point waits with the commit of before', async (_name, reading) => {
    const { ports, done } = imitatedUpdate({ readings: reading === undefined ? [status(), status()] : [status(), status(), reading] });
    expect(await update(ports, PRIMARY)).toBeUndefined();
    expect(done.filter((step) => step.startsWith('point'))).toEqual([pointDone(WAITING)]);
  });

  it('stops after the reading, with no question and no merge, when the Update no longer applies by the click', async () => {
    const { ports, done } = imitatedUpdate({ readings: [status({ localChanges: [{ path: 'docs/note.md', oldPath: undefined, code: 'A ' }] })] });
    expect(await update(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'release']);
  });

  it('stops after the question, with no merge and nothing in running, when the modal is cancelled', async () => {
    const { ports, done } = imitatedUpdate({ confirm: false });
    expect(await update(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Update 201 with main?', 'release']);
  });

  it('gives the error notice of a merge git refused with no merge in progress, and takes the Update point away, before reading the worktree again', async () => {
    const { ports, done } = imitatedUpdate({ merge: { kind: 'failed', output: 'error: nope', merging: false, conflicted: false } });
    expect((await update(ports, PRIMARY))?.text).toBe('Update failed in web-app (201). error: nope');
    expect(done).toEqual(['claim', 'read', 'confirm Update 201 with main?', 'start ↓5', 'read', pointDone(WAITING), MERGE, 'point gone', 'read', 'finish', 'release']);
  });

  it('gives no notice and undoes nothing when the merge stops in conflict: the row shows it, and the Update point waits for the Finish', async () => {
    const { ports, done } = imitatedUpdate({ merge: { kind: 'failed', output: 'CONFLICT (content): Merge conflict in src/invoices/list.tsx', merging: true, conflicted: true } });
    expect(await update(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Update 201 with main?', 'start ↓5', 'read', pointDone(WAITING), MERGE, 'read', 'finish', 'release']);
  });

  it('aborts the merge a hook stopped, with no file in conflict, and gives the notice with the first line of the merge', async () => {
    const refused: MergeDefaultResult = { kind: 'failed', output: "commit-msg: the message must start with a key\nNot committing merge; use 'git commit' to complete the merge.", merging: true, conflicted: false };
    const { ports, done } = imitatedUpdate({ merge: refused });
    const warning = await update(ports, PRIMARY);
    expect(warning?.text).toBe('Update failed in web-app (201). commit-msg: the message must start with a key');
    expect(warning).toMatchObject({ moreOutputLines: [expect.any(String), expect.any(String)] });
    expect(done).toEqual(['claim', 'read', 'confirm Update 201 with main?', 'start ↓5', 'read', pointDone(WAITING), MERGE, `abort ${PRIMARY.worktree}`, 'point gone', 'read', 'finish', 'release']);
  });

  it('undoes nothing, keeps the Update point waiting, and gives the notice with all of the output for the channel, when the reading of what the merge left failed', async () => {
    const unknown: MergeDefaultResult[] = [
      { kind: 'failed', output: 'CONFLICT (content): Merge conflict in src/invoices/list.tsx\nfatal: index file corrupt', merging: true, conflicted: undefined },
      { kind: 'failed', output: 'CONFLICT (content): Merge conflict in src/invoices/list.tsx\nfatal: index file corrupt', merging: undefined, conflicted: undefined },
    ];
    for (const merge of unknown) {
      const { ports, done } = imitatedUpdate({ merge });
      const warning = await update(ports, PRIMARY);
      expect(warning?.text).toBe('Update failed in web-app (201). CONFLICT (content): Merge conflict in src/invoices/list.tsx');
      expect(warning).toMatchObject({ moreOutputLines: ['CONFLICT (content): Merge conflict in src/invoices/list.tsx', 'fatal: index file corrupt'] });
      expect(done).toEqual(['claim', 'read', 'confirm Update 201 with main?', 'start ↓5', 'read', pointDone(WAITING), MERGE, 'read', 'finish', 'release']);
    }
  });

  it('writes the failure of the undoing to the channel, under the error of the merge, when the abort fails too, and takes the Update point away all the same', async () => {
    const { ports, done } = imitatedUpdate({ merge: { kind: 'failed', output: 'commit-msg: no', merging: true, conflicted: false }, abort: { kind: 'failed', output: 'fatal: could not reset index file' } });
    expect(await update(ports, PRIMARY)).toMatchObject({ moreOutputLines: ['commit-msg: no', `${PRIMARY.worktree}: fatal: could not reset index file`] });
    expect(done).toContain('point gone');
  });

  describe('when the Update point cannot be kept', () => {
    const refused: MergeDefaultResult = { kind: 'failed', output: 'error: nope', merging: false, conflicted: false };
    const hook: MergeDefaultResult = { kind: 'failed', output: 'commit-msg: no', merging: true, conflicted: false };

    it.each<[string, MergeDefaultResult | undefined]>([
      ['a merge that worked', undefined],
      ['a merge that git refused with no merge left', refused],
      ['a merge that a hook stopped', hook],
    ])('tries to keep it once, and no more, after %s', async (_name, merge) => {
      const { ports, done } = imitatedUpdate({ merge, keeps: [false] });
      await update(ports, PRIMARY);
      expect(done.filter((step) => step.startsWith('point'))).toEqual([pointDone(WAITING)]);
    });

    it('gives the same notice and undoes the same, only without trying again', async () => {
      const { ports, done } = imitatedUpdate({ merge: hook, keeps: [false] });
      expect((await update(ports, PRIMARY))?.text).toBe('Update failed in web-app (201). commit-msg: no');
      expect(done).toContain(`abort ${PRIMARY.worktree}`);
      expect(done.slice(-2)).toEqual(['finish', 'release']);
    });

    it('tries both the one before the merge and the one after it when the first worked and the last fails', async () => {
      const { ports, done } = imitatedUpdate({ keeps: [true, false] });
      await update(ports, PRIMARY);
      expect(done.filter((step) => step.startsWith('point'))).toEqual([pointDone(WAITING), pointDone(DONE)]);
    });

    it('tries the one that takes the point away after a refusal when the first worked', async () => {
      const { ports, done } = imitatedUpdate({ merge: refused, keeps: [true, false] });
      await update(ports, PRIMARY);
      expect(done.filter((step) => step.startsWith('point'))).toEqual([pointDone(WAITING), 'point gone']);
    });
  });

  it('does nothing, not even a reading, for a click while another click of the Update on the worktree is not over, or on a worktree that is busy', async () => {
    for (const options of [{ claimed: true }, { busy: [true] }]) {
      const { ports, done } = imitatedUpdate(options);
      expect(await update(ports, PRIMARY)).toBeUndefined();
      expect(done).not.toContain('read');
    }
  });

  it('merges nothing when the worktree became busy while the modal was open, or could not be put in running', async () => {
    for (const options of [{ busy: [false, true] }, { start: false }]) {
      const { ports, done } = imitatedUpdate(options);
      expect(await update(ports, PRIMARY)).toBeUndefined();
      expect(done).not.toContain(MERGE);
      expect(done).not.toContain(pointDone(WAITING));
      expect(done).not.toContain('finish');
      expect(done.at(-1)).toBe('release');
    }
  });

  it('puts the worktree in running at the confirmation, before the queue is asked, and takes it out only when the Update of the queue is over, so its row says updating… all the while it waits', async () => {
    let turn: () => void = () => undefined;
    const done: string[] = [];
    const queue: UpdatePorts['queue'] = {
      request: () => (done.push('queue asked'), new Promise((resolve) => (turn = () => resolve(undefined)))),
    };
    const ports: UpdatePorts = {
      ...imitatedUpdate({ queue }).ports,
      confirm: () => (done.push('confirm'), Promise.resolve(true)),
      start: () => (done.push('start'), true),
      finish: () => void done.push('finish'),
    };
    const request = update(ports, PRIMARY);
    await settle();
    expect(done).toEqual(['confirm', 'start', 'queue asked']);
    turn();
    await request;
    expect(done).toEqual(['confirm', 'start', 'queue asked', 'finish']);
  });

  it('waits in the same queue as the Update asked for before, with the worktree in running, and merges only when that one is over', async () => {
    const merged: string[] = [];
    let end: () => void = () => undefined;
    const held: Parameters<typeof createUpdateQueue>[0] = {
      mergeDefault: (folder) => (merged.push(folder), new Promise((resolve) => (end = () => resolve({ kind: 'merged' })))),
      abortMerge: () => Promise.resolve({ kind: 'aborted' }),
    };
    const queue = createUpdateQueue(held);
    const other = queue.request(EXTRA, { read: () => Promise.resolve({ status: status(), preview: undefined }), keepPoint: () => Promise.resolve(true) });
    const { ports, done } = imitatedUpdate({ queue });
    const request = update(ports, PRIMARY);
    await settle();
    expect(merged).toEqual([EXTRA.worktree]);
    expect(done).toContain('start ↓5');
    expect(done).not.toContain('finish');
    end();
    await other;
    await settle();
    expect(merged).toEqual([EXTRA.worktree, PRIMARY.worktree]);
    end();
    expect(await request).toBeUndefined();
    expect(done.at(-2)).toBe('finish');
  });

  it('gives the notice of the skip when the worktree got a local change while the Update waited its turn, and merges nothing', async () => {
    const { ports, done } = imitatedUpdate({ readings: [status(), status({ localChanges: [{ path: 'docs/note.md', oldPath: undefined, code: ' M' }] })] });
    expect(await update(ports, PRIMARY)).toEqual({ text: 'Update skipped in web-app (201): local changes.' });
    expect(done).toEqual(['claim', 'read', 'confirm Update 201 with main?', 'start ↓5', 'read', 'finish', 'release']);
  });

  it('takes the worktree out of running and lets go of the click when git throws', async () => {
    const { ports, git, done } = imitatedUpdate();
    git.mergeDefault = () => Promise.reject(new Error('spawn git ENOENT'));
    await expect(update(ports, PRIMARY)).rejects.toThrow('ENOENT');
    expect(done.slice(-2)).toEqual(['finish', 'release']);
  });
});

describe('when the Undo update applies to a worktree', () => {
  /** ACME-201 right after an Update with no conflict: on the commit of the merge, level with the default, with the merge not pushed. */
  const updated = (changes: Partial<Read> = {}): WorktreeStatus => status({ commit: MERGE_COMMIT, behindDefault: 0, unpushed: 3, ...changes });

  it.each<[string, WorktreeStatus | undefined, UpdatePoint | undefined, boolean]>([
    ['the commit of the merge, on the branch of the point, not pushed', updated(), DONE, true],
    ['the commit of the merge with a local change out of the way of the merge, which stays', updated({ localChanges: [{ path: 'docs/note.md', oldPath: undefined, code: '??' }] }), DONE, true],
    ['the commit of the merge behind the default again after a fetch', updated({ behindDefault: 2 }), DONE, true],
    ['no Update point', updated(), undefined, false],
    ['an Update point that waits for the commit of its merge', updated(), WAITING, false],
    ['a commit on top of the merge', updated({ commit: '8e0a2c4e6b8d0f2a4c6e8b0d2f4a6c8e0b2d4f69', unpushed: 4 }), DONE, false],
    ['the branch pushed to the remote, which sets ↑ to 0', updated({ unpushed: 0 }), DONE, false],
    ['the same commit on another branch', updated({ branch: { kind: 'branch', name: 'ACME-201-other' } }), DONE, false],
    ['the same commit on a detached HEAD', updated({ branch: { kind: 'detachedHead' } }), DONE, false],
    ['a merge in progress on the commit of the merge', updated({ merging: true, localChanges: CONFLICTED }), DONE, false],
    ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }, DONE, false],
    ['a reading that did not arrive yet, or a Sub-task with no worktree', undefined, DONE, false],
  ])('is decided for %s', (_name, reading, point, applies) => {
    expect(undoUpdateApplies(reading, point)).toBe(applies);
  });
});

describe('the confirmation of the Undo update', () => {
  const ACME_101: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', extra: false };
  const point: UpdatePoint = { branch: 'ACME-101-late-fee', before: BEFORE, merge: MERGE_COMMIT };
  const reading = status({ branch: { kind: 'branch', name: 'ACME-101-late-fee' }, commit: MERGE_COMMIT, behindDefault: 0, unpushed: 2 });

  it('asks Undo the update of 101?, with the branch that goes back and that uncommitted changes stay, and the button Undo update, for ACME-101 updated', () => {
    expect(undoUpdateConfirmation(ACME_101, reading, point)).toEqual({
      title: 'Undo the update of 101?',
      detail: 'Moves ACME-101-late-fee back to where it was before the update. Uncommitted changes stay.',
      button: 'Undo update',
    });
  });

  it('puts the repo in the title for an extra worktree: Undo the update of 101 web-app?', () => {
    expect(undoUpdateConfirmation(EXTRA, reading, point)?.title).toBe('Undo the update of 101 web-app?');
  });

  it('asks nothing when the reading of the click says the Undo no longer applies, as after a push, or there is none', () => {
    expect(undoUpdateConfirmation(ACME_101, status({ branch: { kind: 'branch', name: 'ACME-101-late-fee' }, commit: MERGE_COMMIT, unpushed: 0 }), point)).toBeUndefined();
    expect(undoUpdateConfirmation(ACME_101, undefined, point)).toBeUndefined();
    expect(undoUpdateConfirmation(ACME_101, reading, undefined)).toBeUndefined();
  });
});

describe('the error notice of an Undo update that git refused', () => {
  const ACME_101: UpdateTarget = { worktree: '/workspace/z-tickets/ACME-100/ACME-101/billing-api', repo: 'billing-api', shortKey: '101', extra: false };

  it('says Undo failed in {repo} ({shortKey}) with the first line of the error, the button Show output, and the whole error with no hint in the channel, as the Pull', () => {
    const output = 'error: Entry \'src/late-fee.ts\' not uptodate. Cannot merge.\nhint: commit or stash your changes';
    expect(undoUpdateRefused(ACME_101, { output })).toEqual({
      text: "Undo failed in billing-api (101). error: Entry 'src/late-fee.ts' not uptodate. Cannot merge.",
      button: 'Show output',
      outputLine: `${ACME_101.worktree}: error: Entry 'src/late-fee.ts' not uptodate. Cannot merge.`,
      moreOutputLines: ["error: Entry 'src/late-fee.ts' not uptodate. Cannot merge."],
    });
  });

  it('says the repo of the extra worktree, Undo failed in web-app (101), and git failed for an error of nothing but hints or of nothing at all', () => {
    expect(undoUpdateRefused(EXTRA, { output: 'fatal: nope' }).text).toBe('Undo failed in web-app (101). fatal: nope');
    for (const output of ['', 'hint: only a hint']) expect(undoUpdateRefused(PRIMARY, { output }).text).toBe('Undo failed in web-app (201). git failed');
  });
});

/** The Undo with git, the reading, the modal, the Update point and the guards imitated: each thing it does goes to `done`, in order. */
function imitatedUndo(
  options: { readings?: WorktreeStatus[]; confirm?: boolean; busy?: boolean[]; claimed?: boolean; start?: boolean; undo?: UndoMergeResult; point?: UpdatePoint | null } = {},
): { ports: UndoUpdatePorts; done: string[] } {
  const done: string[] = [];
  const readings = [...(options.readings ?? [status({ commit: MERGE_COMMIT, behindDefault: 0, unpushed: 3 }), status()])];
  const busy = [...(options.busy ?? [])];
  const ports: UndoUpdatePorts = {
    git: {
      undoMerge: (folder, point) => (done.push(`undo ${folder} ${point.merge.slice(0, 7)}..${point.before.slice(0, 7)} on ${point.branch}`), Promise.resolve(options.undo ?? { kind: 'undone' })),
    },
    read: () => (done.push('read'), Promise.resolve(readings.length > 0 ? { status: readings.shift() as WorktreeStatus, preview: undefined } : undefined)),
    claim: () => (done.push('claim'), !(options.claimed ?? false)),
    release: () => void done.push('release'),
    confirm: (confirmation) => (done.push(`confirm ${confirmation.title}`), Promise.resolve(options.confirm ?? true)),
    busy: () => busy.shift() ?? false,
    start: (state) => (done.push(`start ${state?.status.kind === 'read' ? `↑${state.status.unpushed}` : 'other'}`), options.start ?? true),
    finish: () => void done.push('finish'),
    point: () => (options.point === null ? undefined : (options.point ?? DONE)),
    keepPoint: (point) => (done.push(pointDone(point)), Promise.resolve(true)),
  };
  return { ports, done };
}

describe('the Undo update, in order', () => {
  const UNDO = `undo ${PRIMARY.worktree} 5d7f9b1..2b9c4e7 on ACME-201-invoice-filters`;

  it('reads the worktree, asks, puts it in running with the reading of the click, takes the branch back to the commit of before, takes the Update point away, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitatedUndo();
    expect(await undoUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Undo the update of 201?', 'start ↑3', UNDO, 'point gone', 'read', 'finish', 'release']);
  });

  it.each<[string, Partial<Parameters<typeof imitatedUndo>[0]>]>([
    ['the branch was pushed by the click', { readings: [status({ commit: MERGE_COMMIT, behindDefault: 0, unpushed: 0 })] }],
    ['a commit was made on top of the merge by the click', { readings: [status({ commit: '8e0a2c4e6b8d0f2a4c6e8b0d2f4a6c8e0b2d4f69', behindDefault: 0, unpushed: 4 })] }],
    ['the Update point is gone', { point: null }],
  ])('stops after the reading, with no question and no undo, when %s', async (_name, options) => {
    const { ports, done } = imitatedUndo(options);
    expect(await undoUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'release']);
  });

  it('stops after the question, with no undo and nothing in running, when the modal is cancelled', async () => {
    const { ports, done } = imitatedUndo({ confirm: false });
    expect(await undoUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Undo the update of 201?', 'release']);
  });

  it('gives the error notice of the refusal after reading the worktree again, keeps the Update point, and takes it out of running', async () => {
    const { ports, done } = imitatedUndo({ undo: { kind: 'failed', output: "error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge." } });
    expect((await undoUpdate(ports, PRIMARY))?.text).toBe("Undo failed in web-app (201). error: Entry 'src/invoices/list.tsx' not uptodate. Cannot merge.");
    expect(done).toEqual(['claim', 'read', 'confirm Undo the update of 201?', 'start ↑3', UNDO, 'read', 'finish', 'release']);
  });

  it('does nothing, not even a reading, for a click while another click of the Undo on the worktree is not over, or on a worktree that is busy', async () => {
    for (const options of [{ claimed: true }, { busy: [true] }]) {
      const { ports, done } = imitatedUndo(options);
      expect(await undoUpdate(ports, PRIMARY)).toBeUndefined();
      expect(done).not.toContain('read');
    }
  });

  it('undoes nothing when the worktree became busy while the modal was open, or could not be put in running', async () => {
    for (const options of [{ busy: [false, true] }, { start: false }]) {
      const { ports, done } = imitatedUndo(options);
      expect(await undoUpdate(ports, PRIMARY)).toBeUndefined();
      expect(done).not.toContain(UNDO);
      expect(done).not.toContain('finish');
      expect(done.at(-1)).toBe('release');
    }
  });

  it('takes the worktree out of running and lets go of the click when git throws', async () => {
    const { ports, done } = imitatedUndo();
    ports.git.undoMerge = () => Promise.reject(new Error('spawn git ENOENT'));
    await expect(undoUpdate(ports, PRIMARY)).rejects.toThrow('ENOENT');
    expect(done.slice(-2)).toEqual(['finish', 'release']);
  });
});
