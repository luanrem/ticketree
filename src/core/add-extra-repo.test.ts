import { describe, expect, it } from 'vitest';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { addExtraRepo, addExtraRepoStep, addExtraRepoTitle, extraRepos, proposedExtraRepo, type AddExtraRepoTarget } from './add-extra-repo.ts';
import type { AddWorktreeResult, DiskPort, GitPort } from './ports.ts';
import { readPrimaryRepos } from './primary-repos.ts';
import type { StartRepo, StartRepos } from './start-subtask.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const FILE = `${STORIES}/.ticketree/primary-repos.json`;
const ACME_101_FOLDER = `${STORIES}/ACME-100/ACME-101`;

const repo = (name: string, more: Partial<StartRepo> = {}): StartRepo => ({ name, clone: `${ROOT}/${name}`, defaultBranch: 'main', shallow: false, noAccess: false, referenceBranch: undefined, ...more });

/** The repos of the sandbox, as the Start lists them. */
const SANDBOX: StartRepos = { repos: ['web-app', 'admin-tools', 'shared-types', 'billing-api', 'legacy-reports', 'docs-site'].map((name) => repo(name)), unavailable: [] };

/** The row `101 billing-api` of the example data: ACME-101 with its worktree of billing-api, whose plan names billing-api only. */
const ACME_101: AddExtraRepoTarget = {
  key: 'ACME-101',
  shortKey: '101',
  folder: ACME_101_FOLDER,
  repo: 'billing-api',
  title: '[billing-api] Calculate late fees',
  prBranch: undefined,
  worktree: `${ACME_101_FOLDER}/billing-api`,
  used: ['billing-api'],
  planRepos: ['billing-api', 'billing-api', 'billing-api', 'billing-api'],
};

describe('the title of the steps of the Add extra repo', () => {
  it('is Add extra repo to and the short key of the Sub-task: Add extra repo to 101', () => {
    expect(addExtraRepoTitle(ACME_101)).toBe('Add extra repo to 101');
  });
});

describe('extraRepos, the repos the Add can pick', () => {
  const names = (repos: StartRepos): string[] => repos.repos.map(({ name }) => name);

  it.each([
    ['every repo of the list but billing-api, for a Sub-task of billing-api', ['billing-api'], ['web-app', 'admin-tools', 'shared-types', 'legacy-reports', 'docs-site']],
    ['neither billing-api nor web-app, for a Sub-task that uses both', ['billing-api', 'web-app'], ['admin-tools', 'shared-types', 'legacy-reports', 'docs-site']],
    ['none, for a Sub-task that uses every repo of the list', ['web-app', 'admin-tools', 'shared-types', 'billing-api', 'legacy-reports', 'docs-site'], []],
    ['every repo of the list, for a Sub-task whose repo is not in it', ['old-tool'], ['web-app', 'admin-tools', 'shared-types', 'billing-api', 'legacy-reports', 'docs-site']],
  ])('gives %s', (_what, used, expected) => {
    expect(names(extraRepos(SANDBOX, used))).toEqual(expected);
  });

  it('leaves out of the repos left out the one the Sub-task uses too, so that the help text does not count it', () => {
    const repos: StartRepos = { repos: [repo('web-app')], unavailable: [{ name: 'billing-api', reason: 'not a git repo' }, { name: 'old-tool', reason: 'not a git repo' }] };
    expect(extraRepos(repos, ['billing-api']).unavailable).toEqual([{ name: 'old-tool', reason: 'not a git repo' }]);
  });
});

describe('proposedExtraRepo, the repo that comes marked', () => {
  const list = extraRepos(SANDBOX, ['billing-api']);

  it.each([
    ['nothing, for the plan of ACME-101 in the sandbox, which names billing-api only', ['billing-api', 'billing-api'], ''],
    ['web-app, for a plan ticket that names web-app', ['billing-api', 'web-app'], 'web-app'],
    ['the first repo of the plan that is in the list, in the order of the plan', ['billing-api', 'shared-types', 'web-app'], 'shared-types'],
    ['nothing, for a plan that names a repo out of the list only', ['old-tool'], ''],
    ['nothing, with no plan', [], ''],
  ])('gives %s', (_what, planRepos, expected) => {
    expect(proposedExtraRepo(planRepos, list)).toBe(expected);
  });
});

describe('addExtraRepoStep, the step of the repo of the Add extra repo', () => {
  it('has the title Add extra repo to 101, the help text Pick the repo, and the five repos of the sandbox but billing-api in alphabetical order, none marked', () => {
    const step = addExtraRepoStep(ACME_101, SANDBOX);
    expect({ title: step.title, help: step.help, labels: step.options.map(({ label }) => label), picked: step.picked }).toEqual({
      title: 'Add extra repo to 101',
      help: 'Pick the repo',
      labels: ['admin-tools', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'],
      picked: undefined,
    });
  });

  it('marks web-app when a plan ticket names it', () => {
    expect(addExtraRepoStep({ ...ACME_101, planRepos: ['billing-api', 'web-app'] }, SANDBOX).picked).toBe('web-app');
  });

  it('has no option and the help text No other repo to add when the Sub-task uses every repo of the list', () => {
    const step = addExtraRepoStep({ ...ACME_101, used: ['billing-api', 'web-app'] }, { repos: [repo('billing-api'), repo('web-app')], unavailable: [] });
    expect(step).toEqual({ title: 'Add extra repo to 101', help: 'No other repo to add', options: [], picked: undefined });
  });
});

describe('addExtraRepo, the work of the Add', () => {
  /**
   * The example data on a disk in memory with `files` added, and the example git, which records what it is asked to create and creates with `added`: by default the example git,
   * which creates the worktree.
   */
  function ports(files: Record<string, string> = {}, added?: AddWorktreeResult): { git: GitPort; disk: DiskPort; clock: ReturnType<typeof createManualClock>; created: string[] } {
    const inner = createExampleGit(ROOT);
    const created: string[] = [];
    const git: GitPort = {
      ...inner,
      addWorktreeOnNewBranch(clone, folder, branch, defaultBranch) {
        created.push(folder);
        return added === undefined ? inner.addWorktreeOnNewBranch(clone, folder, branch, defaultBranch) : Promise.resolve(added);
      },
    };
    return { git, disk: createMemoryDisk({ [`${ACME_101_FOLDER}/billing-api/package.json`]: '{}', ...files }), clock: createManualClock(), created };
  }

  const choice = (target: AddExtraRepoTarget = ACME_101) => ({ target, repo: repo('web-app'), branch: 'ACME-101-invoice-late-fee' });

  it('creates the worktree of web-app in the folder of ACME-101, next to billing-api, and saves billing-api as its primary repo: criterion 31', async () => {
    const used = ports();
    expect(await addExtraRepo(used, STORIES, choice())).toEqual({ kind: 'added', worktree: `${ACME_101_FOLDER}/web-app` });
    expect(used.created).toEqual([`${ACME_101_FOLDER}/web-app`]);
    expect(JSON.parse((await used.disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-101': 'billing-api' } });
  });

  it('keeps the primary repo saved after the file is read again from scratch', async () => {
    const used = ports();
    await addExtraRepo(used, STORIES, choice());
    const again = createMemoryDisk({ [FILE]: (await used.disk.readText(FILE)) ?? '' });
    expect(await readPrimaryRepos(again, STORIES)).toEqual({ kind: 'readable', repos: new Map([['ACME-101', 'billing-api']]) });
  });

  it('leaves an entry the Sub-task already has as it is', async () => {
    const text = '{"version": 1, "subtasks": {"ACME-101": "web-app"}}';
    const used = ports({ [FILE]: text });
    await addExtraRepo(used, STORIES, { ...choice({ ...ACME_101, used: ['web-app', 'billing-api'] }), repo: repo('admin-tools') });
    expect(await used.disk.readText(FILE)).toBe(text);
  });

  it('saves the first in alphabetical order for a Sub-task that already had two worktrees with no entry, when a third is added', async () => {
    const used = ports();
    await addExtraRepo(used, STORIES, { ...choice({ ...ACME_101, used: ['web-app', 'billing-api'] }), repo: repo('admin-tools') });
    expect(await readPrimaryRepos(used.disk, STORIES)).toEqual({ kind: 'readable', repos: new Map([['ACME-101', 'billing-api']]) });
  });

  it('gives the notice of the Start when the creation fails, and takes out the entry it saved, the file left with the entries it had: criterion 33', async () => {
    const used = ports({ [FILE]: '{"version": 1, "subtasks": {"ACME-901": "web-app"}}' }, { kind: 'failed', output: "fatal: a branch named 'ACME-101-invoice-late-fee' already exists" });
    expect(await addExtraRepo(used, STORIES, choice())).toMatchObject({
      kind: 'failed',
      warning: { text: "Start failed in web-app (101). fatal: a branch named 'ACME-101-invoice-late-fee' already exists", button: 'Show output' },
    });
    expect(await readPrimaryRepos(used.disk, STORIES)).toEqual({ kind: 'readable', repos: new Map([['ACME-901', 'web-app']]) });
  });

  it('leaves an entry that was there before when the creation fails', async () => {
    const text = '{"version": 1, "subtasks": {"ACME-101": "billing-api"}}';
    const used = ports({ [FILE]: text }, { kind: 'failed', output: 'fatal: nope' });
    await addExtraRepo(used, STORIES, choice());
    expect(await used.disk.readText(FILE)).toBe(text);
  });

  it('puts the line of the taking out that fails in the output channel, under the error of the Start', async () => {
    const used = ports({}, { kind: 'failed', output: 'fatal: nope' });
    let writes = 0;
    const disk: DiskPort = {
      ...used.disk,
      // The first write saves the entry; the second, which takes it out, fails.
      writeText: (path, text) => (++writes === 1 ? used.disk.writeText(path, text) : Promise.reject(new Error('EACCES: permission denied, open\nmore'))),
    };
    const outcome = await addExtraRepo({ ...used, disk }, STORIES, choice());
    expect(outcome.kind === 'failed' && outcome.warning.moreOutputLines?.at(-1)).toBe(`${FILE}: EACCES: permission denied, open`);
  });

  it('gives the save notice and creates no worktree when the entry cannot be saved: criterion 34', async () => {
    const used = ports();
    const disk: DiskPort = { ...used.disk, writeText: () => Promise.reject(new Error('EACCES: permission denied, open\nmore')) };
    expect(await addExtraRepo({ ...used, disk }, STORIES, choice())).toEqual({
      kind: 'failed',
      warning: { text: 'Could not save the primary repo of ACME-101.', button: 'Show output', outputLine: `${FILE}: EACCES: permission denied, open` },
    });
    expect(used.created).toEqual([]);
  });

  it('gives the read notice, creates nothing and never writes the file when it cannot be read: criterion 35', async () => {
    const used = ports({ [FILE]: '{ nope' });
    const writes: string[] = [];
    const disk: DiskPort = { ...used.disk, writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await addExtraRepo({ ...used, disk }, STORIES, choice())).toMatchObject({ kind: 'failed', warning: { text: 'Could not read the primary repos.', button: 'Show output' } });
    expect(used.created).toEqual([]);
    expect(writes).toEqual([]);
  });
});
