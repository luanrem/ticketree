import { describe, expect, it } from 'vitest';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { AddWorktreeResult, DiskPort, GitPort, RemovalResult } from './ports.ts';
import { branchNameBox, nameBoxOf, repoStep, START_REPO_HELP, startRepos, startSubtask, startTitle, type StartRepo, type StartTarget } from './start-subtask.ts';

const repo = (name: string, defaultBranch = 'main'): StartRepo => ({ name, clone: `/workspace/${name}`, defaultBranch });

/** The repos of the sandbox, out of order, as the Reference list may have them. */
const SANDBOX = [repo('web-app'), repo('admin-tools', 'master'), repo('shared-types'), repo('billing-api'), repo('legacy-reports'), repo('docs-site')];

const ACME_102: StartTarget = { key: 'ACME-102', shortKey: '102', folder: '/workspace/z-tickets/ACME-100/ACME-102', repo: 'web-app', title: '[web-app] Show late fee' };

describe('the title of the steps of the Start', () => {
  it('is Start and the short key of the Sub-task: Start 102', () => {
    expect(startTitle(ACME_102)).toBe('Start 102');
  });
});

describe('repoStep, the step of the repo', () => {
  const step = (repos: StartRepo[], proposed: string) => repoStep({ title: 'Start 102', help: START_REPO_HELP }, repos, proposed);

  it('has the title and the help text it is given: Start 102 and Pick the repo', () => {
    expect(step(SANDBOX, 'web-app')).toMatchObject({ title: 'Start 102', help: 'Pick the repo' });
  });

  it('lists the repos in alphabetical order, each with its name as the label', () => {
    expect(step(SANDBOX, 'web-app').options.map((option) => option.label)).toEqual(['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app']);
  });

  it('orders the names as the Explorer does, with no regard to case', () => {
    expect(step([repo('Zeta'), repo('alpha'), repo('Beta')], '').options.map((option) => option.label)).toEqual(['alpha', 'Beta', 'Zeta']);
  });

  it('keeps with each option the repo it stands for, so that the choice says which clone and which default', () => {
    expect(step(SANDBOX, 'web-app').options[0]?.repo).toEqual({ name: 'admin-tools', clone: '/workspace/admin-tools', defaultBranch: 'master' });
  });

  it.each([
    ['the repo of the row, which is among the options', 'web-app', 'web-app'],
    ['another repo of the list', 'billing-api', 'billing-api'],
    ['no repo, for a Sub-task with no plan and no saved PR such as ACME-301', '', undefined],
    ['a repo that is not among the options', 'mobile-app', undefined],
    ['a repo that differs from an option only in case', 'Web-App', undefined],
  ])('marks, for %s, %s', (_name, proposed, marked) => {
    expect(step(SANDBOX, proposed).picked).toBe(marked);
  });
});

describe('branchNameBox, the box of the name of the new branch', () => {
  it('has the title Start 102, the help text with the default of the clone chosen, and the proposed name as its value', () => {
    expect(branchNameBox(ACME_102, repo('web-app'), '{key}-{slug}')).toEqual({ title: 'Start 102', prompt: 'Name the new branch, made from origin/main', value: 'ACME-102-show-late-fee' });
  });

  it('says the default of the clone chosen, origin/master for admin-tools', () => {
    expect(branchNameBox(ACME_102, repo('admin-tools', 'master'), '{key}-{slug}').prompt).toBe('Name the new branch, made from origin/master');
  });

  it('fills the value with the template of the setting', () => {
    expect(branchNameBox(ACME_102, repo('web-app'), 'feature/{key}-{slug}').value).toBe('feature/ACME-102-show-late-fee');
  });
});

describe('startRepos, the repos the Start can create a worktree of', () => {
  it('takes each clone of the Reference with its folder and its default, and leaves out a clone whose default is unknown', () => {
    expect(
      startRepos([
        { name: 'web-app', path: '/workspace/web-app', branch: 'main', defaultBranch: 'main', reasons: [] },
        { name: 'admin-tools', path: '/workspace/admin-tools', branch: 'ACME-104-audit-log', defaultBranch: 'master', reasons: ['on a Sub-task branch'] },
        { name: 'old-tool', path: '/workspace/old-tool', branch: 'main', defaultBranch: undefined, reasons: ['default branch unknown'] },
      ]),
    ).toEqual([
      { name: 'web-app', clone: '/workspace/web-app', defaultBranch: 'main' },
      { name: 'admin-tools', clone: '/workspace/admin-tools', defaultBranch: 'master' },
    ]);
  });
});

describe('nameBoxOf, the box of the name ready to open', () => {
  it('has the box of the name, and refuses by the branches of the clone of the repo chosen, listed once', async () => {
    const { git, calls } = recording();
    const reading = await nameBoxOf(git, ACME_102, repo('web-app'), '{key}-{slug}');
    expect(reading.kind === 'box' && reading.box).toEqual({ title: 'Start 102', prompt: 'Name the new branch, made from origin/main', value: 'ACME-102-show-late-fee' });
    expect(reading.kind === 'box' && [reading.refusal('ACME-201-invoice-filters'), reading.refusal(''), reading.refusal('ACME-102-show-late-fee')]).toEqual([
      'Branch ACME-201-invoice-filters already exists.',
      'Enter a branch name.',
      undefined,
    ]);
    expect(calls).toEqual([['listLocalBranches', '/workspace/web-app']]);
  });

  it('ends the Start with its error notice when the branches of the clone cannot be listed', async () => {
    const { git } = recording();
    const reading = await nameBoxOf({ ...git, listLocalBranches: () => Promise.resolve({ kind: 'failed', output: 'fatal: bad object refs/heads/broken' }) }, ACME_102, repo('web-app'), '{key}-{slug}');
    expect(reading).toEqual({
      kind: 'failed',
      warning: {
        text: 'Start failed in web-app (102). fatal: bad object refs/heads/broken',
        button: 'Show output',
        outputLine: '/workspace/z-tickets/ACME-100/ACME-102/web-app: fatal: bad object refs/heads/broken',
        moreOutputLines: ['fatal: bad object refs/heads/broken'],
      },
    });
  });
});

/** A git that records each call of the Start, in order, and answers the creation of the worktree with `added`. */
function recording(added: AddWorktreeResult = { kind: 'added' }): { git: GitPort; calls: string[][] } {
  const calls: string[][] = [];
  const inner = createExampleGit('/workspace');
  const git: GitPort = {
    ...inner,
    listLocalBranches: (clone) => (calls.push(['listLocalBranches', clone]), inner.listLocalBranches(clone)),
    addWorktreeOnNewBranch: (clone, folder, branch, defaultBranch) => (calls.push(['addWorktreeOnNewBranch', clone, folder, branch, defaultBranch]), Promise.resolve(added)),
  };
  return { git, calls };
}

/** The ports of the Start with the example disk, where the folder of ACME-102 has no folder web-app, and a git that records each call. */
function startPorts(added: AddWorktreeResult = { kind: 'added' }): { git: GitPort; disk: DiskPort; calls: string[][] } {
  return { ...recording(added), disk: createMemoryDisk({ [`${ACME_102.folder}/ACME-102.md`]: '' }) };
}

describe('startSubtask, on a new branch', () => {
  it('creates, from the clone of the Reference, the worktree in a folder with the name of the repo inside the folder of the Sub-task, on the branch, from the default of the clone', async () => {
    const ports = startPorts();
    await startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch: 'ACME-102-show-late-fee' });
    expect(ports.calls.filter(([name]) => name === 'addWorktreeOnNewBranch')).toEqual([['addWorktreeOnNewBranch', '/workspace/web-app', '/workspace/z-tickets/ACME-100/ACME-102/web-app', 'ACME-102-show-late-fee', 'main']]);
  });

  it('takes the name without the spaces of its ends', async () => {
    const ports = startPorts();
    await startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch: '  ACME-102-fee ' });
    expect(ports.calls.find(([name]) => name === 'addWorktreeOnNewBranch')?.[3]).toBe('ACME-102-fee');
  });

  it('says it was created, and where the worktree is, when git creates it', async () => {
    expect(await startSubtask(startPorts(), { target: ACME_102, repo: repo('web-app'), branch: 'ACME-102-show-late-fee' })).toEqual({ kind: 'started', worktree: '/workspace/z-tickets/ACME-100/ACME-102/web-app' });
  });

  describe('when git refuses', () => {
    const start = (output: string) => startSubtask(startPorts({ kind: 'failed', output }), { target: ACME_102, repo: repo('web-app'), branch: 'bad..name' });

    it("gives the error notice Start failed in {repo} ({shortKey}). with the first line of the error and the button Show output: fatal: 'bad..name' is not a valid branch name", async () => {
      expect(await start("fatal: 'bad..name' is not a valid branch name")).toEqual({
        kind: 'failed',
        warning: {
          text: "Start failed in web-app (102). fatal: 'bad..name' is not a valid branch name",
          button: 'Show output',
          outputLine: "/workspace/z-tickets/ACME-100/ACME-102/web-app: fatal: 'bad..name' is not a valid branch name",
          moreOutputLines: ["fatal: 'bad..name' is not a valid branch name"],
        },
      });
    });

    it('takes the first line that is not a hint, and leaves the hints out of the lines of the output channel', async () => {
      const result = await start("hint: Use 'git branch -m' to rename it.\nfatal: a branch named 'bad..name' already exists\nmore detail");
      expect(result.kind === 'failed' && result.warning).toMatchObject({
        text: "Start failed in web-app (102). fatal: a branch named 'bad..name' already exists",
        moreOutputLines: ["fatal: a branch named 'bad..name' already exists", 'more detail'],
      });
    });

    it.each([
      ['empty', ''],
      ['only of hints', 'hint: one\nhint: two'],
    ])('says git failed for an error %s', async (_name, output) => {
      const result = await start(output);
      expect(result.kind === 'failed' && result.warning.text).toBe('Start failed in web-app (102). git failed');
    });

    it('cleans the user and the password of an address out of the notice and the lines of the output channel', async () => {
      const result = await start("fatal: unable to access 'https://sam:secret@git.example/acme/web-app.git/'");
      expect(JSON.stringify(result)).not.toContain('secret');
      expect(result.kind === 'failed' && result.warning.text).toBe("Start failed in web-app (102). fatal: unable to access 'https://git.example/acme/web-app.git/'");
    });
  });
});

/** How git's creation of the worktree ends, in a test of what the Start undoes: what it leaves behind when it fails with `output`. */
interface Creation {
  output: string;
  /** The new branch is left in the clone, as when the checkout of the files fails after git made the branch. */
  branch: boolean;
  /** The folder of the worktree is left, with a file in it, as when git is stopped before it cleans up. */
  folder: boolean;
  /** An empty folder that was there before is taken away, as git takes away the folder of a worktree it fails to make. */
  takesEmptyFolder?: boolean;
}

/**
 * The clone of web-app and the folder of ACME-102 as the Start sees them, through its two ports, and every call of the Start that changes or reads them, in order. Before the click
 * the clone has `branches`, and the folder of ACME-102 has, by the name web-app, nothing, an empty folder or a folder with a file. `creation` stands in for git creating the
 * worktree, which works unless it says how it fails; `removal`, `deletion` and the readings stand in for git undoing it, and for the readings of the clone and of the disk.
 */
function clone(
  options: {
    branches?: string[];
    before?: 'nothing' | 'emptyFolder' | 'folderWithFile';
    creation?: Creation;
    removal?: RemovalResult;
    deletion?: RemovalResult;
    /** Each reading of the branches fails with this output, from the nth on (1 is the one before the creation). */
    branchesFailFrom?: { reading: number; output: string };
    /** Each listing of the folder of ACME-102 throws this error, from the nth on. */
    folderFailsFrom?: { listing: number; error: Error };
    /** The creation of a folder throws this error. */
    createFolderFails?: Error;
  } = {},
): { git: GitPort; disk: DiskPort; calls: string[][]; branches: Set<string>; folder: () => 'nothing' | 'emptyFolder' | 'folderWithFile' } {
  const calls: string[][] = [];
  const branches = new Set(options.branches ?? ['main']);
  let folder = options.before ?? 'nothing';
  let branchReadings = 0;
  let folderListings = 0;
  const git: GitPort = {
    ...createExampleGit('/workspace'),
    listLocalBranches(at) {
      calls.push(['listLocalBranches', at]);
      const failing = options.branchesFailFrom;
      if (failing && ++branchReadings >= failing.reading) return Promise.resolve({ kind: 'failed', output: failing.output });
      return Promise.resolve({ kind: 'branches', names: [...branches] });
    },
    addWorktreeOnNewBranch(at, path, branch, defaultBranch) {
      calls.push(['addWorktreeOnNewBranch', at, path, branch, defaultBranch]);
      const failure = options.creation;
      if (failure === undefined) {
        branches.add(branch);
        folder = 'folderWithFile';
        return Promise.resolve({ kind: 'added' });
      }
      if (failure.branch) branches.add(branch);
      if (failure.folder) folder = 'folderWithFile';
      if (failure.takesEmptyFolder && folder === 'emptyFolder') folder = 'nothing';
      return Promise.resolve({ kind: 'failed', output: failure.output });
    },
    removeWorktree(at, path) {
      calls.push(['removeWorktree', at, path]);
      const result = options.removal ?? { kind: 'removed' };
      if (result.kind === 'removed') folder = 'nothing';
      return Promise.resolve(result);
    },
    deleteBranch(at, branch) {
      calls.push(['deleteBranch', at, branch]);
      const result = options.deletion ?? { kind: 'removed' };
      if (result.kind === 'removed') branches.delete(branch);
      return Promise.resolve(result);
    },
  };
  const disk: DiskPort = {
    ...createMemoryDisk({}),
    list(path) {
      calls.push(['list', path]);
      const failing = options.folderFailsFrom;
      if (failing && ++folderListings >= failing.listing) return Promise.reject(failing.error);
      return Promise.resolve(path === ACME_102.folder && folder !== 'nothing' ? [{ name: 'web-app', kind: 'directory', link: false }] : []);
    },
    createFolder(path, given) {
      calls.push(['createFolder', path, JSON.stringify(given)]);
      if (options.createFolderFails) return Promise.reject(options.createFolderFails);
      if (path === `${ACME_102.folder}/web-app`) folder = 'emptyFolder';
      return Promise.resolve();
    },
  };
  return { git, disk, calls, branches, folder: () => folder };
}

const WEB_APP = '/workspace/web-app';
const WORKTREE = `${ACME_102.folder}/web-app`;
const INVALID = "fatal: 'bad..name' is not a valid branch name";
const SMUDGE = 'error: external filter false failed 1\nfatal: src/index.ts: smudge filter bad failed';

describe('startSubtask, what it undoes when the creation fails', () => {
  const startIn = (ports: ReturnType<typeof clone>, branch = 'ACME-102-show-late-fee') => startSubtask(ports, { target: ACME_102, repo: repo('web-app'), branch });
  const undoing = (calls: string[][]) => calls.filter(([name]) => ['removeWorktree', 'deleteBranch', 'createFolder'].includes(name ?? ''));

  it('notes, before the creation, the branches of the clone and what is in the folder of the Sub-task', async () => {
    const ports = clone();
    await startIn(ports);
    expect(ports.calls.slice(0, 2).map(([name, at]) => [name, at]).sort()).toEqual([
      ['list', ACME_102.folder],
      ['listLocalBranches', WEB_APP],
    ]);
    expect(ports.calls[2]?.[0]).toBe('addWorktreeOnNewBranch');
  });

  it('undoes nothing when the Start works', async () => {
    const ports = clone();
    expect(await startIn(ports)).toEqual({ kind: 'started', worktree: WORKTREE });
    expect(undoing(ports.calls)).toEqual([]);
  });

  it('undoes nothing when git refuses before it made anything, such as an invalid name, and the notice is the refusal of git', async () => {
    const ports = clone({ creation: { output: INVALID, branch: false, folder: false } });
    const result = await startIn(ports, 'bad..name');
    expect(undoing(ports.calls)).toEqual([]);
    expect(result).toEqual({ kind: 'failed', warning: { text: `Start failed in web-app (102). ${INVALID}`, button: 'Show output', outputLine: `${WORKTREE}: ${INVALID}`, moreOutputLines: [INVALID] } });
  });

  it('deletes the new branch that git made before the checkout of the files failed, and leaves the folder of the Sub-task as it was', async () => {
    const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false } });
    const result = await startIn(ports);
    expect(undoing(ports.calls)).toEqual([['deleteBranch', WEB_APP, 'ACME-102-show-late-fee']]);
    expect([...ports.branches]).toEqual(['main']);
    expect(ports.folder()).toBe('nothing');
    expect(result.kind === 'failed' && result.warning.text).toBe('Start failed in web-app (102). error: external filter false failed 1');
  });

  it('takes away the worktree that git left, and then its branch, which git cannot delete while a worktree is on it', async () => {
    const ports = clone({ creation: { output: SMUDGE, branch: true, folder: true } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([
      ['removeWorktree', WEB_APP, WORKTREE],
      ['deleteBranch', WEB_APP, 'ACME-102-show-late-fee'],
    ]);
    expect([ports.folder(), [...ports.branches]]).toEqual(['nothing', ['main']]);
  });

  it('deletes the branch by the name without the spaces of its ends, the one git made', async () => {
    const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false } });
    await startIn(ports, '  ACME-102-fee ');
    expect(undoing(ports.calls)).toEqual([['deleteBranch', WEB_APP, 'ACME-102-fee']]);
  });

  it('does not touch a branch that was there before the click', async () => {
    const ports = clone({ branches: ['main', 'ACME-102-show-late-fee'], creation: { output: "fatal: a branch named 'ACME-102-show-late-fee' already exists", branch: true, folder: false } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([]);
    expect([...ports.branches]).toEqual(['main', 'ACME-102-show-late-fee']);
  });

  it('does not touch a folder web-app that was there before the click, with files in it', async () => {
    const ports = clone({ before: 'folderWithFile', creation: { output: `fatal: '${WORKTREE}' already exists`, branch: false, folder: true } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([]);
    expect(ports.folder()).toBe('folderWithFile');
  });

  it('makes again the empty folder web-app that was there before the click, when git took it away with the worktree it failed to make', async () => {
    const ports = clone({ before: 'emptyFolder', creation: { output: SMUDGE, branch: true, folder: false, takesEmptyFolder: true } });
    await startIn(ports);
    expect(undoing(ports.calls)).toEqual([
      ['createFolder', WORKTREE, JSON.stringify({ parents: false })],
      ['deleteBranch', WEB_APP, 'ACME-102-show-late-fee'],
    ]);
    expect(ports.folder()).toBe('emptyFolder');
  });

  describe('when it cannot note what is there before the creation', () => {
    it('ends with the error notice of the Start and creates nothing, when the branches of the clone cannot be listed', async () => {
      const ports = clone({ branchesFailFrom: { reading: 1, output: 'fatal: bad object refs/heads/broken' } });
      const result = await startIn(ports);
      expect(ports.calls.map(([name]) => name)).not.toContain('addWorktreeOnNewBranch');
      expect(result).toEqual({
        kind: 'failed',
        warning: { text: 'Start failed in web-app (102). fatal: bad object refs/heads/broken', button: 'Show output', outputLine: `${WORKTREE}: fatal: bad object refs/heads/broken`, moreOutputLines: ['fatal: bad object refs/heads/broken'] },
      });
    });

    it('ends with the error notice of the Start and creates nothing, when the folder of the Sub-task cannot be listed', async () => {
      const ports = clone({ folderFailsFrom: { listing: 1, error: new Error(`EACCES: permission denied, scandir '${ACME_102.folder}'`) } });
      const result = await startIn(ports);
      expect(ports.calls.map(([name]) => name)).not.toContain('addWorktreeOnNewBranch');
      expect(result.kind === 'failed' && result.warning).toMatchObject({
        text: `Start failed in web-app (102). EACCES: permission denied, scandir '${ACME_102.folder}'`,
        outputLine: `${WORKTREE}: EACCES: permission denied, scandir '${ACME_102.folder}'`,
      });
    });

    it('gives the notice of the first reading that failed, and writes the other to the output channel, when neither the folder nor the branches can be read', async () => {
      const ports = clone({ folderFailsFrom: { listing: 1, error: new Error('EIO: i/o error') }, branchesFailFrom: { reading: 1, output: 'hint: x\nfatal: bad object refs/heads/broken' } });
      const result = await startIn(ports);
      expect(ports.calls.map(([name]) => name)).not.toContain('addWorktreeOnNewBranch');
      expect(result).toEqual({
        kind: 'failed',
        warning: { text: 'Start failed in web-app (102). EIO: i/o error', button: 'Show output', outputLine: `${WORKTREE}: EIO: i/o error`, moreOutputLines: ['EIO: i/o error', `${WEB_APP}: fatal: bad object refs/heads/broken`] },
      });
    });
  });

  describe('when the undoing fails', () => {
    it('writes the failure of taking the worktree away to the output channel, under the error, and keeps the notice of the creation', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: true }, removal: { kind: 'failed', output: 'hint: x\nfatal: cannot remove a locked working tree' }, deletion: { kind: 'failed', output: `error: cannot delete branch 'ACME-102-show-late-fee' used by worktree at '${WORKTREE}'` } });
      const result = await startIn(ports);
      expect(result.kind === 'failed' && result.warning).toEqual({
        text: 'Start failed in web-app (102). error: external filter false failed 1',
        button: 'Show output',
        outputLine: `${WORKTREE}: error: external filter false failed 1`,
        moreOutputLines: [
          'error: external filter false failed 1',
          'fatal: src/index.ts: smudge filter bad failed',
          `${WORKTREE}: fatal: cannot remove a locked working tree`,
          `${WEB_APP}: error: cannot delete branch 'ACME-102-show-late-fee' used by worktree at '${WORKTREE}'`,
        ],
      });
    });

    it('writes the failure of deleting the new branch to the output channel, under the error, and keeps the notice of the creation', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false }, deletion: { kind: 'failed', output: 'hint: x\nerror: unable to delete the ref' } });
      const result = await startIn(ports);
      expect([...ports.branches]).toEqual(['main', 'ACME-102-show-late-fee']);
      expect(result.kind === 'failed' && result.warning).toMatchObject({
        text: 'Start failed in web-app (102). error: external filter false failed 1',
        moreOutputLines: ['error: external filter false failed 1', 'fatal: src/index.ts: smudge filter bad failed', `${WEB_APP}: error: unable to delete the ref`],
      });
    });

    it('writes to the output channel that the branches of the clone could not be listed again, and deletes no branch', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false }, branchesFailFrom: { reading: 2, output: 'fatal: bad object refs/heads/broken' } });
      const result = await startIn(ports);
      expect(undoing(ports.calls)).toEqual([]);
      expect(result.kind === 'failed' && result.warning.moreOutputLines?.at(-1)).toBe(`${WEB_APP}: fatal: bad object refs/heads/broken`);
    });

    it('writes to the output channel that the folder of the Sub-task could not be listed again, and takes no worktree away', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: true }, folderFailsFrom: { listing: 2, error: new Error('EIO: i/o error') } });
      const result = await startIn(ports);
      expect(undoing(ports.calls)).toEqual([['deleteBranch', WEB_APP, 'ACME-102-show-late-fee']]);
      expect(result.kind === 'failed' && result.warning.moreOutputLines?.at(-1)).toBe(`${ACME_102.folder}: EIO: i/o error`);
    });

    it('writes to the output channel that the empty folder could not be made again', async () => {
      const ports = clone({ before: 'emptyFolder', creation: { output: SMUDGE, branch: false, folder: false, takesEmptyFolder: true }, createFolderFails: new Error('EACCES: permission denied') });
      const result = await startIn(ports);
      expect(result.kind === 'failed' && result.warning.moreOutputLines?.at(-1)).toBe(`${WORKTREE}: EACCES: permission denied`);
    });

    it('cleans the user and the password of an address out of the lines of the undoing', async () => {
      const ports = clone({ creation: { output: SMUDGE, branch: true, folder: false }, deletion: { kind: 'failed', output: "fatal: unable to access 'https://sam:secret@git.example/acme/web-app.git/'" } });
      const result = await startIn(ports);
      expect(JSON.stringify(result)).not.toContain('secret');
    });
  });
});
