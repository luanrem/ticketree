import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { AddWorktreeResult, DiskPort, GitPort, RemovalResult } from '../core/ports.ts';
import { START } from '../core/start-subtask.ts';
import { start } from './start.ts';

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
function workspace(added?: (clone: string, folder: string, branch: string, defaultBranch: string) => Promise<AddWorktreeResult>): { disk: DiskPort; git: GitPort; created: string[][] } {
  const disk = createExampleDisk('/workspace');
  const inner = createExampleGit('/workspace');
  const created: string[][] = [];
  const git: GitPort = {
    ...inner,
    async addWorktreeOnNewBranch(clone, folder, branch, defaultBranch) {
      created.push([clone, folder, branch, defaultBranch]);
      const result = await (added ?? inner.addWorktreeOnNewBranch)(clone, folder, branch, defaultBranch);
      if (result.kind === 'added') await disk.writeText(`${folder}/src/index.ts`, '');
      return result;
    },
  };
  return { disk, git, created };
}

async function open({ disk, git }: { disk: DiskPort; git: GitPort } = workspace()): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk, git, gh: createExampleGh(), clock: createManualClock() });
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
    expect(host.inputBoxes.map(({ title, prompt, value }) => ({ title, prompt, value }))).toEqual([
      { title: 'Start 102', prompt: 'Name the new branch, made from origin/main', value: 'ACME-102-show-late-fee' },
    ]);
  });

  it('says the default of the repo chosen: origin/master for admin-tools', async () => {
    await open();
    host.answerQuickPicks('admin-tools');
    host.answerInputBoxes(undefined);
    await pressStart('102 web-app');
    expect(host.inputBoxes[0]?.prompt).toBe('Name the new branch, made from origin/master');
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
    ['the box of the name', ['web-app'], [undefined]],
  ] as [string, (string | undefined)[], (string | undefined)[]][])('in %s creates no folder, no worktree and no branch, shows no notice and leaves the row as it was', async (_name, picks, boxes) => {
    const ws = workspace();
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
    expect(row).toMatchObject({ icon: 'repo', iconSpin: false, description: 'local only', contextValue: 'subtask' });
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
    expect(host.quickPicks).toHaveLength(1);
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
