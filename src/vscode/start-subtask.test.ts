import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import type { MemoryGit } from '../../sim/ports/memory-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { AddWorktreeResult, DiskPort, GitPort, RemovalResult } from '../core/ports.ts';
import { START } from '../core/start-subtask.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const ACME_102 = '/workspace/z-tickets/ACME-100/ACME-102';
const SANDBOX_REPOS = ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types', 'web-app'];

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** Acts as the user pressing the button Start of the row: the command of the button, with the row as the only argument. */
async function pressStart(label: string): Promise<void> {
  await vscode.commands.executeCommand(START.command, await treeRow(VIEW, label));
}

/**
 * The example data, with a git that records each worktree it is asked to create and, when it creates one, makes its folder on the disk, as git does, with one file in it. `added`
 * stands in for git: by default the example git, which creates the worktree.
 */
function workspace(
  added?: (clone: string, folder: string, branch: string, defaultBranch: string) => Promise<AddWorktreeResult>,
  pushed: Record<string, string[]> = {},
): { disk: DiskPort; git: GitPort; memory: MemoryGit; created: string[][] } {
  const disk = createExampleDisk('/workspace');
  const inner = createExampleGit('/workspace', undefined, pushed);
  const created: string[][] = [];
  const git: GitPort = {
    ...inner,
    async addWorktreeOnNewBranch(clone, folder, branch, defaultBranch) {
      created.push([clone, folder, branch, defaultBranch]);
      const result = await (added ?? inner.addWorktreeOnNewBranch)(clone, folder, branch, defaultBranch);
      if (result.kind === 'added') await disk.writeText(`${folder}/src/index.ts`, '');
      return result;
    },
    async addWorktreeOnExistingBranch(clone, folder, branch) {
      created.push([clone, folder, branch]);
      const result = await inner.addWorktreeOnExistingBranch(clone, folder, branch);
      if (result.kind === 'added') await disk.writeText(`${folder}/src/index.ts`, '');
      return result;
    },
  };
  return { disk, git, memory: inner, created };
}

/** Opens the window with the workspace; the install in memory works on `memory`, the git in memory of the workspace, as an install with Husky does, when it is given. */
async function open({ disk, git, memory }: { disk: DiskPort; git: GitPort; memory?: MemoryGit } = workspace(), referenceRepos: string[] = REFERENCE_REPOS): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': referenceRepos });
  const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(memory), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

describe('the button Start', () => {
  it('gives the Sub-task ACME-102, which has no worktree, the button Start with the icon play, and gives ACME-101, which has one, none', async () => {
    await open();
    expect(await buttonsOf('102 web-app')).toEqual([[START.command, 'Start', 'play']]);
    expect((await buttonsOf('101 billing-api')).map(([command]) => command)).not.toContain(START.command);
  });

  it('puts the button Start on no other kind of row than the Sub-tasks with no worktree', async () => {
    await open();
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    const withButton = walk((await readView(VIEW, manifest)).rows).filter((row) => row.actions.some(({ command }) => command === START.command));
    expect(withButton.map((row) => [row.contextValue, row.label])).toEqual([
      ['subtask.noWorktree', '102 web-app'],
      ['subtask.noWorktree', '301'],
    ]);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open();
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(START.command);
  });
});

describe('the step of the repo', () => {
  it('has the title Start 102, the help text Pick the repo, the six repos of the sandbox in alphabetical order, and web-app marked', async () => {
    await open();
    host.answerQuickPicks(undefined);
    await pressStart('102 web-app');
    expect(host.quickPicks.map(({ title, placeholder, items, active }) => ({ title, placeholder, labels: items.map((item) => item.label), active }))).toEqual([
      { title: 'Start 102', placeholder: 'Pick the repo', labels: SANDBOX_REPOS, active: 'web-app' },
    ]);
  });

  it('describes docs-site, the shallow clone of the sandbox, as shallow, and the other repos with nothing', async () => {
    await open();
    host.answerQuickPicks(undefined);
    await pressStart('102 web-app');
    expect(host.quickPicks[0]?.items).toEqual(SANDBOX_REPOS.map((label) => ({ label, description: label === 'docs-site' ? 'shallow' : '' })));
  });

  it('leaves out a Reference that is no git repo, and counts it in the help text: Pick the repo · 1 not available (not a git repo)', async () => {
    await open(workspace(), [...REFERENCE_REPOS, 'old-tool']);
    host.answerQuickPicks(undefined);
    await pressStart('102 web-app');
    expect(host.quickPicks.map(({ placeholder, items }) => ({ placeholder, labels: items.map((item) => item.label) }))).toEqual([
      { placeholder: 'Pick the repo · 1 not available (not a git repo)', labels: SANDBOX_REPOS },
    ]);
  });

  it('marks no repo for ACME-301, which has no plan and no saved PR', async () => {
    await open();
    host.answerQuickPicks(undefined);
    await pressStart('301');
    expect(host.quickPicks[0]).toMatchObject({ title: 'Start 301', active: undefined });
  });
});

describe('the box of the name', () => {
  it('opens after the repo with the title Start 102, the help text with origin/main and the name ACME-102-show-late-fee', async () => {
    await open();
    host.answerQuickPicks('web-app');
    host.answerInputBoxes(undefined);
    await pressStart('102 web-app');
    expect(host.inputBoxes.map(({ title, prompt, value, ignoreFocusOut }) => ({ title, prompt, value, ignoreFocusOut }))).toEqual([
      { title: 'Start 102', prompt: 'Name the new branch, made from origin/main, or type a branch of the remote', value: 'ACME-102-show-late-fee', ignoreFocusOut: false },
    ]);
  });

  it('says the default of the repo chosen: origin/master for admin-tools', async () => {
    await open();
    host.answerQuickPicks('admin-tools');
    host.answerInputBoxes(undefined);
    await pressStart('102 web-app');
    expect(host.inputBoxes[0]?.prompt).toBe('Name the new branch, made from origin/master, or type a branch of the remote');
  });

  it('fills the name with the template of ticketree.branchNameTemplate', async () => {
    await open();
    await vscode.workspace.getConfiguration('ticketree').update('branchNameTemplate', 'feature/{key}-{slug}');
    host.answerQuickPicks('web-app');
    host.answerInputBoxes(undefined);
    await pressStart('102 web-app');
    expect(host.inputBoxes[0]?.value).toBe('feature/ACME-102-show-late-fee');
  });

  it('refuses under the box a name that already exists in the clone, Branch ACME-201-invoice-filters already exists., and creates nothing', async () => {
    const ws = workspace();
    await open(ws);
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-201-invoice-filters', '  ', undefined);
    await pressStart('102 web-app');
    expect(host.inputBoxes[0]?.rejected).toEqual([
      { value: 'ACME-201-invoice-filters', message: 'Branch ACME-201-invoice-filters already exists.' },
      { value: '  ', message: 'Enter a branch name.' },
    ]);
    expect(ws.created).toEqual([]);
  });
});

describe('Esc', () => {
  it.each([
    ['the step of the repo', [undefined], []],
    ['the step of the branch', ['web-app', undefined], []],
    ['the box of the name', ['web-app', 'Create a new branch'], [undefined]],
  ] as [string, (string | undefined)[], (string | undefined)[]][])('in %s creates no folder, no worktree and no branch, shows no notice and leaves the row as it was', async (_name, picks, boxes) => {
    // A branch with the key on the remote, so that the step of the branch has options.
    const ws = workspace(undefined, { 'web-app': ['ACME-102-show-fee'] });
    await open(ws);
    const before = await snapshot('102 web-app');
    host.answerQuickPicks(...picks);
    host.answerInputBoxes(...boxes);
    await pressStart('102 web-app');
    expect(ws.created).toEqual([]);
    expect(await ws.disk.list(ACME_102)).not.toContainEqual(expect.objectContaining({ name: 'web-app' }));
    expect(host.messages).toEqual([]);
    expect(await snapshot('102 web-app')).toEqual(before);
  });
});

describe('the creation', () => {
  it('creates, from the clone of web-app, the worktree in the folder web-app of ACME-102, on the branch of the box, from main', async () => {
    const ws = workspace();
    await open(ws);
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-102-show-late-fee');
    await pressStart('102 web-app');
    expect(ws.created).toEqual([['/workspace/web-app', `${ACME_102}/web-app`, 'ACME-102-show-late-fee', 'main']]);
  });

  it.each([
    ['the step of the repo', [], () => host.quickPicks],
    ['the box of the name', ['web-app'], () => host.inputBoxes],
  ] as [string, string[], () => { open: boolean }[]][])('leaves the row as it is while %s is open', async (_name, picks, shown) => {
    await open();
    host.answerQuickPicks(...picks);
    void pressStart('102 web-app');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(shown().map((step) => step.open)).toEqual([true]);
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'repo', description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });

  it('gives the row the icon loading~spin, the description starting… and no button once the name is confirmed, while git creates the worktree', async () => {
    let release: (result: AddWorktreeResult) => void = () => undefined;
    await open(workspace(() => new Promise((resolve) => (release = resolve))));
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-102-show-late-fee');
    const pressed = pressStart('102 web-app');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'loading', iconSpin: true, description: 'starting…', contextValue: 'subtask.running', actions: [] });
    release({ kind: 'added' });
    await pressed;
  });

  it('turns the row into 102 web-app, local only, with the branch below it, once the worktrees are read again, and shows no notice', async () => {
    await open();
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-102-show-late-fee');
    await pressStart('102 web-app');
    const row = await snapshot('102 web-app');
    expect(row).toMatchObject({ icon: 'repo', iconSpin: false, description: 'local only', contextValue: 'subtask.push' });
    expect(row.children.map((child) => [child.contextValue, child.label])).toContainEqual(['branch', 'ACME-102-show-late-fee']);
    expect(host.messages).toEqual([]);
  });

  it('does nothing on a second click while the Start of the same Sub-task runs', async () => {
    let release: (result: AddWorktreeResult) => void = () => undefined;
    const ws = workspace(() => new Promise((resolve) => (release = resolve)));
    await open(ws);
    const row = await treeRow(VIEW, '102 web-app');
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-102-show-late-fee');
    const first = vscode.commands.executeCommand(START.command, row);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await vscode.commands.executeCommand(START.command, row);
    expect(host.quickPicks.map(({ title }) => title)).toEqual(['Start 102', 'Start 102']);
    release({ kind: 'added' });
    await first;
  });

  it('shows the error notice of the Start with the button Show output when git refuses, and the row goes back to no worktree', async () => {
    await open(workspace(() => Promise.resolve({ kind: 'failed', output: "hint: x\nfatal: 'bad..name' is not a valid branch name" })));
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('bad..name');
    await pressStart('102 web-app');
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([
      ['error', "Start failed in web-app (102). fatal: 'bad..name' is not a valid branch name", ['Show output']],
    ]);
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'repo', description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });

  it('deletes the branch git made before the checkout failed, writes the error to the output channel, and the row goes back to no worktree', async () => {
    let made = false;
    const ws = workspace(() => {
      made = true;
      return Promise.resolve({ kind: 'failed', output: 'hint: x\nerror: external filter false failed 1\nfatal: src/index.ts: smudge filter broken failed' });
    });
    const deleted: string[][] = [];
    const git: GitPort = {
      ...ws.git,
      async listLocalBranches(clone) {
        const reading = await ws.git.listLocalBranches(clone);
        return made && reading.kind === 'branches' ? { kind: 'branches', names: [...reading.names, 'ACME-102-show-late-fee'] } : reading;
      },
      deleteBranch: (clone, branch): Promise<RemovalResult> => (deleted.push([clone, branch]), Promise.resolve({ kind: 'removed' })),
    };
    await open({ disk: ws.disk, git });
    host.answerQuickPicks('web-app');
    host.answerInputBoxes('ACME-102-show-late-fee');
    await pressStart('102 web-app');
    expect(deleted).toEqual([['/workspace/web-app', 'ACME-102-show-late-fee']]);
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Start failed in web-app (102). error: external filter false failed 1', ['Show output']]]);
    expect(host.outputLines('Ticketree').slice(-3)).toEqual([
      `${ACME_102}/web-app: error: external filter false failed 1`,
      'error: external filter false failed 1',
      'fatal: src/index.ts: smudge filter broken failed',
    ]);
    expect(await snapshot('102 web-app')).toMatchObject({ icon: 'repo', iconSpin: false, description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });
});

describe('the step of the branch', () => {
  const PUSHED = { 'billing-api': ['ACME-301-export-csv'] };

  /** A workspace whose remote answers the search only when the test says, by `answer`. */
  function slowRemote(): { ws: ReturnType<typeof workspace>; git: GitPort; answer: () => void } {
    const ws = workspace(undefined, PUSHED);
    const waiting: (() => void)[] = [];
    const git: GitPort = { ...ws.git, listRemoteBranches: (clone) => new Promise((resolve) => waiting.push(() => resolve(ws.git.listRemoteBranches(clone)))) };
    return { ws, git, answer: () => waiting.forEach((release) => release()) };
  }

  it('shows at once, with the title Start 301, busy, saying Looking for branches of ACME-301 on the remote…, with no option, until the remote answers', async () => {
    const { ws, git } = slowRemote();
    await open({ disk: ws.disk, git });
    host.answerQuickPicks('billing-api');
    void pressStart('301');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[1]).toEqual({ title: 'Start 301', placeholder: 'Looking for branches of ACME-301 on the remote…', items: [], active: undefined, busy: true, canSelectMany: false, ignoreFocusOut: false, checked: [], answer: undefined, open: true });
  });

  it('starts nothing on Esc while the remote is searched, and drops the answer that comes after', async () => {
    const { ws, git, answer } = slowRemote();
    await open({ disk: ws.disk, git });
    host.answerQuickPicks('billing-api', undefined);
    await pressStart('301');
    answer();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks.map(({ open: shown, busy }) => [shown, busy])).toEqual([
      [false, false],
      [false, true],
    ]);
    expect([host.inputBoxes, ws.created, host.messages]).toEqual([[], [], []]);
  });

  it('offers ACME-301-export-csv, on the remote, first, and Create a new branch, from origin/main, second, with the help text Pick the branch', async () => {
    await open(workspace(undefined, PUSHED));
    host.answerQuickPicks('billing-api');
    void pressStart('301');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[1]).toMatchObject({
      title: 'Start 301',
      placeholder: 'Pick the branch',
      items: [
        { label: 'ACME-301-export-csv', description: 'on the remote' },
        { label: 'Create a new branch', description: 'from origin/main' },
      ],
      busy: false,
    });
  });

  it('closes, and the box of the name opens right away, when the remote has no branch with the key', async () => {
    await open();
    host.answerQuickPicks('billing-api');
    host.answerInputBoxes(undefined);
    await pressStart('301');
    expect(host.quickPicks.map(({ open: shown }) => shown)).toEqual([false, false]);
    expect(host.inputBoxes.map(({ title, prompt, value }) => ({ title, prompt, value }))).toEqual([{ title: 'Start 301', prompt: 'Name the new branch, made from origin/main, or type a branch of the remote', value: 'ACME-301-csv-export-endpoint' }]);
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('opens the box of the name right away, saying the remote could not be checked, and writes the error to the output channel, when the search of legacy-reports fails', async () => {
    await open();
    const before = await readView('ticketree.reference', manifest);
    host.answerQuickPicks('legacy-reports');
    host.answerInputBoxes(undefined);
    await pressStart('301');
    expect(host.inputBoxes[0]?.prompt).toBe('Name the new branch, made from origin/main · no access: cannot check the remote');
    expect(host.outputLines('Ticketree')).toEqual(["/workspace/legacy-reports: fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository"]);
    // Only the Sync changes the no access of a repo.
    expect(await readView('ticketree.reference', manifest)).toEqual(before);
  });

  it('opens the box of the name with Create a new branch, and the box says under it that a name the remote has is on the remote, as information, with no refusal', async () => {
    const ws = workspace(undefined, PUSHED);
    await open(ws);
    host.answerQuickPicks('billing-api', 'Create a new branch');
    host.answerInputBoxes('ACME-301-export-csv');
    await pressStart('301');
    expect(host.inputBoxes[0]).toMatchObject({
      prompt: 'Name the new branch, made from origin/main, or type a branch of the remote',
      rejected: [],
      message: { text: 'Branch ACME-301-export-csv is on the remote. Press Enter to start on it.', severity: vscode.InputBoxValidationSeverity.Info },
    });
  });

  it('creates, with ACME-301-export-csv chosen, the worktree of billing-api on it, with no box, and the row turns into 301 billing-api with the branch below it', async () => {
    const ws = workspace(undefined, PUSHED);
    await open(ws);
    host.answerQuickPicks('billing-api', 'ACME-301-export-csv');
    await pressStart('301');
    expect(host.inputBoxes).toEqual([]);
    expect(ws.created).toEqual([['/workspace/billing-api', '/workspace/z-tickets/ACME-300/ACME-301/billing-api', 'ACME-301-export-csv']]);
    const row = await snapshot('301 billing-api');
    expect(row).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask' });
    expect(row.children.map((child) => [child.contextValue, child.label])).toContainEqual(['branch', 'ACME-301-export-csv']);
    expect(host.messages).toEqual([]);
  });
});

describe('the branch of the pull request saved for the Sub-task', () => {
  const FILE = '/workspace/z-tickets/.ticketree/pr-branches.json';

  /** The example data with fix-invoice-filters, which has no key in its name, on the remote of web-app, saved for ACME-102 with this repo. */
  async function withSaved(savedRepo = 'web-app'): Promise<ReturnType<typeof workspace>> {
    const ws = workspace(undefined, { 'web-app': ['fix-invoice-filters', 'ACME-102-show-late-fee'], 'shared-types': ['fix-invoice-filters'] });
    await ws.disk.writeText(FILE, JSON.stringify({ version: 1, subtasks: { 'ACME-102': { repo: savedRepo, branch: 'fix-invoice-filters' } } }));
    await open(ws);
    return ws;
  }

  it('marks the saved repo in the step of the repo, as the repo of the row: shared-types for 102 shared-types', async () => {
    await withSaved('shared-types');
    host.answerQuickPicks(undefined);
    await pressStart('102 shared-types');
    expect(host.quickPicks[0]).toMatchObject({ title: 'Start 102', active: 'shared-types' });
  });

  it('offers fix-invoice-filters, on the remote, first, before the key branch and Create a new branch, with web-app chosen', async () => {
    await withSaved();
    host.answerQuickPicks('web-app');
    void pressStart('102 web-app');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[1]).toMatchObject({
      title: 'Start 102',
      placeholder: 'Pick the branch',
      items: [
        { label: 'fix-invoice-filters', description: 'on the remote' },
        { label: 'ACME-102-show-late-fee', description: 'on the remote' },
        { label: 'Create a new branch', description: 'from origin/main' },
      ],
      busy: false,
    });
  });

  it('creates, with fix-invoice-filters chosen, the worktree of web-app on it, with no box', async () => {
    const ws = await withSaved();
    host.answerQuickPicks('web-app', 'fix-invoice-filters');
    await pressStart('102 web-app');
    expect(host.inputBoxes).toEqual([]);
    expect(ws.created).toEqual([['/workspace/web-app', '/workspace/z-tickets/ACME-100/ACME-102/web-app', 'fix-invoice-filters']]);
    expect(host.messages).toEqual([]);
  });

  it('leaves it out with another repo chosen: shared-types, whose remote has it too, opens the box of the name', async () => {
    await withSaved();
    host.answerQuickPicks('shared-types');
    host.answerInputBoxes(undefined);
    await pressStart('102 web-app');
    expect(host.quickPicks.map(({ open: shown }) => shown)).toEqual([false, false]);
    expect(host.inputBoxes).toHaveLength(1);
  });
});

describe('the branch saved by the address of a branch', () => {
  const FILE = '/workspace/z-tickets/.ticketree/pr-branches.json';
  const ADDRESS = 'https://github.example/acme/billing-api/tree/export-totals';

  /** The example data with export-totals, which has no key in its name, on the remote of billing-api, and ACME-302 registered in the Story 300 by the address of that branch. */
  async function with302(pushed: Record<string, string[]> = { 'billing-api': ['export-totals', 'ACME-302-export-csv'] }): Promise<ReturnType<typeof workspace>> {
    const ws = workspace(undefined, pushed);
    await open(ws);
    host.answerInputBoxes(ADDRESS, 'ACME-302');
    await vscode.commands.executeCommand('ticketree.addExistingSubtask', await treeRow(VIEW, '300 Export invoices to CSV'));
    host.answerInputBoxes();
    return ws;
  }

  it('saves billing-api and export-totals for ACME-302, which the row 302 billing-api shows', async () => {
    const ws = await with302();
    expect(JSON.parse((await ws.disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'export-totals' } } });
    expect(await snapshot('302 billing-api')).toMatchObject({ description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });

  it('marks billing-api in the step of the repo, and offers export-totals, on the remote, first, before the key branch and Create a new branch', async () => {
    await with302();
    host.answerQuickPicks('billing-api');
    void pressStart('302 billing-api');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[0]).toMatchObject({ title: 'Start 302', active: 'billing-api' });
    expect(host.quickPicks[1]).toMatchObject({
      title: 'Start 302',
      placeholder: 'Pick the branch',
      items: [
        { label: 'export-totals', description: 'on the remote' },
        { label: 'ACME-302-export-csv', description: 'on the remote' },
        { label: 'Create a new branch', description: 'from origin/main' },
      ],
    });
  });

  it('creates, with export-totals chosen, the worktree of billing-api on it in the folder of ACME-302, with no box', async () => {
    const ws = await with302();
    host.answerQuickPicks('billing-api', 'export-totals');
    await pressStart('302 billing-api');
    expect(host.inputBoxes.map((box) => box.title)).not.toContain('Start 302');
    expect(ws.created).toEqual([['/workspace/billing-api', '/workspace/z-tickets/ACME-300/ACME-302/billing-api', 'export-totals']]);
    expect(host.messages).toEqual([]);
  });

  it('leaves it out with another repo chosen, web-app, whose remote has it too, and opens the box of the name', async () => {
    await with302({ 'billing-api': ['export-totals'], 'web-app': ['export-totals'] });
    host.answerQuickPicks('web-app');
    host.answerInputBoxes(undefined);
    await pressStart('302 billing-api');
    expect(host.quickPicks.map(({ open: shown }) => shown)).toEqual([false, false]);
    expect(host.quickPicks[1]?.items.map((item) => item.label)).not.toContain('export-totals');
  });

  it('leaves it out when the remote of billing-api does not have it', async () => {
    await with302({ 'billing-api': ['ACME-302-export-csv'] });
    host.answerQuickPicks('billing-api');
    void pressStart('302 billing-api');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[1]?.items.map((item) => item.label)).toEqual(['ACME-302-export-csv', 'Create a new branch']);
  });
});

describe('the default branch and the branch of the Reference', () => {
  const FILE = '/workspace/z-tickets/.ticketree/pr-branches.json';

  /** The example data with ACME-302 registered in the Story 300 by the address of a branch of billing-api, as the + box does, which keeps the address as it is. */
  async function registeredBy(branch: string): Promise<ReturnType<typeof workspace>> {
    const ws = workspace();
    await open(ws);
    host.answerInputBoxes(`https://github.example/acme/billing-api/tree/${branch}`, 'ACME-302');
    await vscode.commands.executeCommand('ticketree.addExistingSubtask', await treeRow(VIEW, '300 Export invoices to CSV'));
    host.answerInputBoxes();
    return ws;
  }

  it('shows main, saved by the address …/tree/main, as not available: default branch, and picking it leaves the step open, with nothing created and no notice: criterion 42', async () => {
    const ws = await registeredBy('main');
    expect(JSON.parse((await ws.disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'main' } } });
    host.answerQuickPicks('billing-api', 'main');
    void pressStart('302 billing-api');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[1]).toMatchObject({
      title: 'Start 302',
      placeholder: 'Pick the branch',
      items: [
        { label: 'main', description: 'not available: default branch' },
        { label: 'Create a new branch', description: 'from origin/main' },
      ],
      answer: 'main',
      open: true,
    });
    expect([host.inputBoxes.filter((box) => box.title === 'Start 302'), ws.created, host.messages]).toEqual([[], [], []]);
    expect(await snapshot('302 billing-api')).toMatchObject({ description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });

  it('still creates a new branch, with Create a new branch picked after main, which is not available', async () => {
    const ws = await registeredBy('main');
    host.answerQuickPicks('billing-api', 'main', 'Create a new branch');
    host.answerInputBoxes('ACME-302-export-totals');
    await pressStart('302 billing-api');
    expect(ws.created).toEqual([['/workspace/billing-api', '/workspace/z-tickets/ACME-300/ACME-302/billing-api', 'ACME-302-export-totals', 'main']]);
    expect(host.messages).toEqual([]);
  });

  it('shows ACME-104-audit-log as not available: in use by the Reference, with the Reference of admin-tools on it, and picking it creates nothing and shows no notice', async () => {
    const ws = workspace(undefined, { 'admin-tools': ['ACME-104-audit-log'] });
    await ws.disk.writeText('/workspace/z-tickets/ACME-100/ACME-104/ACME-104.md', '# [admin-tools] Audit log\n');
    await open(ws);
    host.answerQuickPicks('admin-tools', 'ACME-104-audit-log');
    void pressStart('104');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[1]).toMatchObject({
      items: [
        { label: 'ACME-104-audit-log', description: 'not available: in use by the Reference' },
        { label: 'Create a new branch', description: 'from origin/master' },
      ],
      answer: 'ACME-104-audit-log',
      open: true,
    });
    expect([host.inputBoxes, ws.created, host.messages]).toEqual([[], [], []]);
    expect(await snapshot('104')).toMatchObject({ description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });
});

describe('the shallow clone', () => {
  /** The example data with a Sub-task ACME-501 of docs-site, the shallow clone of the sandbox, and the branch ACME-501-new-page on its remote. */
  async function withAcme501(): Promise<ReturnType<typeof workspace>> {
    const ws = workspace(undefined, { 'docs-site': ['ACME-501-new-page'] });
    await ws.disk.writeText('/workspace/z-tickets/ACME-500/ACME-501/ACME-501.md', '# [docs-site] New page\n');
    await open(ws);
    return ws;
  }

  it('shows ACME-501-new-page as not available: shallow clone, and picking it leaves the step open, with no worktree and no branch created', async () => {
    const ws = await withAcme501();
    host.answerQuickPicks('docs-site', 'ACME-501-new-page');
    void pressStart('501');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.quickPicks[1]).toMatchObject({
      title: 'Start 501',
      placeholder: 'Pick the branch',
      items: [
        { label: 'ACME-501-new-page', description: 'not available: shallow clone' },
        { label: 'Create a new branch', description: 'from origin/main' },
      ],
      answer: 'ACME-501-new-page',
      open: true,
    });
    expect([host.inputBoxes, ws.created, host.messages]).toEqual([[], [], []]);
    expect(await snapshot('501')).toMatchObject({ description: 'no worktree', contextValue: 'subtask.noWorktree' });
  });

  it('still creates a new branch, with Create a new branch picked after the branch that is not available', async () => {
    const ws = await withAcme501();
    host.answerQuickPicks('docs-site', 'ACME-501-new-page', 'Create a new branch');
    host.answerInputBoxes('ACME-501-other-page');
    await pressStart('501');
    expect(ws.created).toEqual([['/workspace/docs-site', '/workspace/z-tickets/ACME-500/ACME-501/docs-site', 'ACME-501-other-page', 'main']]);
    expect(host.messages).toEqual([]);
  });
});

describe('the branch of the remote typed in the box of the name', () => {
  const REMOTE = { 'billing-api': ['export-totals'] };
  const FOLDER_303 = '/workspace/z-tickets/ACME-300/ACME-303';

  /** The example data with the Sub-task ACME-303, registered by its key, with no worktree, and the branch export-totals, which has no key, on the remote of billing-api. */
  async function withAcme303(pushed: Record<string, string[]> = REMOTE): Promise<ReturnType<typeof workspace>> {
    const ws = workspace(undefined, pushed);
    await ws.disk.writeText(`${FOLDER_303}/ACME-303.md`, '# [billing-api] Export totals\n');
    await open(ws);
    return ws;
  }

  it('criterion 29: shows under the box, as information with the severity Info, Branch export-totals is on the remote. Press Enter to start on it., and the box closes with the text', async () => {
    await withAcme303();
    host.answerQuickPicks('billing-api');
    host.answerInputBoxes('export-totals');
    await pressStart('303');
    expect(host.inputBoxes).toHaveLength(1);
    expect(host.inputBoxes[0]).toMatchObject({
      title: 'Start 303',
      prompt: 'Name the new branch, made from origin/main, or type a branch of the remote',
      rejected: [],
      message: { text: 'Branch export-totals is on the remote. Press Enter to start on it.', severity: vscode.InputBoxValidationSeverity.Info },
      answer: 'export-totals',
      open: false,
    });
  });

  it('starts on the branch of the remote, with no new branch, by the same way as the branch picked in the step of the branch, and the row turns into 303 billing-api', async () => {
    const ws = await withAcme303();
    host.answerQuickPicks('billing-api');
    host.answerInputBoxes(' export-totals ');
    await pressStart('303');
    expect(ws.created).toEqual([['/workspace/billing-api', `${FOLDER_303}/billing-api`, 'export-totals']]);
    expect(await snapshot('303 billing-api')).toMatchObject({ icon: 'repo', iconSpin: false, contextValue: 'subtask' });
    expect(host.messages).toEqual([]);
  });

  it('is a new branch, from the default, for the same name in other capitals: Export-Totals', async () => {
    const ws = await withAcme303();
    host.answerQuickPicks('billing-api');
    host.answerInputBoxes('Export-Totals');
    await pressStart('303');
    expect(host.inputBoxes[0]).toMatchObject({ rejected: [], message: undefined, answer: 'Export-Totals' });
    expect(ws.created).toEqual([['/workspace/billing-api', `${FOLDER_303}/billing-api`, 'Export-Totals', 'main']]);
  });

  it('criterion 38: makes a new branch with the same steps as before: the step of the repo, the step of the branch, which closes, and one box', async () => {
    const ws = await withAcme303();
    host.answerQuickPicks('billing-api');
    host.answerInputBoxes('ACME-303-export-totals');
    await pressStart('303');
    expect(host.quickPicks.map(({ placeholder, open: shown }) => [placeholder, shown])).toEqual([
      ['Pick the repo', false],
      ['Looking for branches of ACME-303 on the remote…', false],
    ]);
    expect(host.inputBoxes).toHaveLength(1);
    expect(host.inputBoxes[0]?.message).toBeUndefined();
    expect(ws.created).toEqual([['/workspace/billing-api', `${FOLDER_303}/billing-api`, 'ACME-303-export-totals', 'main']]);
  });

  it('criterion 33: refuses, as an error, the branch of the remote of the shallow clone docs-site, Branch ACME-501-new-page is on the remote, but not available: shallow clone., and the box stays open', async () => {
    const ws = workspace(undefined, { 'docs-site': ['ACME-501-new-page'] });
    await ws.disk.writeText('/workspace/z-tickets/ACME-500/ACME-501/ACME-501.md', '# [docs-site] New page\n');
    await open(ws);
    host.answerQuickPicks('docs-site', 'Create a new branch');
    host.answerInputBoxes('ACME-501-new-page', undefined);
    await pressStart('501');
    expect(host.inputBoxes[0]).toMatchObject({
      prompt: 'Name the new branch, made from origin/main',
      rejected: [{ value: 'ACME-501-new-page', message: 'Branch ACME-501-new-page is on the remote, but not available: shallow clone.' }],
      message: undefined,
      answer: undefined,
      open: false,
    });
    expect(ws.created).toEqual([]);
  });

  it('criterion 35: does not look at the remote when the search of legacy-reports failed, and makes a new branch of the name typed', async () => {
    const ws = workspace(undefined, { 'legacy-reports': ['export-totals'] });
    await ws.disk.writeText(`${FOLDER_303}/ACME-303.md`, '# [legacy-reports] Export totals\n');
    await open(ws);
    host.answerQuickPicks('legacy-reports');
    host.answerInputBoxes('export-totals');
    await pressStart('303');
    expect(host.inputBoxes[0]).toMatchObject({ prompt: 'Name the new branch, made from origin/main · no access: cannot check the remote', rejected: [], message: undefined, answer: 'export-totals' });
    expect(ws.created).toEqual([['/workspace/legacy-reports', `${FOLDER_303}/legacy-reports`, 'export-totals', 'main']]);
  });

  it('refuses the default of the clone, which the remote has too, with Branch main already exists., before it looks at the remote', async () => {
    const ws = await withAcme303();
    host.answerQuickPicks('billing-api');
    host.answerInputBoxes('main', undefined);
    await pressStart('303');
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'main', message: 'Branch main already exists.' }]);
    expect(ws.created).toEqual([]);
  });
});
