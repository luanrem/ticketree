import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, REFERENCE_REPOS, type Sandbox } from '../../scripts/sandbox.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { checkedReferenceRepos, chosenStoriesFolder, firstRunStarts, firstRunSummary, newReferenceList, runFirstRun, setupCommandRuns, suggestReferenceRepos, type FirstRunAsker, type FirstRunMode, type FirstRunSummary, type FolderDialog, type ReferencePicker, type StoriesFolderNotice } from './first-run.ts';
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
  /** The button the notice of the missing Stories folder is answered with, or undefined to close it. */
  folderButton?: string | undefined;
  /** What the next folder dialogs are answered, in order: the path chosen, or undefined to cancel. */
  dialogs?: (string | undefined)[];
  /** When set, saving the Stories folder fails with this error. */
  saveFolderError?: Error;
}

/** An asker that answers as scripted and keeps what the flow showed and saved. */
function scriptedAsker(script: Script = {}): FirstRunAsker & {
  shown: FirstRunSummary[];
  pickers: ReferencePicker[];
  saved: string[][];
  errors: Warning[];
  lines: string[];
  folderNotices: StoriesFolderNotice[];
  folderDialogs: FolderDialog[];
  notices: string[];
  savedFolders: string[];
} {
  const shown: FirstRunSummary[] = [];
  const pickers: ReferencePicker[] = [];
  const saved: string[][] = [];
  const errors: Warning[] = [];
  const lines: string[] = [];
  const folderNotices: StoriesFolderNotice[] = [];
  const folderDialogs: FolderDialog[] = [];
  const notices: string[] = [];
  const savedFolders: string[] = [];
  const dialogs = [...(script.dialogs ?? [])];
  return {
    shown,
    pickers,
    saved,
    errors,
    lines,
    folderNotices,
    folderDialogs,
    notices,
    savedFolders,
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
    askStoriesFolder: (notice) => {
      folderNotices.push(notice);
      return Promise.resolve(script.folderButton);
    },
    chooseFolder: (dialog) => {
      folderDialogs.push(dialog);
      return Promise.resolve(dialogs.shift());
    },
    showNotice: (text) => notices.push(text),
    saveStoriesFolder: (value) => {
      if (script.saveFolderError) return Promise.reject(script.saveFolderError);
      savedFolders.push(value);
      return Promise.resolve();
    },
    readStoriesAgain: () => Promise.resolve(),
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
    const end = await runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: SIX, disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(true), git: NO_GIT, asker });
    expect(end).toBe('summary');
    expect(asker.shown).toEqual([{ text: 'Ticketree is ready: 3 Stories, 6 Reference repos.', button: 'Open settings' }]);
  });

  it('adds the sentence of the Claude CLI to the summary when it was not found', async () => {
    const asker = scriptedAsker();
    await runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: SIX.slice(0, 5), disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(false), git: NO_GIT, asker });
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos. Claude CLI not found: sessions need it.']);
  });

  it('counts a repo of the Reference list that is not on the disk', async () => {
    const asker = scriptedAsker({ storyCount: 1 });
    await runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: ['payments-api'], disk: createMemoryDisk({ [`${ROOT}/z-tickets/`]: '' }), claudeCli: cli(true), git: NO_GIT, asker });
    expect(asker.shown.map((summary) => summary.text)).toEqual(['Ticketree is ready: 1 Story, 1 Reference repo.']);
  });

  it.each<{ case: string; files: Record<string, string> }>([
    { case: 'the Stories folder is missing', files: { [`${ROOT}/billing-api/README.md`]: '' } },
    { case: 'a file has the name of the Stories folder', files: { [`${ROOT}/z-tickets`]: 'not a folder' } },
  ])('asks for the Stories folder when $case, and stops with nothing else when the notice is closed', async ({ files }) => {
    const asker = scriptedAsker({ folderButton: undefined });
    const disk = createMemoryDisk(files);
    const end = await runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: [], disk, claudeCli: cli(true), git: SANDBOX_GIT, asker });
    expect(end).toBe('stopped');
    expect(asker.folderNotices).toEqual([{ text: 'No Stories folder found in this workspace.', create: 'Create z-tickets', choose: 'Choose folder…' }]);
    expect(asker.folderDialogs).toEqual([]);
    expect(asker.pickers).toEqual([]);
    expect(asker.shown).toEqual([]);
    expect(asker.savedFolders).toEqual([]);
    expect(await disk.isDirectory(`${ROOT}/z-tickets`)).toBe(false);
  });

  it.each<FirstRunMode>(['firstRun', 'runSetupAgain'])('in %s, writes the line of the folder it looked at and stops with nothing else when it cannot see whether the Stories folder is there', async (mode) => {
    const disk = createMemoryDisk(SANDBOX_FILES);
    const failing: DiskPort = { ...disk, isDirectory: () => Promise.reject(new Error('EACCES: permission denied, stat\nmore')) };
    const asker = scriptedAsker({ pick: FIVE });
    expect(await runFirstRun({ mode, workspaceRoot: ROOT, storiesFolder: 'work/items', referenceRepos: [], disk: failing, claudeCli: cli(true), git: SANDBOX_GIT, asker })).toBe('stopped');
    expect(asker.lines).toEqual(['Could not read work/items: EACCES: permission denied, stat']);
    expect(asker.errors).toEqual([]);
    expect(asker.notices).toEqual([]);
    expect(asker.folderNotices).toEqual([]);
    expect(asker.pickers).toEqual([]);
    expect(asker.shown).toEqual([]);
  });

  it('looks for the Stories folder below the workspace root, with the folders of a deeper value', async () => {
    const asker = scriptedAsker({ storyCount: 0 });
    const end = await runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'work/items', referenceRepos: SIX, disk: createMemoryDisk({ [`${ROOT}/work/items/`]: '' }), claudeCli: cli(true), git: NO_GIT, asker });
    expect(end).toBe('summary');
  });
});

describe('the First run with the Reference list empty', () => {
  const run = (asker: FirstRunAsker, files: Record<string, string> = SANDBOX_FILES, git: GitPort = SANDBOX_GIT) =>
    runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: [], disk: createMemoryDisk(files), claudeCli: cli(true), git, asker });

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
    expect(await runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: [], disk: failingDisk, claudeCli: cli(true), git: SANDBOX_GIT, asker })).toBe('stopped');
    expect(asker.lines).toEqual(['Could not read /workspace: EACCES: permission denied']);
    expect(asker.pickers).toEqual([]);
    expect(asker.shown).toEqual([]);
  });

  it('opens no picker when the list has a repo', async () => {
    const asker = scriptedAsker();
    await runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: ['web-app'], disk: createMemoryDisk(SANDBOX_FILES), claudeCli: cli(true), git: SANDBOX_GIT, asker });
    expect(asker.pickers).toEqual([]);
    expect(asker.saved).toEqual([]);
  });
});

describe('the First run without the Stories folder', () => {
  /** The workspace root of the sandbox with no Stories folder: the six clones only. */
  const CLONES = Object.fromEntries(SIX.map((name) => [`${ROOT}/${name}/README.md`, '']));
  const run = (asker: FirstRunAsker, options: { storiesFolder?: string; files?: Record<string, string>; disk?: DiskPort } = {}) =>
    runFirstRun({ mode: 'firstRun', workspaceRoot: ROOT, storiesFolder: options.storiesFolder ?? 'z-tickets', referenceRepos: [], disk: options.disk ?? createMemoryDisk(options.files ?? CLONES), claudeCli: cli(true), git: SANDBOX_GIT, asker });

  it('names the button that creates the folder after the value of the setting', async () => {
    const asker = scriptedAsker();
    await run(asker, { storiesFolder: 'work-items' });
    expect(asker.folderNotices.map(({ create }) => create)).toEqual(['Create work-items']);
  });

  it('creates the empty folder with Create z-tickets, saves no setting, and goes on to the picker and the summary', async () => {
    const disk = createMemoryDisk(CLONES);
    const asker = scriptedAsker({ folderButton: 'Create z-tickets', pick: FIVE, storyCount: 0 });
    expect(await run(asker, { disk })).toBe('summary');
    expect(await disk.list(`${ROOT}/z-tickets`)).toEqual([]);
    expect(await disk.isDirectory(`${ROOT}/z-tickets`)).toBe(true);
    expect(asker.savedFolders).toEqual([]);
    expect(asker.pickers.map(({ repos }) => repos)).toEqual([SIX]);
    expect(asker.shown.map(({ text }) => text)).toEqual(['Ticketree is ready: 0 Stories, 5 Reference repos.']);
  });

  it('creates the folders above the Stories folder that are missing', async () => {
    const disk = createMemoryDisk(CLONES);
    const asker = scriptedAsker({ folderButton: 'Create work/items', pick: [] });
    expect(await run(asker, { storiesFolder: 'work/items', disk })).toBe('summary');
    expect(await disk.isDirectory(`${ROOT}/work/items`)).toBe(true);
  });

  it('shows the error with the path and the first line of the failure, and stops, when the folder cannot be created', async () => {
    const disk = createMemoryDisk(CLONES);
    const failing: DiskPort = { ...disk, createFolder: () => Promise.reject(new Error('EACCES: permission denied, mkdir\nmore')) };
    const asker = scriptedAsker({ folderButton: 'Create z-tickets' });
    expect(await run(asker, { disk: failing })).toBe('stopped');
    expect(asker.errors).toEqual([{ text: 'Could not create z-tickets.', button: 'Show output', outputLine: '/workspace/z-tickets: EACCES: permission denied, mkdir' }]);
    expect(asker.pickers).toEqual([]);
    expect(asker.shown).toEqual([]);
  });

  it('goes on when the folder was made by something else between the notice and the button, as a terminal does', async () => {
    const disk = createMemoryDisk(CLONES);
    let checks = 0;
    // The folder is missing when the First run looks, and something makes it before the button is picked.
    const late: DiskPort = {
      ...disk,
      isDirectory: async (path) => {
        checks += 1;
        if (checks === 1) {
          await disk.createFolder(`${ROOT}/z-tickets`);
          return false;
        }
        return disk.isDirectory(path);
      },
    };
    const asker = scriptedAsker({ folderButton: 'Create z-tickets', pick: FIVE });
    expect(await run(asker, { disk: late })).toBe('summary');
    expect(asker.errors).toEqual([]);
  });

  it('shows the error when a file has the name of the folder to create', async () => {
    const asker = scriptedAsker({ folderButton: 'Create z-tickets' });
    expect(await run(asker, { files: { ...CLONES, [`${ROOT}/z-tickets`]: 'not a folder' } })).toBe('stopped');
    expect(asker.errors.map(({ text, outputLine }) => ({ text, outputLine }))).toEqual([{ text: 'Could not create z-tickets.', outputLine: expect.stringMatching(/^\/workspace\/z-tickets: EEXIST/) as unknown }]);
  });

  it('opens the folder dialog on the workspace root with Choose folder…, saves the folder chosen, and goes on to the picker and the summary', async () => {
    const asker = scriptedAsker({ folderButton: 'Choose folder…', dialogs: [`${ROOT}/work-items`], pick: FIVE, storyCount: 2 });
    expect(await run(asker, { files: { ...CLONES, [`${ROOT}/work-items/`]: '' } })).toBe('summary');
    expect(asker.folderDialogs).toEqual([{ title: 'Choose the Stories folder', button: 'Use as Stories folder', start: ROOT }]);
    expect(asker.savedFolders).toEqual(['work-items']);
    expect(asker.shown.map(({ text }) => text)).toEqual(['Ticketree is ready: 2 Stories, 5 Reference repos.']);
  });

  it('saves a deeper folder with / between the folders, and leaves the folder that contains it out of the picker', async () => {
    const asker = scriptedAsker({ folderButton: 'Choose folder…', dialogs: [`${ROOT}/admin-tools/items`], pick: [] });
    expect(await run(asker, { files: { ...CLONES, [`${ROOT}/admin-tools/items/`]: '' } })).toBe('summary');
    expect(asker.savedFolders).toEqual(['admin-tools/items']);
    expect(asker.pickers.map(({ repos }) => repos)).toEqual([SIX.filter((name) => name !== 'admin-tools')]);
  });

  it('shows the notice of a folder inside the workspace and opens the dialog again for the workspace root or a folder outside it, saving nothing', async () => {
    const asker = scriptedAsker({ folderButton: 'Choose folder…', dialogs: [ROOT, '/elsewhere/z-tickets', undefined] });
    expect(await run(asker)).toBe('stopped');
    expect(asker.notices).toEqual(['Choose a folder inside the workspace.', 'Choose a folder inside the workspace.']);
    expect(asker.folderDialogs).toHaveLength(3);
    expect(asker.savedFolders).toEqual([]);
  });

  it('stops with nothing saved, no picker and no summary when the dialog is cancelled', async () => {
    const asker = scriptedAsker({ folderButton: 'Choose folder…', dialogs: [undefined] });
    expect(await run(asker)).toBe('stopped');
    expect(asker.savedFolders).toEqual([]);
    expect(asker.pickers).toEqual([]);
    expect(asker.shown).toEqual([]);
  });

  it('shows the error of the settings and stops with no picker and no summary when the Stories folder cannot be saved', async () => {
    const asker = scriptedAsker({ folderButton: 'Choose folder…', dialogs: [`${ROOT}/work-items`], saveFolderError: new Error('EACCES: permission denied\nmore') });
    expect(await run(asker, { files: { ...CLONES, [`${ROOT}/work-items/`]: '' } })).toBe('stopped');
    expect(asker.errors).toEqual([{ text: 'Could not save the workspace settings.', button: 'Show output', outputLine: 'Could not update the settings of the workspace: EACCES: permission denied' }]);
    expect(asker.pickers).toEqual([]);
    expect(asker.shown).toEqual([]);
  });
});

describe('Run setup again', () => {
  const run = (asker: FirstRunAsker, options: { referenceRepos?: readonly string[]; files?: Record<string, string>; git?: GitPort } = {}) =>
    runFirstRun({ mode: 'runSetupAgain', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: options.referenceRepos ?? FIVE, disk: createMemoryDisk(options.files ?? SANDBOX_FILES), claudeCli: cli(true), git: options.git ?? SANDBOX_GIT, asker });

  it.each<{ case: string; list: string[]; pick: string[]; checked: string[]; saved: string[]; summary: string }>([
    { case: 'checks the repos of the list and leaves legacy-reports unchecked', list: FIVE, pick: FIVE, checked: FIVE, saved: FIVE, summary: 'Ticketree is ready: 3 Stories, 5 Reference repos.' },
    { case: 'takes in a repo checked that was not in the list', list: FIVE, pick: SIX, checked: FIVE, saved: SIX, summary: 'Ticketree is ready: 3 Stories, 6 Reference repos.' },
    { case: 'keeps payments-api, missing from the disk, out of the picker and in the list', list: ['payments-api', ...FIVE], pick: FIVE, checked: FIVE, saved: ['payments-api', ...FIVE].sort(), summary: 'Ticketree is ready: 3 Stories, 6 Reference repos.' },
    { case: 'checks every clone with the list empty', list: [], pick: FIVE, checked: SIX, saved: FIVE, summary: 'Ticketree is ready: 3 Stories, 5 Reference repos.' },
  ])('opens the picker with the list as it is, even filled, and ends with the summary: $case', async ({ list, pick, checked, saved, summary }) => {
    const asker = scriptedAsker({ pick });
    expect(await run(asker, { referenceRepos: list })).toBe('summary');
    expect(asker.folderNotices).toEqual([]);
    expect(asker.pickers).toEqual([{ title: 'Choose Reference repos', help: 'Checked repos get a lock and follow their default branch', repos: SIX, checked }]);
    expect(asker.saved).toEqual([saved]);
    expect(asker.shown.map(({ text }) => text)).toEqual([summary]);
  });

  it('asks for the Stories folder only when it is missing, then opens the picker', async () => {
    const asker = scriptedAsker({ folderButton: 'Create z-tickets', pick: FIVE, storyCount: 0 });
    const clones = Object.fromEntries(SIX.map((name) => [`${ROOT}/${name}/README.md`, '']));
    expect(await run(asker, { files: clones })).toBe('summary');
    expect(asker.folderNotices.map(({ text }) => text)).toEqual(['No Stories folder found in this workspace.']);
    expect(asker.pickers).toHaveLength(1);
    expect(asker.shown.map(({ text }) => text)).toEqual(['Ticketree is ready: 0 Stories, 5 Reference repos.']);
  });

  it('stops with nothing saved and no summary when the picker is closed with Esc', async () => {
    const asker = scriptedAsker({ pick: undefined });
    expect(await run(asker)).toBe('stopped');
    expect(asker.saved).toEqual([]);
    expect(asker.shown).toEqual([]);
  });

  it('opens no picker with no clone in the workspace root, and ends with the summary of the list as it is', async () => {
    const asker = scriptedAsker();
    expect(await run(asker, { files: { [`${ROOT}/z-tickets/`]: '' }, git: NO_GIT })).toBe('summary');
    expect(asker.pickers).toEqual([]);
    expect(asker.notices).toEqual([]);
    expect(asker.shown.map(({ text }) => text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos.']);
  });
});

describe('Choose repos…', () => {
  const run = (asker: FirstRunAsker, options: { referenceRepos?: readonly string[]; files?: Record<string, string>; git?: GitPort } = {}) =>
    runFirstRun({ mode: 'chooseRepos', workspaceRoot: ROOT, storiesFolder: 'z-tickets', referenceRepos: options.referenceRepos ?? [], disk: createMemoryDisk(options.files ?? SANDBOX_FILES), claudeCli: cli(true), git: options.git ?? SANDBOX_GIT, asker });

  it.each<{ case: string; list: string[]; checked: string[]; saved: string[] }>([
    { case: 'with the list empty, every clone checked', list: [], checked: SIX, saved: FIVE },
    { case: 'with the list filled, the repos of the list checked, and payments-api, missing from the disk, kept', list: ['payments-api', 'web-app'], checked: ['web-app'], saved: ['admin-tools', 'billing-api', 'docs-site', 'payments-api', 'shared-types', 'web-app'] },
  ])('opens only the picker, $case, and saves the list with no summary', async ({ list, checked, saved }) => {
    const asker = scriptedAsker({ pick: FIVE });
    expect(await run(asker, { referenceRepos: list })).toBe('saved');
    expect(asker.pickers.map((picker) => ({ repos: picker.repos, checked: picker.checked }))).toEqual([{ repos: SIX, checked }]);
    expect(asker.saved).toEqual([saved]);
    expect(asker.shown).toEqual([]);
  });

  it('asks nothing about the Stories folder, even when it is missing', async () => {
    const asker = scriptedAsker({ pick: FIVE });
    const clones = Object.fromEntries(SIX.map((name) => [`${ROOT}/${name}/README.md`, '']));
    expect(await run(asker, { files: clones })).toBe('saved');
    expect(asker.folderNotices).toEqual([]);
    expect(asker.folderDialogs).toEqual([]);
  });

  it('changes nothing when the picker is closed with Esc', async () => {
    const asker = scriptedAsker({ pick: undefined });
    expect(await run(asker, { referenceRepos: FIVE })).toBe('stopped');
    expect(asker.saved).toEqual([]);
    expect(asker.shown).toEqual([]);
    expect(asker.notices).toEqual([]);
  });

  it('shows the notice No git repos in this workspace. and opens no picker with no clone in the workspace root', async () => {
    const asker = scriptedAsker();
    expect(await run(asker, { files: { [`${ROOT}/z-tickets/`]: '' }, git: NO_GIT })).toBe('stopped');
    expect(asker.notices).toEqual(['No git repos in this workspace.']);
    expect(asker.pickers).toEqual([]);
    expect(asker.saved).toEqual([]);
  });

  it('shows the error of the settings when the list cannot be saved', async () => {
    const asker = scriptedAsker({ pick: FIVE, saveError: new Error('EACCES: permission denied\nmore') });
    expect(await run(asker)).toBe('stopped');
    expect(asker.errors.map(({ text }) => text)).toEqual(['Could not save the workspace settings.']);
  });
});

describe('when Run setup again or Choose repos… runs', () => {
  it.each([
    { case: 'a folder is open and no flow has a question open', given: { workspaceOpen: true, flowOpen: false }, runs: true },
    { case: 'no folder is open', given: { workspaceOpen: false, flowOpen: false }, runs: false },
    { case: 'the First run, Run setup again or Choose repos… has a question open', given: { workspaceOpen: true, flowOpen: true }, runs: false },
  ])('runs $runs when $case', ({ given, runs }) => {
    expect(setupCommandRuns(given)).toBe(runs);
  });
});

describe('when the First run starts', () => {
  const ready = { workspaceOpen: true, done: false, triedInThisWindow: false, viewVisible: true, flowOpen: false };

  it.each([
    { case: 'a view of Ticketree is visible in an open workspace where it never ran', given: ready, starts: true },
    { case: 'no view of Ticketree is visible', given: { ...ready, viewVisible: false }, starts: false },
    { case: 'no folder is open', given: { ...ready, workspaceOpen: false }, starts: false },
    { case: 'it is done in the workspace', given: { ...ready, done: true }, starts: false },
    { case: 'it was tried in this window already', given: { ...ready, triedInThisWindow: true }, starts: false },
    { case: 'Run setup again or Choose repos… has a question open', given: { ...ready, flowOpen: true }, starts: false },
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

describe('the Stories folder chosen in the folder dialog', () => {
  it.each([
    { case: 'a folder of the workspace root is its name', root: '/workspace', chosen: '/workspace/work-items', value: 'work-items' },
    { case: 'a deeper folder has / between the folders', root: '/workspace', chosen: '/workspace/work/items', value: 'work/items' },
    { case: 'a folder of a Windows workspace root has / between the folders', root: 'c:\\work', chosen: 'c:\\work\\work\\items', value: 'work/items' },
    { case: 'a workspace root that ends in a separator takes the folder below it', root: '/workspace/', chosen: '/workspace/work-items', value: 'work-items' },
    { case: 'the workspace root itself is refused', root: '/workspace', chosen: '/workspace', value: undefined },
    { case: 'the workspace root with a separator at the end is refused', root: '/workspace', chosen: '/workspace/', value: undefined },
    { case: 'the Windows workspace root itself is refused', root: 'c:\\work', chosen: 'c:\\work\\', value: undefined },
    { case: 'a folder above the workspace root is refused', root: '/workspace', chosen: '/', value: undefined },
    { case: 'a folder outside the workspace root is refused', root: '/workspace', chosen: '/elsewhere/z-tickets', value: undefined },
    { case: 'a folder whose name starts with the one of the workspace root is refused', root: '/workspace', chosen: '/workspace-old/z-tickets', value: undefined },
    { case: 'a folder that differs from the workspace root in capitals is refused, as paths are compared', root: '/workspace', chosen: '/Workspace/work-items', value: undefined },
  ])('$case', ({ root, chosen, value }) => {
    expect(chosenStoriesFolder(root, chosen)).toBe(value);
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
