import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const STORY = '/workspace/z-tickets/ACME-100';

/** Turns the extension on over the example workspace, on this disk. */
function open(disk: DiskPort = createExampleDisk('/workspace')): void {
  host.setWorkspaceFolders(['/workspace']);
  start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), clock: createManualClock() });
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

  it('leaves out a folder of the notes that cannot be listed, shows the other notes, and writes the folder and the first line of the error to the output channel at each reading, with no notice', async () => {
    const example = createExampleDisk('/workspace');
    const failing = `${STORY}/docs`;
    open({ ...example, list: (path) => (path === failing ? Promise.reject(new Error(`EACCES: permission denied, scandir '${failing}'\n    at readdir`)) : example.list(path)) });

    const notes = await notesRow();
    expect(notes?.description).toBe('spec.md · 1 more');
    expect(notes?.children.map((row) => row.label)).toEqual(['spec.md', 'notes-kickoff.md']);
    const line = `${failing}: EACCES: permission denied, scandir '${failing}'`;
    expect(host.outputLines('Ticketree')).toEqual([line]);

    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(host.outputLines('Ticketree')).toEqual([line, line]);
    expect(host.messages).toEqual([]);
  });
});
