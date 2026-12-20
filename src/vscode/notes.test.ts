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

/** Turns the extension on over the example workspace, on this disk. */
function open(disk: DiskPort = createExampleDisk('/workspace')): void {
  host.setWorkspaceFolders(['/workspace']);
  start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
}

async function notesRow(story = '100 Late fees on invoices'): Promise<RowSnapshot | undefined> {
  return findRow((await readView(VIEW, manifest)).rows, story)?.children.find((row) => row.contextValue === 'notes');
}

/** What each `vscode.open` asked so far: the address and the options. */
function opened(): { target: string; options: unknown }[] {
  return host.executedCommands.filter((asked) => asked.command === 'vscode.open').map(({ args }) => ({ target: (args[0] as vscode.Uri).toString(), options: args[1] }));
}

describe('the row Notes of a Story and its notes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('delivers the row Notes of ACME-100 closed, with the icon note, spec.md · 2 more, no tooltip and no button, and its notes in order', async () => {
    open();
    const notes = await notesRow();
    expect(notes).toMatchObject({ label: 'Notes', description: 'spec.md · 2 more', icon: 'note', iconColor: '', tooltip: '', actions: [], command: '' });
    // The view as it first draws, with no row opened by hand.
    const drawn = (await collectWorkbench(manifest)).containers[0]?.views[1]?.rows ?? [];
    expect(findRow(drawn, 'Notes')?.collapsible).toBe('collapsed');
    expect(notes?.children.map((row) => [row.contextValue, row.label])).toEqual([
      ['noteFile', 'spec.md'],
      ['noteFile', 'docs/adr/0001-round-late-fees-per-invoice.md'],
      ['noteFile', 'notes-kickoff.md'],
    ]);
  });

  it('delivers ACME-200 with Notes spec.md and ACME-300 with no row Notes', async () => {
    open();
    expect((await notesRow('200 Invoice list filters'))?.description).toBe('spec.md');
    expect(await notesRow('300 Export invoices to CSV')).toBeUndefined();
  });

  it('gives a note the address of its file, so the icon comes from the theme, and no button, description or tooltip of its own', async () => {
    open();
    const note = (await notesRow())?.children[1];
    expect(note).toMatchObject({
      resource: vscode.Uri.file(`${STORY}/docs/adr/0001-round-late-fees-per-invoice.md`).toString(),
      icon: 'file',
      description: '',
      tooltip: '',
      actions: [],
      collapsible: 'none',
    });
  });

  it('asks vscode.open for the file of the note, in the active column and as a preview, with no selection, when the note is clicked', async () => {
    open();
    const note = (await notesRow())?.children[1];
    await vscode.commands.executeCommand(note?.command ?? '', ...(note?.commandArguments ?? []));
    expect(opened()).toEqual([
      { target: vscode.Uri.file(`${STORY}/docs/adr/0001-round-late-fees-per-invoice.md`).toString(), options: { viewColumn: vscode.ViewColumn.Active, preview: true } },
    ]);
  });

  it('reads the tree again after the quiet time when a note is created in a subfolder of the Story, and shows it in Notes', async () => {
    const disk = createExampleDisk('/workspace');
    open(disk);
    expect((await notesRow())?.description).toBe('spec.md · 2 more');

    await disk.writeText(`${STORY}/docs/adr/0002-x.md`, '# Second decision\n');
    expect(host.fireWatchers('created', `${STORY}/docs/adr/0002-x.md`, 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(QUIET_TIME_MS - 1);
    expect((await notesRow())?.description).toBe('spec.md · 2 more');
    await vi.advanceTimersByTimeAsync(1);

    const notes = await notesRow();
    expect(notes?.description).toBe('spec.md · 3 more');
    expect(notes?.children.map((row) => row.label)).toContain('docs/adr/0002-x.md');
  });

  it('does not read the tree again when a file is saved inside a worktree', async () => {
    open();
    await notesRow();
    const read = vi.fn();
    host.view(VIEW)?.provider.onDidChangeTreeData?.(read);

    expect(host.fireWatchers('changed', `${STORY}/ACME-101/billing-api/src/late-fee.ts`, 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(read).not.toHaveBeenCalled();
  });

  it('does not read the tree again when a file is created deep in OPS-7, a folder named as an issue in Other folders, and reads it again for a note deep in ACME-100', async () => {
    const disk = createExampleDisk('/workspace');
    open(disk);
    await notesRow();
    const read = vi.fn();
    host.view(VIEW)?.provider.onDidChangeTreeData?.(read);

    await disk.writeText('/workspace/z-tickets/OPS-7/docs/notes.md', '# Notes\n');
    expect(host.fireWatchers('created', '/workspace/z-tickets/OPS-7/docs/notes.md', 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(read).not.toHaveBeenCalled();

    await disk.writeText(`${STORY}/docs/adr/0002-x.md`, '# Second decision\n');
    expect(host.fireWatchers('created', `${STORY}/docs/adr/0002-x.md`, 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(QUIET_TIME_MS);
    expect((await notesRow())?.description).toBe('spec.md · 3 more');
  });

  it('keeps the Stories the watcher counts after a reading of the Stories folder that failed: a note deep in ACME-100 still reads the tree again', async () => {
    const example = createExampleDisk('/workspace');
    let failing = false;
    open({ ...example, list: (path) => (failing && path === '/workspace/z-tickets' ? Promise.reject(new Error('EACCES: permission denied')) : example.list(path)) });
    await notesRow();

    failing = true;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(host.outputLines('Ticketree')).toEqual(['Could not read z-tickets: EACCES: permission denied']);

    failing = false;
    await example.writeText(`${STORY}/docs/adr/0002-x.md`, '# Second decision\n');
    expect(host.fireWatchers('created', `${STORY}/docs/adr/0002-x.md`, 'z-tickets')).toBe(1);
    await vi.advanceTimersByTimeAsync(QUIET_TIME_MS);
    expect((await notesRow())?.description).toBe('spec.md · 3 more');
  });

  it('leaves out a folder of the notes that cannot be listed, shows the other notes, and writes the folder and the first line of the error to the output channel at each reading, with no notice', async () => {
    const example = createExampleDisk('/workspace');
    const failing = `${STORY}/docs`;
    open({ ...example, list: (path) => (path === failing ? Promise.reject(new Error(`EACCES: permission denied, scandir '${failing}'\n    at readdir`)) : example.list(path)) });

    const notes = await notesRow();
    expect(notes?.description).toBe('spec.md · 1 more');
    expect(notes?.children.map((row) => row.label)).toEqual(['spec.md', 'notes-kickoff.md']);
    const line = `${failing}: EACCES: permission denied, scandir '${failing}'`;
    expect(host.outputLines('Ticketree')).toEqual([line]);

    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(host.outputLines('Ticketree')).toEqual([line, line]);
    expect(host.messages).toEqual([]);
  });
});
