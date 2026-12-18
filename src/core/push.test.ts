import { describe, expect, it } from 'vitest';
import { indicatorsOf } from './indicators.ts';
import type { CommittedFileReading, PushResult, WorktreeStatus } from './ports.ts';
import { alphaVersionOf, push, pushApplies, pushConfirmation, pushRefused, type PushPorts, type PushTarget } from './push.ts';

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
    expect(pushConfirmation(status({ unpushed: 2 }))).toEqual({ title: 'Push ACME-201-invoice-filters to origin?', detail: '2 commits not on the remote yet.', button: 'Push' });
  });

  it('says 1 commit, in the singular', () => {
    expect(pushConfirmation(status({ unpushed: 1 }))?.detail).toBe('1 commit not on the remote yet.');
  });

  it('says only that it creates the branch for a new branch with no commit of its own, with no line of zero commits', () => {
    expect(pushConfirmation(status({ unpushed: 0, localOnly: true }))?.detail).toBe('Creates the branch on the remote.');
  });

  it('says the count first and then that it creates the branch, for a new branch with commits', () => {
    expect(pushConfirmation(status({ unpushed: 3, localOnly: true }))?.detail).toBe('3 commits not on the remote yet.\nCreates the branch on the remote.');
  });

  it('ends the detail with the alpha line, after the count and the new branch, with the version as it is written', () => {
    const alpha = 'Version 1.4.0-alpha.2 contains "alpha": this push may publish a package.';
    expect(pushConfirmation(status({ unpushed: 2 }), '1.4.0-alpha.2')?.detail).toBe(`2 commits not on the remote yet.\n${alpha}`);
    expect(pushConfirmation(status({ unpushed: 3, localOnly: true }), '1.4.0-alpha.2')?.detail).toBe(`3 commits not on the remote yet.\nCreates the branch on the remote.\n${alpha}`);
    expect(pushConfirmation(status({ unpushed: 0, localOnly: true }), '1.4.0-ALPHA.2')?.detail).toBe('Creates the branch on the remote.\nVersion 1.4.0-ALPHA.2 contains "alpha": this push may publish a package.');
  });

  it('has no alpha line with no version to warn about', () => {
    expect(pushConfirmation(status({ unpushed: 2 }), undefined)?.detail).toBe('2 commits not on the remote yet.');
  });

  it('says nothing about the tracking of the branch', () => {
    expect(JSON.stringify(pushConfirmation(status()))).not.toMatch(/track|upstream/i);
  });

  it('is undefined when the Push no longer applies', () => {
    for (const [name, reading, applies] of CASES) if (!applies) expect(pushConfirmation(reading), name).toBeUndefined();
  });
});

describe('the version of the package the Push warns about', () => {
  const WORKTREE = TARGET.worktree;

  it.each([
    ['an alpha version', '{"name":"shared-types","version":"1.4.0-alpha.2"}', '1.4.0-alpha.2'],
    ['an ALPHA version, as it is written', '{"version":"1.4.0-ALPHA.2"}', '1.4.0-ALPHA.2'],
    ['an Alpha version, as it is written', '{"version":"2.0.0-Alpha"}', '2.0.0-Alpha'],
    ['alpha anywhere in the version', '{"version":"alpha"}', 'alpha'],
    ['a manifest with more than the version', '{"name":"x","private":true,"version":"0.1.0-alpha","scripts":{}}', '0.1.0-alpha'],
    ['a manifest that begins with a byte order mark', '\uFEFF{"version":"1.0.0-alpha.1"}', '1.0.0-alpha.1'],
  ])('warns for %s', (_name, text, version) => {
    expect(alphaVersionOf(WORKTREE, manifestOf(text))).toEqual({ version, outputLine: undefined });
  });

  it.each([
    ['a stable version', '{"version":"1.4.0"}'],
    ['a beta version', '{"version":"1.4.0-beta.1"}'],
    ['an alpha in another field, not in the version', '{"name":"alpha-kit","version":"1.4.0","description":"alpha"}'],
  ])('does not warn for %s, and says nothing in the channel', (_name, text) => {
    expect(alphaVersionOf(WORKTREE, manifestOf(text))).toEqual({ version: undefined, outputLine: undefined });
  });

  it.each<[string, CommittedFileReading]>([
    ['a path that the last commit does not have', { kind: 'failed', detail: "fatal: path 'package.json' does not exist in 'HEAD'" }],
    ['a path that is on the disk only', { kind: 'failed', detail: "fatal: path 'package.json' exists on disk, but not in 'HEAD'" }],
  ])('does not warn and says nothing in the channel for %s', (_name, reading) => {
    expect(alphaVersionOf(WORKTREE, reading)).toEqual({ version: undefined, outputLine: undefined });
  });

  it('does not warn, and writes {folder}: package.json: {error} in the channel, for a manifest that is not JSON', () => {
    const { version, outputLine } = alphaVersionOf(WORKTREE, manifestOf('{"version": "1.4.0-alpha.2",}'));
    expect(version).toBeUndefined();
    expect(outputLine).toMatch(new RegExp(`^${WORKTREE}: package\\.json: \\S`));
  });

  it('does not warn, and says the version is missing, for a manifest with no version, or one that is not an object', () => {
    for (const text of ['{}', '{"name":"x"}', '[]', 'null', '"1.4.0-alpha"', '42']) {
      expect(alphaVersionOf(WORKTREE, manifestOf(text)), text).toEqual({ version: undefined, outputLine: `${WORKTREE}: package.json: version is missing` });
    }
  });

  it('does not warn, and says the version is not text, for a version that is not a string, even one that holds alpha', () => {
    for (const text of ['{"version":1}', '{"version":null}', '{"version":["1.4.0-alpha"]}', '{"version":{"alpha":true}}', '{"version":false}']) {
      expect(alphaVersionOf(WORKTREE, manifestOf(text)), text).toEqual({ version: undefined, outputLine: `${WORKTREE}: package.json: version is not text` });
    }
  });

  it('does not warn, and writes the first line of the error in the channel, for any other failure of git', () => {
    expect(alphaVersionOf(WORKTREE, { kind: 'failed', detail: 'fatal: not a git repository (or any of the parent directories): .git' })).toEqual({
      version: undefined,
      outputLine: `${WORKTREE}: package.json: fatal: not a git repository (or any of the parent directories): .git`,
    });
    expect(alphaVersionOf(WORKTREE, { kind: 'failed', detail: 'git failed' }).outputLine).toBe(`${WORKTREE}: package.json: git failed`);
  });

  it('takes the user and the password of an address out of the channel line', () => {
    const { outputLine } = alphaVersionOf(WORKTREE, { kind: 'failed', detail: "fatal: unable to access 'https://usuario:segredo@host/r.git/'" });
    expect(outputLine).not.toMatch(/usuario|segredo/);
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

/** What git says for a `package.json` that the last commit does not have. */
const MISSING: CommittedFileReading = { kind: 'failed', detail: "fatal: path 'package.json' does not exist in 'HEAD'" };

/** The `package.json` of the last commit, with this text. */
const manifestOf = (text: string): CommittedFileReading => ({ kind: 'bytes', bytes: new TextEncoder().encode(text) });

/** The Push with git, the reading, the modal and the guards imitated: each thing it does goes to `done`, in order, and each call to the port of git to `calls`, with every argument. */
function imitated(options: { readings?: WorktreeStatus[]; confirm?: boolean; busy?: boolean[]; claimed?: boolean; start?: boolean; push?: PushResult; manifest?: CommittedFileReading } = {}): { ports: PushPorts; done: string[]; calls: unknown[][]; lines: string[]; confirmations: { title: string; detail: string }[] } {
  const done: string[] = [];
  const calls: unknown[][] = [];
  const lines: string[] = [];
  const confirmations: { title: string; detail: string }[] = [];
  const readings = [...(options.readings ?? [status(), status({ unpushed: 0 })])];
  const busy = [...(options.busy ?? [])];
  const ports: PushPorts = {
    git: {
      push: (...args: unknown[]) => (calls.push(args), done.push(`push ${String(args[0])} ${String(args[1])}`), Promise.resolve(options.push ?? { kind: 'done' })),
      readCommittedFile: (worktree, path) => (done.push(`readCommittedFile ${worktree} ${path}`), Promise.resolve(options.manifest ?? MISSING)),
    },
    log: (line) => (done.push('log'), void lines.push(line)),
    read: () => (done.push('read'), Promise.resolve(readings.length > 0 ? { status: readings.shift() as WorktreeStatus, preview: undefined } : undefined)),
    claim: () => (done.push('claim'), !(options.claimed ?? false)),
    release: () => void done.push('release'),
    confirm: (confirmation) => (done.push(`confirm ${confirmation.title}`), confirmations.push(confirmation), Promise.resolve(options.confirm ?? true)),
    busy: () => busy.shift() ?? false,
    start: (state) => (done.push(`start ${state?.status.kind === 'read' ? state.status.unpushed : 'other'}`), options.start ?? true),
    finish: () => void done.push('finish'),
  };
  return { ports, done, calls, lines, confirmations };
}

describe('the Push, in order', () => {
  it('reads the worktree, asks, puts it in running with the reading of the click, pushes the branch the question showed, reads it again, and takes it out of running, with no notice', async () => {
    const { ports, done } = imitated();
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(done).toEqual(['claim', 'read', `readCommittedFile ${TARGET.worktree} package.json`, 'confirm Push ACME-201-invoice-filters to origin?', 'start 2', `push ${TARGET.worktree} ACME-201-invoice-filters`, 'read', 'finish', 'release']);
  });

  it('calls git with the worktree and the branch and nothing else, never an option to force', async () => {
    const { ports, calls } = imitated({ readings: [status({ unpushed: 0, localOnly: true }), status({ unpushed: 0 })] });
    await push(ports, TARGET);
    expect(calls).toEqual([[TARGET.worktree, 'ACME-201-invoice-filters']]);
    expect(JSON.stringify(calls)).not.toMatch(/force|--|\+/);
  });

  it('reads the package.json of the last commit after the reading of the worktree and before the question, and puts the alpha line at the end of the detail', async () => {
    const { ports, done, confirmations, lines } = imitated({ manifest: manifestOf('{"version":"1.4.0-alpha.2"}') });
    await push(ports, TARGET);
    expect(done.slice(0, 4)).toEqual(['claim', 'read', `readCommittedFile ${TARGET.worktree} package.json`, 'confirm Push ACME-201-invoice-filters to origin?']);
    expect(confirmations[0]?.detail).toBe('2 commits not on the remote yet.\nVersion 1.4.0-alpha.2 contains "alpha": this push may publish a package.');
    expect(lines).toEqual([]);
  });

  it('asks the usual question, with no alpha line and nothing in the channel, when the last commit has no package.json', async () => {
    const { ports, confirmations, lines } = imitated();
    await push(ports, TARGET);
    expect(confirmations[0]?.detail).toBe('2 commits not on the remote yet.');
    expect(lines).toEqual([]);
  });

  it('asks the usual question and writes {folder}: package.json: {error} in the channel, once, before the question, for a package.json that cannot be read', async () => {
    const { ports, done, confirmations, lines } = imitated({ manifest: manifestOf('{"version":7}') });
    expect(await push(ports, TARGET)).toBeUndefined();
    expect(confirmations[0]?.detail).toBe('2 commits not on the remote yet.');
    expect(lines).toEqual([`${TARGET.worktree}: package.json: version is not text`]);
    expect(done.indexOf('log')).toBeLessThan(done.findIndex((line) => line.startsWith('confirm')));
    expect(done.filter((line) => line.startsWith('push '))).toHaveLength(1);
  });

  it('does not read the package.json when the Push no longer applies', async () => {
    const { ports, done } = imitated({ readings: [status({ unpushed: 0 })] });
    await push(ports, TARGET);
    expect(done.some((line) => line.startsWith('readCommittedFile'))).toBe(false);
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
    expect(done).toEqual(['claim', 'read', `readCommittedFile ${TARGET.worktree} package.json`, 'confirm Push ACME-201-invoice-filters to origin?', 'release']);
  });

  it('gives the error notice of the refusal after reading the worktree again, and takes it out of running', async () => {
    const { ports, done } = imitated({ readings: [status(), status()], push: { kind: 'failed', output: 'fatal: nope' } });
    expect((await push(ports, TARGET))?.text).toBe('Push failed in web-app (201). fatal: nope');
    expect(done).toEqual(['claim', 'read', `readCommittedFile ${TARGET.worktree} package.json`, 'confirm Push ACME-201-invoice-filters to origin?', 'start 2', `push ${TARGET.worktree} ACME-201-invoice-filters`, 'read', 'finish', 'release']);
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
