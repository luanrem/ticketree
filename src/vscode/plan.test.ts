import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { QUIET_TIME_MS } from './quiet.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const STORY = '/workspace/z-tickets/ACME-100';

/** Turns the extension on over the example workspace, on this disk, and waits for the first reading of the worktrees. */
async function open(disk: DiskPort = createExampleDisk('/workspace')): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  await start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() }).statusesRead();
}

async function subtask(label: string): Promise<RowSnapshot | undefined> {
  return findRow((await readView(VIEW, manifest)).rows, label);
}

async function planRow(label = '101 billing-api'): Promise<RowSnapshot | undefined> {
  return (await subtask(label))?.children.find((row) => row.contextValue === 'plan');
}

/** Writes the done line at the end of each plan ticket, by its path. */
async function markDone(disk: DiskPort, ...tickets: string[]): Promise<void> {
  for (const ticket of tickets) await disk.writeText(ticket, `${(await disk.readText(ticket)) ?? ''}\n**Done:** 2026-11-21\n`);
}

/** Clicks the row Plan of the Sub-task and gives what each `vscode.open` asked so far: the address and the options. */
async function clickPlan(label = '101 billing-api'): Promise<{ target: string; options: unknown }[]> {
  const plan = await planRow(label);
  await vscode.commands.executeCommand(plan?.command ?? '', ...(plan?.commandArguments ?? []));
  return host.executedCommands.filter((asked) => asked.command === 'vscode.open').map(({ args }) => ({ target: (args[0] as vscode.Uri).toString(), options: args[1] }));
}

const ACTIVE_PREVIEW = { viewColumn: vscode.ViewColumn.Active, preview: true };

describe('the row Plan of a Sub-task', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('delivers the row Plan of ACME-101, checklist, 0 of 4 done · next 01, after the branch and its pull request and before every changed file, with no children and no button', async () => {
    await open();
    expect((await subtask('101 billing-api'))?.children.map((row) => [row.contextValue, row.label])).toEqual([
      ['branch', 'ACME-101-late-fee'],
      ['pr', 'PR #220'],
      ['plan', 'Plan'],
      ['changedFile', 'src/late-fee.test.ts'],
      ['changedFile', 'src/late-fee.ts'],
    ]);
    expect(await planRow()).toMatchObject({ label: 'Plan', description: '0 of 4 done · next 01', icon: 'checklist', iconColor: '', actions: [], collapsible: 'none', children: [] });
  });

  it('gives ACME-102, with no worktree, the row Plan 0 of 2 done · next 01 and an arrow that starts closed, and leaves ACME-301, with no plan, with no arrow', async () => {
    await open();
    expect((await planRow('102 web-app'))?.description).toBe('0 of 2 done · next 01');
    // The view as it first draws, with no row opened by hand.
    const drawn = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(findRow(drawn, '102 web-app')?.collapsible).toBe('collapsed');
    expect(await subtask('301')).toMatchObject({ collapsible: 'none', children: [] });
  });

  it('moves the row Plan of ACME-101 on to 1 of 4 done · next 02 when its 01 gets the done line and the watcher says so, with no command', async () => {
    const disk = createExampleDisk('/workspace');
    await open(disk);
    expect((await planRow())?.description).toBe('0 of 4 done · next 01');

    const ticket = `${STORY}/ACME-101/tickets/01-calculate-late-fee.md`;
    await disk.writeText(ticket, `${(await disk.readText(ticket)) ?? ''}\n**Done:** 2026-11-21, ACME-101: calculate the late fee\n`);
    expect(host.fireWatchers('changed', ticket, 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(QUIET_TIME_MS);

    expect((await planRow())?.description).toBe('1 of 4 done · next 02');
  });

  it('gives the row Plan of ACME-101 the title of its next, 01, for the tooltip, and no address, so the icon stays checklist with no decoration of the file', async () => {
    await open();
    expect(await planRow()).toMatchObject({ tooltip: '01: Calculate the late fee of an overdue invoice', resource: '', icon: 'checklist' });
  });

  it('asks vscode.open for the 01 of ACME-101, in the active column and as a preview, with no selection, when its row Plan is clicked', async () => {
    await open();
    expect(await clickPlan()).toEqual([{ target: vscode.Uri.file(`${STORY}/ACME-101/tickets/01-calculate-late-fee.md`).toString(), options: ACTIVE_PREVIEW }]);
  });

  it('asks vscode.open for the first plan ticket not done when the plan is blocked: the 02 of ACME-102, once its 01 is done', async () => {
    const disk = createExampleDisk('/workspace');
    await markDone(disk, `${STORY}/ACME-102/tickets/01-late-fee-row.md`);
    await open(disk);
    expect((await planRow('102 web-app'))?.description).toBe('1 of 2 done · blocked');
    expect(await clickPlan('102 web-app')).toEqual([{ target: vscode.Uri.file(`${STORY}/ACME-102/tickets/02-read-late-fee-from-api.md`).toString(), options: ACTIVE_PREVIEW }]);
  });

  it('moves the row Plan of ACME-102 from 1 of 2 done · blocked to 1 of 2 done · next 02 when the 02 of ACME-101, which it waits for, gets the done line, with no command', async () => {
    const disk = createExampleDisk('/workspace');
    await markDone(disk, `${STORY}/ACME-102/tickets/01-late-fee-row.md`);
    await open(disk);
    expect(await planRow('102 web-app')).toMatchObject({
      description: '1 of 2 done · blocked',
      tooltip: '02: Read the late fee from the invoice resource\n**Blocked by:** `../ACME-101/tickets/02-expose-late-fee-in-api.md`',
    });

    const ticket = `${STORY}/ACME-101/tickets/02-expose-late-fee-in-api.md`;
    await markDone(disk, ticket);
    expect(host.fireWatchers('changed', ticket, 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(QUIET_TIME_MS);

    expect(await planRow('102 web-app')).toMatchObject({
      description: '1 of 2 done · next 02',
      tooltip: '02: Read the late fee from the invoice resource\ndone means staged, not published',
    });
  });

  it('asks vscode.open for the last plan ticket when the whole plan is done: the 03 of ACME-201', async () => {
    const disk = createExampleDisk('/workspace');
    const plan = '/workspace/z-tickets/ACME-200/ACME-201/tickets';
    await markDone(disk, `${plan}/02-keep-filter-in-url.md`, `${plan}/03-empty-state.md`);
    await open(disk);
    expect((await planRow('201 web-app'))?.description).toBe('3 of 3 done');
    expect(await clickPlan('201 web-app')).toEqual([{ target: vscode.Uri.file(`${plan}/03-empty-state.md`).toString(), options: ACTIVE_PREVIEW }]);
  });

  /** Reads the Stories folder again, as the window coming back to focus does, and waits for it. */
  async function readAgain(): Promise<void> {
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
  }

  it('counts a plan ticket that cannot be read as not done and blocked, shows only its file name, and writes the file and the first line of the error to the output channel at each reading, with no notice', async () => {
    const example = createExampleDisk('/workspace');
    const failing = `${STORY}/ACME-101/tickets/01-calculate-late-fee.md`;
    await open({ ...example, tryReadText: (path) => (path === failing ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : example.tryReadText(path)) });

    expect(await planRow()).toMatchObject({ description: '0 of 4 done · blocked', tooltip: '01-calculate-late-fee.md' });
    const line = `${failing}: EACCES: permission denied`;
    expect(host.outputLines('Ticketree')).toEqual([line]);

    await readAgain();
    expect(host.outputLines('Ticketree')).toEqual([line, line]);
    expect(host.messages).toEqual([]);
  });

  it('blocks the 02 of ACME-102 when the file of ACME-101 it waits for cannot be read, and writes that file and the first line of the error to the output channel', async () => {
    const example = createExampleDisk('/workspace');
    await markDone(example, `${STORY}/ACME-102/tickets/01-late-fee-row.md`);
    const waiting = `${STORY}/ACME-102/tickets/02-read-late-fee-from-api.md`;
    const text = (await example.readText(waiting)) ?? '';
    await example.writeText(waiting, text.replace('../ACME-101/tickets/02-expose-late-fee-in-api.md', '../ACME-101/review.md'));
    const failing = `${STORY}/ACME-101/review.md`;
    await example.writeText(failing, '');
    await open({ ...example, tryReadText: (path) => (path === failing ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : example.tryReadText(path)) });

    expect((await planRow('102 web-app'))?.description).toBe('1 of 2 done · blocked');
    expect(host.outputLines('Ticketree')).toEqual([`${failing}: EACCES: permission denied`]);
    expect(host.messages).toEqual([]);
  });

  it('leaves ACME-102 with no row Plan and only its short key when its plan folder cannot be listed, keeps the tree, and writes the folder and the first line of the error to the output channel at each reading, with no notice', async () => {
    const example = createExampleDisk('/workspace');
    const failing = `${STORY}/ACME-102/tickets`;
    await open({ ...example, list: (path) => (path === failing ? Promise.reject(new Error(`EACCES: permission denied, scandir '${failing}'\n    at readdir`)) : example.list(path)) });

    expect(await subtask('102')).toMatchObject({ collapsible: 'none', children: [] });
    expect((await planRow())?.description).toBe('0 of 4 done · next 01');
    expect((await planRow('201 web-app'))?.description).toBe('1 of 3 done · next 02');
    const line = `${failing}: EACCES: permission denied, scandir '${failing}'`;
    expect(host.outputLines('Ticketree')).toEqual([line]);

    await readAgain();
    expect(host.outputLines('Ticketree')).toEqual([line, line]);
    expect(host.messages).toEqual([]);
  });

  describe('when a setting of the plan changes', () => {
    const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201';

    /** Changes a setting of the plan as the user does in the settings, which fires the change of the configuration, with no quiet time and no focus. */
    async function changePlanSetting(name: string, value: string): Promise<void> {
      await vscode.workspace.getConfiguration('ticketree').update(`plan.${name}`, value);
    }

    it('moves ACME-201 from 1 of 3 done · next 02 to 0 of 3 done · next 01 at once when the done marker becomes **Completed:**', async () => {
      await open();
      expect((await planRow('201 web-app'))?.description).toBe('1 of 3 done · next 02');
      await changePlanSetting('doneMarker', '**Completed:**');
      expect((await planRow('201 web-app'))?.description).toBe('0 of 3 done · next 01');
    });

    it('moves ACME-102 from blocked to next 02 at once when the blocked-by marker becomes one its plan tickets do not write', async () => {
      const disk = createExampleDisk('/workspace');
      await markDone(disk, `${STORY}/ACME-102/tickets/01-late-fee-row.md`);
      await open(disk);
      expect((await planRow('102 web-app'))?.description).toBe('1 of 2 done · blocked');
      await changePlanSetting('blockedByMarker', 'Waits for:');
      expect((await planRow('102 web-app'))?.description).toBe('1 of 2 done · next 02');
    });

    it('takes the repo out of the label of ACME-102, with no worktree, at once when the repo marker becomes one its plan tickets do not write', async () => {
      await open();
      expect(await subtask('102 web-app')).toBeDefined();
      await changePlanSetting('repoMarker', 'Repository:');
      expect(await subtask('102')).toBeDefined();
    });

    it('reads the plan of ACME-201 from the new plan folder at once when the plan folder changes', async () => {
      const disk = createExampleDisk('/workspace');
      await disk.writeText(`${ACME_201}/plan/01-first.md`, '# 01: First\n');
      await open(disk);
      await changePlanSetting('folder', 'plan');
      expect((await planRow('201 web-app'))?.description).toBe('0 of 1 done · next 01');
    });

    it('reads the tree again for a plan ticket saved in the new plan folder, and not for one saved in the old, once the plan folder changed', async () => {
      const disk = createExampleDisk('/workspace');
      const first = `${ACME_201}/plan/01-first.md`;
      await disk.writeText(first, '# 01: First\n');
      await open(disk);
      await changePlanSetting('folder', 'plan');
      expect((await planRow('201 web-app'))?.description).toBe('0 of 1 done · next 01');

      // The plan ticket of the new folder gets the done line with no word from the watcher: only a reading of the tree shows it.
      await markDone(disk, first);
      const old = `${ACME_201}/tickets/02-keep-filter-in-url.md`;
      await markDone(disk, old);
      expect(host.fireWatchers('changed', old, 'z-tickets')).toBe(1);
      await vi.advanceTimersByTimeAsync(QUIET_TIME_MS);
      expect((await planRow('201 web-app'))?.description).toBe('0 of 1 done · next 01');

      expect(host.fireWatchers('changed', first, 'z-tickets')).toBe(1);
      await vi.advanceTimersByTimeAsync(QUIET_TIME_MS);
      expect((await planRow('201 web-app'))?.description).toBe('1 of 1 done');
    });
  });
});
