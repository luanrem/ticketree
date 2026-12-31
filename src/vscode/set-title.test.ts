import * as vscode from 'vscode';
import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, treeRow } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { askDecorations } from '../../sim/vscode/decorations.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const WHERE_AM_I = 'ticketree.whereAmI';
const ROOT = '/workspace';
const FILE = `${ROOT}/z-tickets/.ticketree/titles.json`;
/** An empty folder is a path that ends with `/`. */
const STORY_400 = `${ROOT}/z-tickets/ACME-400/`;
const ACME_101 = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
const SET_TITLE = 'ticketree.setTitle';

/** A disk over the example workspace and these files, which the test changes while the extension runs. A write to the file of the titles fails when `writeError` is given. */
function liveDisk(files: Record<string, string>, writeError?: Error): DiskPort {
  const now = (): DiskPort => createExampleDisk(ROOT, files);
  return {
    list: (path) => now().list(path),
    isDirectory: (path) => now().isDirectory(path),
    readText: (path) => now().readText(path),
    tryReadText: (path) => now().tryReadText(path),
    tryReadBytes: (path) => now().tryReadBytes(path),
    sizeOf: (path) => now().sizeOf(path),
    writeText: (path, text) => {
      // Only the file of the titles fails: the colors of the Stories are saved in the same folder.
      if (writeError && path === FILE) return Promise.reject(writeError);
      files[path] = text;
      return Promise.resolve();
    },
    createFolder: (path) => now().createFolder(path).then(() => {
      files[`${path}/`] = '';
    }),
  };
}

function open(files: Record<string, string> = {}, writeError?: Error, git: GitPort = createExampleGit(ROOT)): void {
  host.setWorkspaceFolders([ROOT]);
  start(host.createContext(), { disk: liveDisk(files, writeError), git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
}

/** Acts as the click on `Set title…` of the row with this label, and waits for the command to end. */
async function setTitle(label: string): Promise<void> {
  await vscode.commands.executeCommand(SET_TITLE, await treeRow(VIEW, label));
}

async function labels(): Promise<string[]> {
  return (await readView(VIEW, manifest)).rows.map((row) => row.label);
}

async function tooltipOf(label: string): Promise<string | undefined> {
  return findRow((await readView(VIEW, manifest)).rows, label)?.tooltip;
}

describe('Set title…', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('opens the box of the Story 400 with the title Set title of 400, the help text, no placeholder, no check and empty', async () => {
    open({ [STORY_400]: '' });
    host.answerInputBoxes(undefined);
    await setTitle('400');
    expect(host.inputBoxes).toEqual([
      { title: 'Set title of 400', prompt: 'Title shown for ACME-400. Empty removes it.', value: '', ignoreFocusOut: false, rejected: [], answer: undefined, open: false },
    ]);
  });

  it('saves Late fee rules, without the spaces around it, and the row of the Story 400 turns into 400 Late fee rules with the whole key and the title as its only tooltip line', async () => {
    const files: Record<string, string> = { [STORY_400]: '' };
    open(files);
    host.answerInputBoxes(' Late fee rules ');
    await setTitle('400');
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, titles: { 'ACME-400': 'Late fee rules' } });
    expect(await labels()).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', '400 Late fee rules', 'Other folders']);
    expect(await tooltipOf('400 Late fee rules')).toBe('ACME-400 Late fee rules');
  });

  it('opens the box of the Story 100 empty although the issue file has a Summary, and Fees turns its row into 100 Fees with the status line of the tooltip kept', async () => {
    open();
    host.answerInputBoxes('Fees');
    await setTitle('100 Late fees on invoices');
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Set title of 100', value: '' });
    expect((await labels())[0]).toBe('100 Fees');
    expect(await tooltipOf('100 Fees')).toBe('ACME-100 Fees\nIn Progress, as of 2026-11-20');
  });

  it('reopens the box with the typed title that is saved, and an empty answer removes it, so the row goes back to the Summary', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes('Fees', '');
    await setTitle('100 Late fees on invoices');
    await setTitle('100 Fees');
    expect(host.inputBoxes.map((box) => box.value)).toEqual(['', 'Fees']);
    expect((await labels())[0]).toBe('100 Late fees on invoices');
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, titles: {} });
  });

  it('removes the title with an answer of only spaces', async () => {
    const files: Record<string, string> = { [FILE]: '{"version":1,"titles":{"ACME-100":"Fees"}}' };
    open(files);
    host.answerInputBoxes('   ');
    await setTitle('100 Fees');
    expect((await labels())[0]).toBe('100 Late fees on invoices');
  });

  it('saves a title that is the same as the Summary', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes('Late fees on invoices');
    await setTitle('100 Late fees on invoices');
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, titles: { 'ACME-100': 'Late fees on invoices' } });
  });

  it('saves nothing with Esc, and creates neither the folder nor the file', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes(undefined);
    await setTitle('100 Late fees on invoices');
    expect(files[FILE]).toBeUndefined();
    expect((await labels())[0]).toBe('100 Late fees on invoices');
  });

  it('writes nothing to remove a title that the file does not have: a missing file is not created', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes('');
    await setTitle('100 Late fees on invoices');
    expect(Object.keys(files).filter((path) => path.includes('titles.json'))).toEqual([]);
  });

  it('keeps the titles of the other keys of the file, the one of a Story whose folder is gone too', async () => {
    const files: Record<string, string> = { [FILE]: '{"version":1,"titles":{"ACME-900":"Gone","ACME-200":"Filters"}}' };
    open(files);
    host.answerInputBoxes('Fees');
    await setTitle('100 Late fees on invoices');
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, titles: { 'ACME-900': 'Gone', 'ACME-200': 'Filters', 'ACME-100': 'Fees' } });
  });

  it('gives a Sub-task the title of its own key: the tooltip of 101 billing-api, and the label that does not change', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes('Late fee calculation');
    await setTitle('101 billing-api');
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Set title of 101', prompt: 'Title shown for ACME-101. Empty removes it.' });
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, titles: { 'ACME-101': 'Late fee calculation' } });
    expect((await tooltipOf('101 billing-api'))?.split('\n')[0]).toBe('ACME-101 Late fee calculation');
  });

  it('gives a Sub-task with no worktree, 102 web-app, the same box', async () => {
    open();
    host.answerInputBoxes(undefined);
    await setTitle('102 web-app');
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Set title of 102', prompt: 'Title shown for ACME-102. Empty removes it.' });
  });

  it('changes the tooltip of the tab badge, of the item of the status bar and of the copy in Where am I at once, with no reload of the window', async () => {
    const files: Record<string, string> = {};
    host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
    open(files);
    host.answerInputBoxes('Late fee calculation');
    await setTitle('101 billing-api');
    const decoration = (await askDecorations(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`))).find((found) => found);
    expect(decoration?.tooltip).toBe('ACME-101 Late fee calculation');
    await new Promise((resolve) => setTimeout(resolve, 0));
    const item = host.statusBarItems.find((found) => found.visible && found.alignment === StatusBarAlignment.Left);
    expect(item?.tooltip).toBe('ACME-101 Late fee calculation');
    const [active] = (await readView(WHERE_AM_I, manifest)).rows;
    expect(active?.children[0]).toMatchObject({ label: '101', tooltip: 'ACME-101 Late fee calculation' });
  });

  it('gives the row 101 web-app of a Sub-task with two repos the title of the whole Sub-task: the tooltip of 101 billing-api changes with it', async () => {
    const files: Record<string, string> = { [`${ROOT}/${EXTRA_WORKTREE_101.path}/${EXTRA_WORKTREE_101.file}`]: '' };
    open(files, undefined, createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));
    host.answerInputBoxes('Late fee calculation');
    await setTitle('101 web-app');
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Set title of 101', prompt: 'Title shown for ACME-101. Empty removes it.' });
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, titles: { 'ACME-101': 'Late fee calculation' } });
    expect((await tooltipOf('101 billing-api'))?.split('\n')[0]).toBe('ACME-101 Late fee calculation');
    expect((await tooltipOf('101 web-app'))?.split('\n')[0]).toBe('ACME-101 Late fee calculation');
  });

  it('does nothing with no row, and with a row that has no target', async () => {
    open();
    host.answerInputBoxes('Late fee rules');
    await vscode.commands.executeCommand(SET_TITLE);
    await vscode.commands.executeCommand(SET_TITLE, await treeRow(VIEW, 'Other folders'));
    expect(host.inputBoxes).toEqual([]);
  });

  describe('with a file that cannot be read', () => {
    it('repeats the read notice with Show output, opens no box, and leaves the file byte by byte as it was', async () => {
      const files: Record<string, string> = { [FILE]: '{ nope' };
      open(files);
      await readView(VIEW, manifest);
      host.answerInputBoxes('Late fee rules');
      await setTitle('100 Late fees on invoices');
      expect(host.inputBoxes).toEqual([]);
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([
        ['error', 'Could not read the titles.', ['Show output']],
        ['error', 'Could not read the titles.', ['Show output']],
      ]);
      expect(files[FILE]).toBe('{ nope');
    });
  });

  describe('when the write fails', () => {
    it('warns with Could not save the title. and Show output, writes the path and the first line of the error to the output channel, and the row stays as it was', async () => {
      const files: Record<string, string> = { [FILE]: '{"version":1,"titles":{"ACME-100":"Fees"}}' };
      open(files, new Error('EACCES: permission denied, open\nmore detail'));
      await readView(VIEW, manifest);
      host.answerInputBoxes('Other');
      await setTitle('100 Fees');
      expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([['error', 'Could not save the title.', ['Show output'], false]]);
      expect(host.outputLines('Ticketree')).toEqual([`${FILE}: EACCES: permission denied, open`]);
      expect((await labels())[0]).toBe('100 Fees');
    });
  });
});
