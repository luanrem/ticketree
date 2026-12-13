import { describe, expect, it } from 'vitest';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import type { AddWorktreeResult, GitPort } from './ports.ts';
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

describe('startSubtask, on a new branch', () => {
  it('creates, from the clone of the Reference, the worktree in a folder with the name of the repo inside the folder of the Sub-task, on the branch, from the default of the clone', async () => {
    const { git, calls } = recording();
    await startSubtask(git, { target: ACME_102, repo: repo('web-app'), branch: 'ACME-102-show-late-fee' });
    expect(calls).toEqual([['addWorktreeOnNewBranch', '/workspace/web-app', '/workspace/z-tickets/ACME-100/ACME-102/web-app', 'ACME-102-show-late-fee', 'main']]);
  });

  it('takes the name without the spaces of its ends', async () => {
    const { git, calls } = recording();
    await startSubtask(git, { target: ACME_102, repo: repo('web-app'), branch: '  ACME-102-fee ' });
    expect(calls[0]?.[3]).toBe('ACME-102-fee');
  });

  it('says it was created, and where the worktree is, when git creates it', async () => {
    const { git } = recording();
    expect(await startSubtask(git, { target: ACME_102, repo: repo('web-app'), branch: 'ACME-102-show-late-fee' })).toEqual({ kind: 'started', worktree: '/workspace/z-tickets/ACME-100/ACME-102/web-app' });
  });

  describe('when git refuses', () => {
    const start = (output: string) => startSubtask(recording({ kind: 'failed', output }).git, { target: ACME_102, repo: repo('web-app'), branch: 'bad..name' });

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
