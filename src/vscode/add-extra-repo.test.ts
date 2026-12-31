import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands, rowMenuActions } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { host } from '../../sim/vscode/host.ts';
import { ADD_EXTRA_REPO } from '../core/add-extra-repo.ts';
import type { AddWorktreeResult, DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101';
const PRIMARY_FILE = '/workspace/z-tickets/.ticketree/primary-repos.json';
const TITLE = 'Add extra repo to 101';

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const menuOf = async (label: string): Promise<string[]> => rowMenuActions(manifest, VIEW, (await snapshot(label)).contextValue, host.contextKeyValues()).map(({ title }) => title);

/** The labels of the rows of the Sub-tasks of the Story 100, in order. */
async function subtaskLabels(): Promise<string[]> {
  const story = (await readView(VIEW, manifest)).rows.find((row) => row.label.startsWith('100'));
  return (story?.children ?? []).filter((row) => row.contextValue.startsWith('subtask')).map((row) => row.label);
}

/** Acts as the user clicking `Add extra repo…` in the menu of the row: the command of the item, with the row as the only argument. */
async function clickAdd(label: string): Promise<void> {
  await vscode.commands.executeCommand(ADD_EXTRA_REPO.command, await treeRow(VIEW, label));
}

/** How git creates a worktree on a new branch: `example` is the example git, which creates it. */
type Adding = (folder: string, example: () => Promise<AddWorktreeResult>) => Promise<AddWorktreeResult>;

/** The example data, with a git that records each worktree it is asked to create; `added` stands in for git when it is given, and a worktree created gets one file on the disk. */
function workspace(
  added?: Adding,
  extraFiles: Record<string, string> = {},
  pushed: Record<string, string[]> = {},
): { disk: DiskPort; git: GitPort; created: string[] } {
  const disk = createExampleDisk('/workspace', extraFiles);
  const inner = createExampleGit('/workspace', undefined, pushed);
  const created: string[] = [];
  const git: GitPort = {
    ...inner,
    async addWorktreeOnNewBranch(clone, folder, branch, defaultBranch) {
      created.push(folder);
      const example = (): Promise<AddWorktreeResult> => inner.addWorktreeOnNewBranch(clone, folder, branch, defaultBranch);
      const result = await (added ? added(folder, example) : example());
      if (result.kind === 'added') await disk.writeText(`${folder}/src/index.ts`, '');
      return result;
    },
    async addWorktreeOnExistingBranch(clone, folder, branch) {
      created.push(folder);
      const result = await inner.addWorktreeOnExistingBranch(clone, folder, branch);
      if (result.kind === 'added') await disk.writeText(`${folder}/src/index.ts`, '');
      return result;
    },
  };
  return { disk, git, created };
}

async function open({ disk, git }: { disk: DiskPort; git: GitPort } = workspace(), referenceRepos: string[] = REFERENCE_REPOS): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': referenceRepos, 'ticketree.issueUrlBase': 'https://tracker.example/browse/' });
  const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

describe('the item Add extra repo… of the menu of a Sub-task', () => {
  it('is in the menu of ACME-101, after Open in Jira, and not in the menu of ACME-102, which has no worktree: criterion 23', async () => {
    await open();
    expect(await menuOf('101 billing-api')).toEqual(['Open in Jira', 'Add extra repo…', 'Set title…']);
    expect(await menuOf('102 web-app')).toEqual(['Open in Jira', 'Set title…']);
  });

  it.each([
    ['subtask', true],
    ['subtask.behindRemote', true],
    ['subtask.shallow', true],
    ['subtask.install', true],
    ['subtask.behindRemote.install', true],
    ['subtask.shallow.install', true],
    ['subtask.noWorktree', false],
    ['subtask.running', false],
  ])('is in the menu of a row of the kind %s: %s', (kind, shown) => {
    const titles = rowMenuActions(manifest, VIEW, kind, {}).map(({ title }) => title);
    expect(titles.includes('Add extra repo…')).toBe(shown);
  });

  it('comes before Unshallow in a shallow row, has the category Ticketree and stays out of the command palette', () => {
    expect(rowMenuActions(manifest, VIEW, 'subtask.shallow', {}).map(({ title }) => title)).toEqual(['Add extra repo…', 'Unshallow', 'Set title…']);
    expect(manifest.contributes.commands.find(({ command }) => command === ADD_EXTRA_REPO.command)).toEqual({ command: ADD_EXTRA_REPO.command, title: 'Add extra repo…', category: 'Ticketree' });
    expect(paletteCommands(manifest, {}).map(({ command }) => command)).not.toContain(ADD_EXTRA_REPO.command);
  });
});

describe('the steps of the Add extra repo', () => {
  it('has the title Add extra repo to 101, the help text Pick the repo, and the five repos of the sandbox but billing-api, none marked: criteria 25 and 27', async () => {
    await open();
    host.answerQuickPicks(undefined);
    await clickAdd('101 billing-api');
    expect(host.quickPicks.map(({ title, placeholder, items, active }) => ({ title, placeholder, labels: items.map((item) => item.label), active }))).toEqual([
      { title: TITLE, placeholder: 'Pick the repo', labels: ['admin-tools', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'], active: undefined },
    ]);
  });

  it('opens with no item and the help text No other repo to add when the Sub-task uses every repo of the list, and closing it does nothing: criterion 26', async () => {
    const ws = workspace();
    await open(ws, ['billing-api']);
    host.answerQuickPicks(undefined);
    await clickAdd('101 billing-api');
    expect(host.quickPicks.map(({ title, placeholder, items }) => ({ title, placeholder, items }))).toEqual([{ title: TITLE, placeholder: 'No other repo to add', items: [] }]);
    expect(ws.created).toEqual([]);
    expect((await ws.disk.tryReadText(PRIMARY_FILE)).kind).toBe('missing');
  });

  it('gives the steps of the branch the title Add extra repo to 101 too: criterion 28', async () => {
    await open();
    host.answerQuickPicks('web-app');
    host.answerInputBoxes(undefined);
    await clickAdd('101 billing-api');
    expect(host.quickPicks.map(({ title, placeholder }) => ({ title, placeholder }))).toEqual([
      { title: TITLE, placeholder: 'Pick the repo' },
      { title: TITLE, placeholder: 'Looking for branches of ACME-101 on the remote…' },
    ]);
    expect(host.inputBoxes.map(({ title, prompt, ignoreFocusOut }) => ({ title, prompt, ignoreFocusOut }))).toEqual([{ title: TITLE, prompt: 'Name the new branch, made from origin/main, or type a branch of the remote', ignoreFocusOut: false }]);
  });

  it('criterion 41: has in the box of the name the help text, the information and the refusal of the Start, and the Enter on the information creates the extra worktree on the branch of the remote', async () => {
    const ws = workspace(undefined, {}, { 'web-app': ['export-totals'] });
    await open(ws);
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-201-invoice-filters', 'main', 'export-totals');
    await clickAdd('101 billing-api');
    expect(host.inputBoxes[0]).toMatchObject({
      title: TITLE,
      prompt: 'Name the new branch, made from origin/main, or type a branch of the remote',
      rejected: [
        { value: 'ACME-201-invoice-filters', message: 'Branch ACME-201-invoice-filters already exists.' },
        { value: 'main', message: 'Branch main already exists.' },
      ],
      message: { text: 'Branch export-totals is on the remote. Press Enter to start on it.', severity: vscode.InputBoxValidationSeverity.Info },
      answer: 'export-totals',
      open: false,
    });
    expect(ws.created).toEqual([`${ACME_101}/web-app`]);
    expect(await snapshot('101 web-app')).toMatchObject({ contextValue: expect.stringMatching(/^subtask/) as string });
    expect(host.messages).toEqual([]);
  });

  it('shows main, saved for ACME-101 with web-app, as not available: default branch, and picking it leaves the step open, with nothing created and no notice: criterion 41', async () => {
    const ws = workspace(undefined, { '/workspace/z-tickets/.ticketree/pr-branches.json': JSON.stringify({ version: 1, subtasks: { 'ACME-101': { repo: 'web-app', branch: 'main' } } }) });
    await open(ws);
    host.answerQuickPicks('web-app', 'main');
    void clickAdd('101 billing-api');
    await settle();
    expect(host.quickPicks[1]).toMatchObject({
      title: TITLE,
      placeholder: 'Pick the branch',
      items: [
        { label: 'main', description: 'not available: default branch' },
        { label: 'Create a new branch', description: 'from origin/main' },
      ],
      answer: 'main',
      open: true,
    });
    expect([host.inputBoxes, ws.created, host.messages]).toEqual([[], [], []]);
    expect((await ws.disk.tryReadText(PRIMARY_FILE)).kind).toBe('missing');
    expect(await subtaskLabels()).toEqual(['101 billing-api', '102 web-app']);
  });

  it.each([
    ['the step of the repo', [undefined], []],
    ['the box of the name', ['web-app'], [undefined]],
  ] as [string, (string | undefined)[], (string | undefined)[]][])('creates nothing and writes nothing on Esc in %s: criterion 28', async (_step, picks, boxes) => {
    const ws = workspace();
    await open(ws);
    host.answerQuickPicks(...picks);
    host.answerInputBoxes(...boxes);
    await clickAdd('101 billing-api');
    expect(ws.created).toEqual([]);
    expect((await ws.disk.tryReadText(PRIMARY_FILE)).kind).toBe('missing');
    expect(await subtaskLabels()).toEqual(['101 billing-api', '102 web-app']);
  });
});

describe('the Add extra repo of web-app to ACME-101', () => {
  it('creates the worktree in the folder web-app of ACME-101, and the Story 100 then has the rows 101 billing-api, 101 web-app with its branch, and 102 web-app, with no notice: criteria 29 and 30', async () => {
    const ws = workspace();
    await open(ws);
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-101-invoice');
    await clickAdd('101 billing-api');
    expect(ws.created).toEqual([`${ACME_101}/web-app`]);
    expect(await subtaskLabels()).toEqual(['101 billing-api', '101 web-app', '102 web-app']);
    const row = await snapshot('101 web-app');
    // The Add asks for no install: the new worktree shows hooks missing and the button Install, as any other (feature 21).
    expect(row).toMatchObject({ icon: 'repo', iconSpin: false, description: 'local only hooks missing', contextValue: 'subtask.install.push' });
    expect(row.children.map((child) => [child.contextValue, child.label])).toContainEqual(['branch', 'ACME-101-invoice']);
    expect(host.messages).toEqual([]);
  });

  it('saves billing-api as the primary repo of ACME-101 in the state folder: criterion 31', async () => {
    const ws = workspace();
    await open(ws);
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-101-invoice');
    await clickAdd('101 billing-api');
    const reading = await ws.disk.tryReadText(PRIMARY_FILE);
    expect(reading.kind === 'text' && JSON.parse(reading.text)).toEqual({ version: 1, subtasks: { 'ACME-101': 'billing-api' } });
  });

  it('gives the row clicked subtask.running, loading~spin, adding web-app… and no button, with no Add extra repo… in its menu, while git creates the worktree: criterion 32', async () => {
    let release: (result: AddWorktreeResult) => void = () => undefined;
    await open(workspace(() => new Promise((resolve) => (release = resolve))));
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-101-invoice');
    const clicked = clickAdd('101 billing-api');
    await settle();
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'adding web-app…', contextValue: 'subtask.running', actions: [] });
    expect(await menuOf('101 billing-api')).toEqual(['Open in Jira', 'Set title…']);
    release({ kind: 'added' });
    await clicked;
  });

  it('adds to ACME-101 from the row of the extra too, leaves the other row as it was while it runs, and does nothing on a second Add in the Sub-task: criteria 24 and 32', async () => {
    let release: (() => void) | undefined;
    const ws = workspace((folder, example) => (folder.endsWith('/admin-tools') ? new Promise((resolve) => (release = () => resolve(example()))) : example()));
    await open(ws);
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-101-invoice');
    await clickAdd('101 billing-api');
    const before = await snapshot('101 billing-api');
    expect(await menuOf('101 web-app')).toEqual(['Open in Jira', 'Add extra repo…', 'Set title…']);

    host.answerQuickPicks('admin-tools');
    host.answerInputBoxes('ACME-101-admin');
    const clicked = clickAdd('101 web-app');
    await settle();
    expect(await snapshot('101 web-app')).toMatchObject({ contextValue: 'subtask.running', description: 'adding admin-tools…' });
    expect(await snapshot('101 billing-api')).toMatchObject({ contextValue: before.contextValue, description: before.description, icon: 'repo' });
    const shown = host.quickPicks.length;
    await clickAdd('101 billing-api');
    expect(host.quickPicks.length).toBe(shown);

    release?.();
    await clicked;
    expect(ws.created).toEqual([`${ACME_101}/web-app`, `${ACME_101}/admin-tools`]);
    expect(await subtaskLabels()).toEqual(['101 billing-api', '101 admin-tools', '101 web-app', '102 web-app']);
  });

  it('shows the notice of the Start when git refuses, and leaves no entry in the state folder: criterion 33', async () => {
    const ws = workspace(() => Promise.resolve({ kind: 'failed', output: "fatal: 'bad..name' is not a valid branch name" }));
    await open(ws);
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('bad..name');
    await clickAdd('101 billing-api');
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([
      ['error', "Start failed in web-app (101). fatal: 'bad..name' is not a valid branch name", ['Show output']],
    ]);
    const reading = await ws.disk.tryReadText(PRIMARY_FILE);
    expect(reading.kind === 'text' && JSON.parse(reading.text)).toEqual({ version: 1, subtasks: {} });
    expect(await subtaskLabels()).toEqual(['101 billing-api', '102 web-app']);
  });

  it('shows the read notice of the primary repos, walks no step, creates nothing and leaves the file as it was when it cannot be read: criterion 35', async () => {
    const ws = workspace(undefined, { [PRIMARY_FILE]: '{ not json' });
    await open(ws);
    const shown = host.messages.length;
    await clickAdd('101 billing-api');
    expect(host.messages.slice(shown).map((message) => [message.severity, message.text, message.buttons])).toEqual([
      ['error', 'Could not read the primary repos.', ['Show output']],
    ]);
    expect(host.quickPicks).toEqual([]);
    expect(ws.created).toEqual([]);
    expect(await ws.disk.tryReadText(PRIMARY_FILE)).toEqual({ kind: 'text', text: '{ not json' });
  });
});
