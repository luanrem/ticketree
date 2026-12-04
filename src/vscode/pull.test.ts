import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { GitPort } from '../core/ports.ts';
import { PULL } from '../core/pull.ts';
import type { Row } from '../core/row.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';

async function rowOf(label: string): Promise<Row> {
  const walk = async (parent: Row | undefined): Promise<Row | undefined> => {
    for (const row of (await host.view(VIEW)?.provider.getChildren(parent)) ?? []) {
      if ((row as Row).label === label) return row as Row;
      const inside = await walk(row as Row);
      if (inside) return inside;
    }
    return undefined;
  };
  const found = await walk(undefined);
  if (!found) throw new Error(`no row ${label}`);
  return found;
}

/** Acts as the user pressing the button Pull of the row: the command of the button, with the row as the only argument. */
async function pressPull(label: string): Promise<void> {
  await vscode.commands.executeCommand(PULL.command, await rowOf(label));
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** A git that tells which worktrees were pulled, which were fetched and which were read, and gives everything else to `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; pulled: string[]; fetched: string[]; read: string[] } {
  const pulled: string[] = [];
  const fetched: string[] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    pull: (folder) => (pulled.push(folder), inner.pull(folder)),
    fetch: (folder) => (fetched.push(folder), inner.fetch(folder)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, pulled, fetched, read };
}

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(git: GitPort = createExampleGit('/workspace')): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

describe('the button Pull, with the example data', () => {
  it('gives the Sub-task ACME-202, which is ⇣4 from remote, the button Pull with the icon repo-pull, and gives ACME-101 and ACME-201, which have no ⇣, none', async () => {
    await open();
    expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask.behindRemote', description: '⇣4 from remote' });
    expect((await buttonsOf('202 shared-types'))[0]).toEqual([PULL.command, 'Pull', 'repo-pull']);
    for (const label of ['101 billing-api', '201 web-app']) {
      expect((await buttonsOf(label)).map(([command]) => command), label).not.toContain(PULL.command);
    }
  });

  it('puts the button Sync this repo after Pull on ACME-202, gives ACME-101 only Sync this repo, and gives the Sub-task with no worktree no button', async () => {
    await open();
    expect(await buttonsOf('202 shared-types')).toEqual([
      [PULL.command, 'Pull', 'repo-pull'],
      [SYNC_SUBTASK.command, 'Sync this repo', 'sync'],
    ]);
    expect(await buttonsOf('101 billing-api')).toEqual([[SYNC_SUBTASK.command, 'Sync this repo', 'sync']]);
    expect(await buttonsOf('102 web-app')).toEqual([]);
  });

  it('puts the button Pull on no other kind of row than the Sub-tasks that are behind their remote branch', async () => {
    await open();
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    const withButton = walk((await readView(VIEW, manifest)).rows).filter((row) => row.actions.some(({ command }) => command === PULL.command));
    expect(withButton.map((row) => [row.contextValue, row.label])).toEqual([['subtask.behindRemote', '202 shared-types']]);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await open();
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(PULL.command);
  });

  it('keeps the button Pull on the row of ACME-202 when its repo has no access: ⇣4 from remote no access', async () => {
    const failing = spyOn(createExampleGit('/workspace'), { fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) });
    await open(failing.git);
    await vscode.commands.executeCommand(SYNC_SUBTASK.command, await rowOf('202 shared-types'));
    expect(await snapshot('202 shared-types')).toMatchObject({ description: '⇣4 from remote no access', labelColor: 'list.errorForeground' });
    expect((await buttonsOf('202 shared-types')).map(([command]) => command)).toEqual([PULL.command, SYNC_SUBTASK.command]);
  });

  it('pulls the worktree of the row, and only it, reads that worktree again, and the row is level with its remote branch: no ⇣, no Pull button, only Sync this repo', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await pressPull('202 shared-types');
    expect(spy.pulled).toEqual([ACME_202]);
    expect(spy.read).toEqual([ACME_202]);
    expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask', description: '', labelColor: '' });
    expect(await buttonsOf('202 shared-types')).toEqual([[SYNC_SUBTASK.command, 'Sync this repo', 'sync']]);
  });

  it('does not fetch', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await pressPull('202 shared-types');
    expect(spy.fetched).toEqual([]);
  });

  it('asks for no confirmation, and shows no message at all, not even of information, when it works', async () => {
    await open();
    await pressPull('202 shared-types');
    expect(host.messages).toEqual([]);
  });

  it('reads the worktree again and shows no message when git refuses: the refusal has its own notice in the next ticket', async () => {
    const spy = spyOn(createExampleGit('/workspace'), { pull: () => Promise.resolve({ kind: 'failed', detail: 'fatal: Not possible to fast-forward, aborting.', output: 'fatal: Not possible to fast-forward, aborting.' }) });
    await open(spy.git);
    spy.read.length = 0;
    await pressPull('202 shared-types');
    expect(spy.read).toEqual([ACME_202]);
    expect(host.messages).toEqual([]);
    expect(await snapshot('202 shared-types')).toMatchObject({ contextValue: 'subtask.behindRemote', description: '⇣4 from remote' });
  });

  it('pulls at once, without waiting for a Sync that is stopped in the middle of its fetch', async () => {
    let stopped: () => void = () => undefined;
    const fetching = new Promise<void>((resolve) => (stopped = resolve));
    const spy = spyOn(createExampleGit('/workspace'), { fetch: () => (stopped(), new Promise(() => undefined)) });
    await open(spy.git);
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await rowOf('202 shared-types'));
    await fetching;
    await pressPull('202 shared-types');
    expect(spy.pulled).toEqual([ACME_202]);
    expect(await snapshot('202 shared-types')).toMatchObject({ description: '' });
  });

  it('does nothing for a button pressed with a row that has nothing to pull, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await vscode.commands.executeCommand(PULL.command);
    await vscode.commands.executeCommand(PULL.command, await rowOf('101 billing-api'));
    await vscode.commands.executeCommand(PULL.command, await rowOf('102 web-app'));
    await vscode.commands.executeCommand(PULL.command, await rowOf('200 Invoice list filters'));
    expect(spy.pulled).toEqual([]);
    expect(spy.read).toEqual([]);
    expect(host.messages).toEqual([]);
  });
});
