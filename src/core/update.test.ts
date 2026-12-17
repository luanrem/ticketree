import { describe, expect, it } from 'vitest';
import type { AbortMergeResult, FinishMergeResult, WorktreeStatus } from './ports.ts';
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
  type UpdateTarget,
} from './update.ts';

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

/** The Abort with git, the reading, the modal and the guards imitated: each thing it does goes to `done`, in order. */
function imitated(options: { readings?: WorktreeStatus[]; confirm?: boolean; busy?: boolean[]; claimed?: boolean; start?: boolean; abort?: AbortMergeResult } = {}): { ports: AbortUpdatePorts; done: string[] } {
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
  };
  return { ports, done };
}

describe('the Abort update, in order', () => {
  it('reads the worktree, asks, puts it in running with the reading of the click, aborts, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitated();
    expect(await abortUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Abort the update of 201?', 'start merging', `abort ${PRIMARY.worktree}`, 'read', 'finish', 'release']);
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

  it('gives the error notice of the refusal after reading the worktree again, and takes it out of running', async () => {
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
function imitatedFinish(options: { readings?: WorktreeStatus[]; busy?: boolean[]; claimed?: boolean; start?: boolean; finish?: FinishMergeResult } = {}): { ports: FinishUpdatePorts; done: string[] } {
  const done: string[] = [];
  const readings = [...(options.readings ?? [status({ merging: true }), status({ behindDefault: 0, unpushed: 3 })])];
  const busy = [...(options.busy ?? [])];
  const ports: FinishUpdatePorts = {
    git: { finishMerge: (folder) => (done.push(`finish merge ${folder}`), Promise.resolve(options.finish ?? { kind: 'finished' })) },
    read: () => (done.push('read'), Promise.resolve(readings.length > 0 ? { status: readings.shift() as WorktreeStatus, preview: undefined } : undefined)),
    claim: () => (done.push('claim'), !(options.claimed ?? false)),
    release: () => void done.push('release'),
    busy: () => busy.shift() ?? false,
    start: (state) => (done.push(`start ${state?.status.kind === 'read' && state.status.merging ? 'merging' : 'other'}`), options.start ?? true),
    finish: () => void done.push('finish'),
  };
  return { ports, done };
}

describe('the Finish update, in order', () => {
  it('reads the worktree, puts it in running with the reading of the click, with no question, commits the merge, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitatedFinish();
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'start merging', `finish merge ${PRIMARY.worktree}`, 'read', 'finish', 'release']);
  });

  it.each<[string, WorktreeStatus]>([
    ['the merge was over by the click', status()],
    ['a file is in conflict again by the click', status({ merging: true, localChanges: CONFLICTED })],
  ])('stops after the reading, with no commit and nothing in running, when %s', async (_name, reading) => {
    const { ports, done } = imitatedFinish({ readings: [reading] });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'release']);
  });

  it('gives the error notice of a refusal after reading the worktree again, and takes it out of running', async () => {
    const { ports, done } = imitatedFinish({ readings: [status({ merging: true }), status({ merging: true })], finish: { kind: 'failed', output: 'commit-msg: the message must start with a key' } });
    expect((await finishUpdate(ports, PRIMARY))?.text).toBe('Finish failed in web-app (201). commit-msg: the message must start with a key');
    expect(done).toEqual(['claim', 'read', 'start merging', `finish merge ${PRIMARY.worktree}`, 'read', 'finish', 'release']);
  });

  it('does nothing, not even a reading, for a click while another click of the Finish on the worktree is not over', async () => {
    const { ports, done } = imitatedFinish({ claimed: true });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim']);
  });

  it('does nothing, not even a reading, for a click on a worktree that is busy', async () => {
    const { ports, done } = imitatedFinish({ busy: [true] });
    expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
    expect(done).toEqual(['claim', 'release']);
  });

  it('commits nothing when the worktree became busy during the reading, or could not be put in running', async () => {
    for (const options of [{ busy: [false, true] }, { start: false }]) {
      const { ports, done } = imitatedFinish(options);
      expect(await finishUpdate(ports, PRIMARY)).toBeUndefined();
      expect(done).not.toContain(`finish merge ${PRIMARY.worktree}`);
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
