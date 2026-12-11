import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { QUIET_TIME_MS } from './quiet.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const STORY = '/workspace/z-tickets/ACME-100';

/** Turns the extension on over the example workspace, on this disk, and waits for the first reading of the worktrees. */
async function open(disk: DiskPort = createExampleDisk('/workspace')): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  await start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), clock: createManualClock() }).statusesRead();
}

async function subtask(label: string): Promise<RowSnapshot | undefined> {
  return findRow((await readView(VIEW, manifest)).rows, label);
}

async function planRow(label = '101 billing-api'): Promise<RowSnapshot | undefined> {
  return (await subtask(label))?.children.find((row) => row.contextValue === 'plan');
}

describe('the row Plan of a Sub-task', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('delivers the row Plan of ACME-101, checklist, 0 of 4 done · next 01, right after the branch and before every changed file, with no children and no button', async () => {
    await open();
    expect((await subtask('101 billing-api'))?.children.map((row) => [row.contextValue, row.label])).toEqual([
      ['branch', 'ACME-101-late-fee'],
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
});
