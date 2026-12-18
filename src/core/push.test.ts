import { describe, expect, it } from 'vitest';
import { indicatorsOf } from './indicators.ts';
import type { PushResult, WorktreeStatus } from './ports.ts';
import { push, pushApplies, pushConfirmation, pushRefused, type PushPorts, type PushTarget } from './push.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The worktree of ACME-201, on its branch, with 2 commits not on the remote, level with the default and with no merge in progress. */
function status(changes: Partial<Read> = {}): WorktreeStatus {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    defaultBranch: 'main',
    commit: '2b9c4e7a1d3f5b8c0e2a4d6f8b1c3e5a7d9f0b21',
    defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
    behindDefault: 0,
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

const TARGET: PushTarget = { worktree: '/workspace/z-tickets/ACME-200/ACME-201/web-app', repo: 'web-app', shortKey: '201', extra: false };

const CASES: [string, WorktreeStatus | undefined, boolean][] = [
  ['2 commits not on the remote', status({ unpushed: 2 }), true],
  ['1 commit not on the remote', status({ unpushed: 1 }), true],
  ['a branch that is not on the remote, with no commit of its own', status({ unpushed: 0, localOnly: true }), true],
  ['a branch that is not on the remote, with commits', status({ unpushed: 3, localOnly: true }), true],
  ['2 commits not on the remote and local changes', status({ localChanges: [{ path: 'src/filters.ts', oldPath: undefined, code: ' M' }] }), true],
  ['2 commits not on the remote and the remote ahead, a diverged branch', status({ behindRemote: 1 }), true],
  ['nothing to send', status({ unpushed: 0 }), false],
  ['a merge in progress, with 2 commits not on the remote', status({ merging: true }), false],
  ['a merge in progress, with a branch that is not on the remote', status({ merging: true, unpushed: 0, localOnly: true }), false],
  ['a shallow clone, which counts nothing', status({ shallow: true }), false],
  ['a shallow clone with a branch that is not on the remote', status({ shallow: true, unpushed: 0, localOnly: true }), false],
  ['a detached HEAD, which has no branch to send to', status({ branch: { kind: 'detachedHead' } }), false],
  ['a detached HEAD with a branch that is not on the remote', status({ branch: { kind: 'detachedHead' }, unpushed: 0, localOnly: true }), false],
  ['a reading that failed', { kind: 'failed', detail: 'fatal: not a git repository' }, false],
  ['a reading that did not arrive yet, or a Sub-task with no worktree', undefined, false],
];

describe('when the Push applies to a worktree', () => {
  it.each(CASES)('is decided for %s', (_name, reading, applies) => {
    expect(pushApplies(reading)).toBe(applies);
  });

  it('applies exactly when the indicators show ↑{n} or local only on a branch, except during a merge, which keeps the piece and takes the button', () => {
    for (const [name, reading] of CASES) {
      if (reading === undefined || reading.kind !== 'read') continue;
      const shown = /↑|local only/.test(indicatorsOf(reading, TARGET.worktree).description);
      // A detached HEAD keeps its `↑{n}`, and has no branch of the same name to send to.
      expect(pushApplies(reading), name).toBe(shown && reading.branch.kind === 'branch' && !reading.merging);
    }
  });
});

describe('the confirmation of the Push', () => {
  it('names the branch and the remote, has the button Push, and counts the commits that are not on the remote', () => {
    expect(pushConfirmation(TARGET, status({ unpushed: 2 }))).toEqual({ title: 'Push ACME-201-invoice-filters to origin?', detail: '2 commits not on the remote yet.', button: 'Push' });
  });

  it('says 1 commit, in the singular', () => {
    expect(pushConfirmation(TARGET, status({ unpushed: 1 }))?.detail).toBe('1 commit not on the remote yet.');
  });

  it('says only that it creates the branch for a new branch with no commit of its own, with no line of zero commits', () => {
    expect(pushConfirmation(TARGET, status({ unpushed: 0, localOnly: true }))?.detail).toBe('Creates the branch on the remote.');
  });

  it('says the count first and then that it creates the branch, for a new branch with commits', () => {
    expect(pushConfirmation(TARGET, status({ unpushed: 3, localOnly: true }))?.detail).toBe('3 commits not on the remote yet.\nCreates the branch on the remote.');
  });

  it('says nothing about the tracking of the branch', () => {
    expect(JSON.stringify(pushConfirmation(TARGET, status()))).not.toMatch(/track|upstream/i);
  });

  it('is undefined when the Push no longer applies', () => {
    for (const [name, reading, applies] of CASES) if (!applies) expect(pushConfirmation(TARGET, reading), name).toBeUndefined();
  });
});

describe('the error notice of a Push that git refused', () => {
  const REJECTED = [
    'To /workspace/remotes/web-app.git',
    ' ! [rejected]        ACME-201-invoice-filters -> ACME-201-invoice-filters (fetch first)',
    "error: failed to push some refs to '/workspace/remotes/web-app.git'",
    'hint: Updates were rejected because the remote contains work that you do',
  ].join('\n');

  it('says the remote has commits you do not have, with Show output, for a refusal that is not a fast-forward', () => {
    expect(pushRefused(TARGET, { output: REJECTED })).toEqual({
      text: 'Push rejected: the remote has commits you do not have.',
      button: 'Show output',
      outputLine: `${TARGET.worktree}: To /workspace/remotes/web-app.git`,
      moreOutputLines: ['To /workspace/remotes/web-app.git', ' ! [rejected]        ACME-201-invoice-filters -> ACME-201-invoice-filters (fetch first)', "error: failed to push some refs to '/workspace/remotes/web-app.git'"],
    });
  });

  it('knows a rejection that says non-fast-forward as well', () => {
    const output = ' ! [rejected]        ACME-201-invoice-filters -> ACME-201-invoice-filters (non-fast-forward)\nerror: failed to push some refs';
    expect(pushRefused(TARGET, { output }).text).toBe('Push rejected: the remote has commits you do not have.');
  });

  it('says Push failed in {repo} ({shortKey}) with the first line of the error, and the button Show output, for any other failure', () => {
    const output = 'remote: Permission to acme/web-app.git denied.\nfatal: unable to access \'https://github.example/acme/web-app.git/\': The requested URL returned error: 403';
    expect(pushRefused(TARGET, { output })).toEqual({
      text: 'Push failed in web-app (201). remote: Permission to acme/web-app.git denied.',
      button: 'Show output',
      outputLine: `${TARGET.worktree}: remote: Permission to acme/web-app.git denied.`,
      moreOutputLines: ['remote: Permission to acme/web-app.git denied.', "fatal: unable to access 'https://github.example/acme/web-app.git/': The requested URL returned error: 403"],
    });
  });

  it('does not take a hook that refuses, or a rejection of another kind, for a remote ahead', () => {
    expect(pushRefused(TARGET, { output: ' ! [remote rejected] ACME-201-invoice-filters -> ACME-201-invoice-filters (pre-receive hook declined)' }).text).toMatch(/^Push failed in web-app \(201\)\./);
    expect(pushRefused(TARGET, { output: 'husky - pre-push script failed (code 1)' }).text).toBe('Push failed in web-app (201). husky - pre-push script failed (code 1)');
  });

  it('says git failed for an error with no line, with only the folder in the channel', () => {
    expect(pushRefused(TARGET, { output: '' })).toEqual({ text: 'Push failed in web-app (201). git failed', button: 'Show output', outputLine: `${TARGET.worktree}: git failed`, moreOutputLines: [] });
  });

  it('takes the user and the password of an address out of the notice and of the channel', () => {
    const warning = pushRefused(TARGET, { output: "fatal: unable to access 'https://usuario:segredo@host/r.git/': error 401" });
    expect(JSON.stringify(warning)).not.toMatch(/usuario|segredo/);
  });
});

/** The Push with git, the reading, the modal and the guards imitated: each thing it does goes to `done`, in order, and each call to the port of git to `calls`, with every argument. */
function imitated(options: { readings?: WorktreeStatus[]; confirm?: boolean; busy?: boolean[]; claimed?: boolean; start?: boolean; push?: PushResult } = {}): { ports: PushPorts; done: string[]; calls: unknown[][] } {
  const done: string[] = [];
  const calls: unknown[][] = [];
  const readings = [...(options.readings ?? [status(), status({ unpushed: 0 })])];
  const busy = [...(options.busy ?? [])];
  const ports: PushPorts = {
    git: { push: (...args: unknown[]) => (calls.push(args), done.push(`push ${String(args[0])} ${String(args[1])}`), Promise.resolve(options.push ?? { kind: 'done' })) },
    read: () => (done.push('read'), Promise.resolve(readings.length > 0 ? { status: readings.shift() as WorktreeStatus, preview: undefined } : undefined)),
    claim: () => (done.push('claim'), !(options.claimed ?? false)),
    release: () => void done.push('release'),
    confirm: (confirmation) => (done.push(`confirm ${confirmation.title}`), Promise.resolve(options.confirm ?? true)),
    busy: () => busy.shift() ?? false,
    start: (state) => (done.push(`start ${state?.status.kind === 'read' ? state.status.unpushed : 'other'}`), options.start ?? true),
    finish: () => void done.push('finish'),
  };
  return { ports, done, calls };
}

describe('the Push, in order', () => {
  it('reads the worktree, asks, puts it in running with the reading of the click, pushes the branch the question showed, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitated();
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Push ACME-201-invoice-filters to origin?', 'start 2', `push ${TARGET.worktree} ACME-201-invoice-filters`, 'read', 'finish', 'release']);
  });

  it('calls git with the worktree and the branch and nothing else, never an option to force', async () => {
    const { ports, calls } = imitated({ readings: [status({ unpushed: 0, localOnly: true }), status({ unpushed: 0 })] });
    await push(ports, TARGET);
    expect(calls).toEqual([[TARGET.worktree, 'ACME-201-invoice-filters']]);
    expect(JSON.stringify(calls)).not.toMatch(/force|--|\+/);
  });

  it('stops after the reading, with no question, no push and no notice, when there is nothing to send any more', async () => {
    const { ports, done } = imitated({ readings: [status({ unpushed: 0 })] });
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'release']);
  });

  it('stops after the reading, with no question, when a merge is in progress by the click', async () => {
    const { ports, done } = imitated({ readings: [status({ merging: true })] });
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'release']);
  });

  it('stops after the question, with no push and nothing in running, when the modal is cancelled', async () => {
    const { ports, done } = imitated({ confirm: false });
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', 'confirm Push ACME-201-invoice-filters to origin?', 'release']);
  });

  it('gives the error notice of the refusal after reading the worktree again, and takes it out of running', async () => {
    const { ports, done } = imitated({ readings: [status(), status()], push: { kind: 'failed', output: 'fatal: nope' } });
    expect((await push(ports, TARGET))?.text).toBe('Push failed in web-app (201). fatal: nope');
    expect(done).toEqual(['claim', 'read', 'confirm Push ACME-201-invoice-filters to origin?', 'start 2', `push ${TARGET.worktree} ACME-201-invoice-filters`, 'read', 'finish', 'release']);
  });

  it('does nothing, not even a reading, for a click while another click of the Push on the worktree is not over', async () => {
    const { ports, done } = imitated({ claimed: true });
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(done).toEqual(['claim']);
  });

  it('does nothing, not even a reading, for a click on a worktree that is busy', async () => {
    const { ports, done } = imitated({ busy: [true] });
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(done).toEqual(['claim', 'release']);
  });

  it('pushes nothing when the worktree became busy while the modal was open, or could not be put in running', async () => {
    for (const options of [{ busy: [false, true] }, { start: false }]) {
      const { ports, done } = imitated(options);
      expect(await push(ports, TARGET)).toBeUndefined();
      expect(done.some((line) => line.startsWith('push '))).toBe(false);
      expect(done).not.toContain('finish');
      expect(done.at(-1)).toBe('release');
    }
  });

  it('takes the worktree out of running and lets go of the click when git throws', async () => {
    const { ports, done } = imitated();
    ports.git.push = () => Promise.reject(new Error('spawn git ENOENT'));
    await expect(push(ports, TARGET)).rejects.toThrow('ENOENT');
    expect(done.slice(-2)).toEqual(['finish', 'release']);
  });
});
