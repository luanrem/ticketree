import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, REFERENCE_REPOS, type Sandbox } from '../../scripts/sandbox.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { checkedReferenceRepos, firstRunStarts, firstRunSummary, newReferenceList, runFirstRun, suggestReferenceRepos, type FirstRunAsker, type FirstRunSummary, type ReferencePicker } from './first-run.ts';
import type { ClaudeCliPort, DiskPort, GitPort } from './ports.ts';
import type { Warning } from './warning.ts';

describe('the summary of the First run', () => {
  it.each([
    { stories: 3, repos: 6, cli: true, text: 'Ticketree is ready: 3 Stories, 6 Reference repos.' },
    { stories: 1, repos: 1, cli: true, text: 'Ticketree is ready: 1 Story, 1 Reference repo.' },
    { stories: 0, repos: 0, cli: true, text: 'Ticketree is ready: 0 Stories, 0 Reference repos.' },
    { stories: 2, repos: 1, cli: true, text: 'Ticketree is ready: 2 Stories, 1 Reference repo.' },
    { stories: 3, repos: 5, cli: false, text: 'Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.' },
    { stories: 1, repos: 1, cli: false, text: 'Ticketree is ready: 1 Story, 1 Reference repo. Claude CLI not found: sessions need it.' },
    { stories: 0, repos: 0, cli: false, text: 'Ticketree is ready: 0 Stories, 0 Reference repos. Claude CLI not found: sessions need it.' },
  ])('says $stories Stories and $repos Reference repos, in the singular for one and the plural for zero, with the Claude CLI found $cli', ({ stories, repos, cli, text }) => {
    expect(firstRunSummary({ stories, referenceRepos: repos, claudeCliFound: cli })).toEqual({ text, button: 'Open settings' });
  });
});

const ROOT = '/workspace';

interface Script {
  storyCount?: number;
  /** What the picker of Reference repos is answered: the names confirmed, or undefined for Esc. */
  pick?: string[] | undefined;
  /** When set, saving the Reference list fails with this error. */
  saveError?: Error;
}

/** An asker that answers as scripted and keeps what the flow showed and saved. */
function scriptedAsker(script: Script = {}): FirstRunAsker & { shown: FirstRunSummary[]; pickers: ReferencePicker[]; saved: string[][]; errors: Warning[]; lines: string[] } {
  const shown: FirstRunSummary[] = [];
  const pickers: ReferencePicker[] = [];
  const saved: string[][] = [];
  const errors: Warning[] = [];
  const lines: string[] = [];
  return {
    shown,
    pickers,
    saved,
    errors,
    lines,
    storyCount: () => Promise.resolve(script.storyCount ?? 3),
    showSummary: (summary) => {
      shown.push(summary);
      return Promise.resolve();
    },
    pickReferenceRepos: (picker) => {
      pickers.push(picker);
      return Promise.resolve(script.pick);
    },
    saveReferenceRepos: (names) => {
      if (script.saveError) return Promise.reject(script.saveError);
      saved.push([...names]);
      return Promise.resolve();
    },
    showError: (warning) => errors.push(warning),
    writeOutput: (line) => lines.push(line),
  };
}

const cli = (found: boolean): ClaudeCliPort => ({ isFound: () => Promise.resolve(found) });

const SIX = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];
const FIVE = SIX.filter((name) => name !== 'legacy-reports');

/** A git with no repo anywhere. */
const NO_GIT = createMemoryGit({});

/** The workspace root of the sandbox: the Stories folder and the six clones. */
const SANDBOX_FILES = { [`${ROOT}/z-tickets/`]: '', ...Object.fromEntries(SIX.map((name) => [`${ROOT}/${name}/README.md`, ''])) };
const SANDBOX_GIT = createMemoryGit(Object.fromEntries(SIX.map((name) => [`${ROOT}/${name}`, { kind: 'branch', name: 'main' } as const])));

describe('the First run', () => {
  it('asks nothing in a workspace that has its Stories folder and its Reference list, and ends with the summary', async () => {
    const asker = scriptedAsker();
    const end = await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: SIX, disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(true), git: NO_GIT, asker });
    expect(end).toBe('summary');
    expect(asker.shown).toEqual([{ text: 'Ticketree is ready: 3 Stories, 6 Reference repos.', button: 'Open settings' }]);
  });

  it('adds the sentence of the Claude CLI to the summary when it was not found', async () => {
    const asker = scriptedAsker();
    await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: SIX.slice(0, 5), disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(false), git: NO_GIT, asker });
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.']);
  });

  it('counts a repo of the Reference list that is not on the disk', async () => {
    const asker = scriptedAsker({ storyCount: 1 });
    await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: ['payments-api'], disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(true), git: NO_GIT, asker });
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 1 Story, 1 Reference repo.']);
  });

  it.each<{ case: string; files: Record<string, string>; repos: string[] }>([
    { case: 'the Stories folder is missing', files: { [`${ROOT}/billing-api/README.md`]: '' }, repos: SIX },
    { case: 'a file has the name of the Stories folder', files: { [`${ROOT}/z-tickets`]: 'not a folder' }, repos: SIX },
  ])('stops with no summary when $case', async ({ files, repos }) => {
    const asker = scriptedAsker();
    const end = await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: repos, disk: createMemoryDisk(files), claudeCli: cli(true), git: NO_GIT, asker });
    expect(end).toBe('stopped');
    expect(asker.shown).toEqual([]);
  });

  it('looks for the Stories folder below the workspace root, with the folders of a deeper value', async () => {
    const asker = scriptedAsker({ storyCount: 0 });
    const end = await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'work/items', referenceRepos: SIX, disk: createMemoryDisk({ [`${ROOT}/work/items/`]: '' }), claudeCli: cli(true), git: NO_GIT, asker });
    expect(end).toBe('summary');
  });
});

describe('the First run with the Reference list empty', () => {
  const run = (asker: FirstRunAsker, files: Record<string, string> = SANDBOX_FILES, git: GitPort = SANDBOX_GIT) =>
    runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: [], disk: createMemoryDisk(files), claudeCli: cli(true), git, asker });

  it('opens the picker with the clones of the workspace root, all checked', async () => {
    const asker = scriptedAsker({ pick: undefined });
    await run(asker);
    expect(asker.pickers).toEqual([{ title: 'Choose Reference repos', help: 'Checked repos get a lock and follow their default branch', repos: SIX, checked: SIX }]);
  });

  it('saves the confirmed repos and ends with the summary', async () => {
    const asker = scriptedAsker({ pick: FIVE });
    expect(await run(asker)).toBe('summary');
    expect(asker.saved).toEqual([FIVE]);
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos.']);
  });

  it('counts the picker confirmed with nothing checked as an answer: it saves the empty list and ends with the summary', async () => {
    const asker = scriptedAsker({ pick: [] });
    expect(await run(asker)).toBe('summary');
    expect(asker.saved).toEqual([[]]);
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 0 Reference repos.']);
  });

  it('stops with nothing saved and no summary when the picker is closed with Esc', async () => {
    const asker = scriptedAsker({ pick: undefined });
    expect(await run(asker)).toBe('stopped');
    expect(asker.saved).toEqual([]);
    expect(asker.shown).toEqual([]);
  });

  it('opens no picker with no clone in the workspace root, saves nothing, and ends with the summary', async () => {
    const asker = scriptedAsker();
    expect(await run(asker, { [`${ROOT}/z-tickets/`]: '' }, NO_GIT)).toBe('summary');
    expect(asker.pickers).toEqual([]);
    expect(asker.saved).toEqual([]);
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 0 Reference repos.']);
  });

  it('shows the error of the settings and stops with no summary when the list cannot be saved', async () => {
    const asker = scriptedAsker({ pick: FIVE, saveError: new Error('EACCES: permission denied\nmore') });
    expect(await run(asker)).toBe('stopped');
    expect(asker.errors).toEqual([{ text: 'Could not save the workspace settings.', button: 'Show output', outputLine: 'Could not update the settings of the workspace: EACCES: permission denied' }]);
    expect(asker.shown).toEqual([]);
  });

  it('writes the line of each folder git could not be asked about and goes on with the other clones', async () => {
    const noGitFor = ['billing-api', 'web-app'].map((name) => `${ROOT}/${name}`);
    const failingGit: GitPort = { ...SANDBOX_GIT, isWorktreeRoot: (path) => (noGitFor.includes(path) ? Promise.resolve({ root: false, problem: 'spawn git ENOENT' }) : SANDBOX_GIT.isWorktreeRoot(path)) };
    const asker = scriptedAsker({ pick: ['docs-site'] });
    expect(await run(asker, SANDBOX_FILES, failingGit)).toBe('summary');
    expect(asker.lines).toEqual(['/workspace/billing-api: spawn git ENOENT', '/workspace/web-app: spawn git ENOENT']);
    expect(asker.pickers.map((picker) => picker.repos)).toEqual([['admin-tools', 'docs-site', 'legacy-reports', 'shared-types']]);
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 1 Reference repo.']);
  });

  it('goes on to the summary with 0 Reference repos when git could not be asked about any folder, after a line for each', async () => {
    const noGit: GitPort = { ...SANDBOX_GIT, isWorktreeRoot: () => Promise.resolve({ root: false, problem: 'spawn git ENOENT' }) };
    const asker = scriptedAsker();
    expect(await run(asker, SANDBOX_FILES, noGit)).toBe('summary');
    expect(asker.lines).toEqual(SIX.map((name) => `/workspace/${name}: spawn git ENOENT`));
    expect(asker.pickers).toEqual([]);
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 0 Reference repos.']);
  });

  it('writes the line of the workspace root and stops with no picker and no summary when the workspace root cannot be listed', async () => {
    const disk = createMemoryDisk(SANDBOX_FILES);
    const failingDisk: DiskPort = { ...disk, list: (path) => (path === ROOT ? Promise.reject(new Error('EACCES: permission denied\nmore')) : disk.list(path)) };
    const asker = scriptedAsker();
    expect(await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: [], disk: failingDisk, claudeCli: cli(true), git: SANDBOX_GIT, asker })).toBe('stopped');
    expect(asker.lines).toEqual(['Could not read /workspace: EACCES: permission denied']);
    expect(asker.pickers).toEqual([]);
    expect(asker.shown).toEqual([]);
  });

  it('opens no picker when the list has a repo', async () => {
    const asker = scriptedAsker();
    await runFirstRun({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: ['web-app'], disk: createMemoryDisk(SANDBOX_FILES), claudeCli: cli(true), git: SANDBOX_GIT, asker });
    expect(asker.pickers).toEqual([]);
    expect(asker.saved).toEqual([]);
  });
});

describe('when the First run starts', () => {
  const ready = { workspaceOpen: true, done: false, triedInThisWindow: false, viewVisible: true };

  it.each([
    { case: 'a view of Ticketree is visible in an open workspace where it never ran', given: ready, starts: true },
    { case: 'no view of Ticketree is visible', given: { ...ready, viewVisible: false }, starts: false },
    { case: 'no folder is open', given: { ...ready, workspaceOpen: false }, starts: false },
    { case: 'it is done in the workspace', given: { ...ready, done: true }, starts: false },
    { case: 'it was tried in this window already', given: { ...ready, triedInThisWindow: true }, starts: false },
  ])('starts $starts when $case', ({ given, starts }) => {
    expect(firstRunStarts(given)).toBe(starts);
  });
});

describe('the suggestion of Reference repos', () => {
  const repo = { kind: 'branch', name: 'main' } as const;
  /** The workspace root with the clones and the loose worktree as git roots, and whatever else the test puts there. */
  const workspace = (files: Record<string, string>, roots: string[]): { disk: DiskPort; git: GitPort } => ({
    disk: createMemoryDisk(files),
    git: createMemoryGit(Object.fromEntries(roots.map((name) => [`${ROOT}/${name}`, repo]))),
  });

  it('gives the folders of the first level that git says are the root of a repo, in alphabetical order, a loose worktree too', async () => {
    const { disk, git } = workspace(
      {
        ...Object.fromEntries(SIX.map((name) => [`${ROOT}/${name}/README.md`, ''])),
        [`${ROOT}/web-app-hotfix/README.md`]: '',
        [`${ROOT}/notes/todo.md`]: '',
        [`${ROOT}/todo.txt`]: '',
        [`${ROOT}/z-tickets/ACME-100/ACME-101/billing-api/README.md`]: '',
      },
      [...SIX.slice().reverse(), 'web-app-hotfix', 'z-tickets/ACME-100/ACME-101/billing-api'],
    );
    expect(await suggestReferenceRepos({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', disk, git })).toEqual({ repos: [...SIX, 'web-app-hotfix'], diagnostics: [] });
  });

  it('orders the names as the Explorer does, with no regard to capitals', async () => {
    const names = ['web-app', 'Billing-api', 'admin-tools'];
    const { disk, git } = workspace(Object.fromEntries(names.map((name) => [`${ROOT}/${name}/README.md`, ''])), names);
    expect(await suggestReferenceRepos({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', disk, git })).toEqual({ repos: ['admin-tools', 'Billing-api', 'web-app'], diagnostics: [] });
  });

  it.each([
    { case: 'the Stories folder is a repo', storiesFolder: 'z-tickets', roots: ['billing-api', 'z-tickets'] },
    { case: 'the folder of the first level contains the deeper Stories folder', storiesFolder: 'work/items', roots: ['billing-api', 'work'] },
  ])('leaves out the folder that is or contains the Stories folder when $case', async ({ storiesFolder, roots }) => {
    const { disk, git } = workspace({ [`${ROOT}/billing-api/README.md`]: '', [`${ROOT}/z-tickets/`]: '', [`${ROOT}/work/items/`]: '' }, roots);
    expect(await suggestReferenceRepos({ workspaceRoot: ROOT, storiesFolder, disk, git })).toEqual({ repos: ['billing-api'], diagnostics: [] });
  });

  it('gives nothing when the workspace root has no clone', async () => {
    const { disk, git } = workspace({ [`${ROOT}/z-tickets/`]: '', [`${ROOT}/notes/todo.md`]: '' }, []);
    expect(await suggestReferenceRepos({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', disk, git })).toEqual({ repos: [], diagnostics: [] });
  });

  it('writes a line for each folder git could not be asked about, the path and the problem, and counts the folder as no clone', async () => {
    const { disk, git } = workspace(Object.fromEntries(SIX.map((name) => [`${ROOT}/${name}/README.md`, ''])), SIX);
    const noGitFor = ['billing-api', 'web-app'].map((name) => `${ROOT}/${name}`);
    const failingGit: GitPort = { ...git, isWorktreeRoot: (path) => (noGitFor.includes(path) ? Promise.resolve({ root: false, problem: 'spawn git ENOENT' }) : git.isWorktreeRoot(path)) };
    expect(await suggestReferenceRepos({ workspaceRoot: ROOT, storiesFolder: 'z-tickets', disk, git: failingGit })).toEqual({
      repos: ['admin-tools', 'docs-site', 'legacy-reports', 'shared-types'],
      diagnostics: ['/workspace/billing-api: spawn git ENOENT', '/workspace/web-app: spawn git ENOENT'],
    });
  });
});

describe('the checked repos of the picker', () => {
  it.each([
    { case: 'an empty list checks every suggested repo', list: [], checked: SIX },
    { case: 'a list checks the suggested repos it has', list: ['admin-tools', 'billing-api', 'docs-site', 'shared-types', 'web-app'], checked: ['admin-tools', 'billing-api', 'docs-site', 'shared-types', 'web-app'] },
    { case: 'a name of the list that is not suggested checks nothing', list: ['payments-api', 'web-app'], checked: ['web-app'] },
  ])('$case', ({ list, checked }) => {
    expect(checkedReferenceRepos(list, SIX)).toEqual(checked);
  });
});

describe('the Reference list after the picker', () => {
  it.each([
    { case: 'is the confirmed repos, with legacy-reports unchecked', list: [], confirmed: ['admin-tools', 'billing-api', 'docs-site', 'shared-types', 'web-app'], result: ['admin-tools', 'billing-api', 'docs-site', 'shared-types', 'web-app'] },
    { case: 'is empty when none is confirmed', list: [], confirmed: [], result: [] },
    { case: 'keeps a name that is not a clone of the first level', list: ['payments-api', 'web-app'], confirmed: ['web-app'], result: ['payments-api', 'web-app'] },
    { case: 'drops a suggested repo that was unchecked', list: ['legacy-reports', 'web-app'], confirmed: ['web-app'], result: ['web-app'] },
    { case: 'is in alphabetical order, with no name twice', list: ['web-app', 'payments-api'], confirmed: ['web-app', 'admin-tools', 'admin-tools'], result: ['admin-tools', 'payments-api', 'web-app'] },
  ])('$case', ({ list, confirmed, result }) => {
    expect(newReferenceList(list, SIX, confirmed)).toEqual(result);
  });
});

describe('the suggestion of Reference repos in the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
  const suggest = async (storiesFolder: string): Promise<string[]> => {
    const { repos, diagnostics } = await suggestReferenceRepos({ workspaceRoot: sandbox.workspace, storiesFolder, disk: createNodeDisk(), git });
    expect(diagnostics).toEqual([]);
    return repos;
  };

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-first-run-'));
    sandbox = await buildSandbox(folder);
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it('gives the six clones, without z-tickets and the worktrees inside it', async () => {
    expect(await suggest('z-tickets')).toEqual(REFERENCE_REPOS);
  });

  it('leaves out a plain folder and a file of the workspace root, takes a loose worktree in, and leaves it out when it contains the Stories folder', async () => {
    await mkdir(join(sandbox.workspace, 'notes'));
    await writeFile(join(sandbox.workspace, 'todo.txt'), '');
    await sandbox.git(sandbox.reference('billing-api'), 'worktree', 'add', '--quiet', '-b', 'hotfix', join(sandbox.workspace, 'work'));
    await mkdir(join(sandbox.workspace, 'work', 'items'));
    try {
      expect(await suggest('z-tickets')).toEqual([...REFERENCE_REPOS, 'work']);
      expect(await suggest('work/items')).toEqual(REFERENCE_REPOS);
    } finally {
      await sandbox.git(sandbox.reference('billing-api'), 'worktree', 'remove', '--force', join(sandbox.workspace, 'work'));
      await rm(join(sandbox.workspace, 'notes'), { recursive: true });
      await rm(join(sandbox.workspace, 'todo.txt'));
    }
  });
});
