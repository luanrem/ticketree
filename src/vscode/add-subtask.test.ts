import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const STORIES = '/workspace/z-tickets';
const STORY_100 = '100 Late fees on invoices';
const STORY_300 = '300 Export invoices to CSV';

/** The failures a disk of the tests gives from the moment they are set: creating a folder, listing a folder. */
interface Failures {
  create?: Error;
  list?: { path: string; error: Error };
}

/** A disk over the example workspace and these files, which the extension changes while it runs: the folders it creates land in the record. */
function liveDisk(files: Record<string, string>, failures: Failures = {}): DiskPort {
  const now = (): DiskPort => createExampleDisk('/workspace', files);
  return {
    list: (path) => (path === failures.list?.path ? Promise.reject(failures.list.error) : now().list(path)),
    isDirectory: (path) => now().isDirectory(path),
    readText: (path) => now().readText(path),
    tryReadText: (path) => now().tryReadText(path),
    tryReadBytes: (path) => now().tryReadBytes(path),
    writeText: (path, text) => {
      files[path] = text;
      return Promise.resolve();
    },
    createFolder: (path, options) => {
      if (failures.create) return Promise.reject(failures.create);
      // A path that ends with `/` is an empty folder.
      return now()
        .createFolder(path, options)
        .then(() => {
          files[`${path}/`] = '';
        });
    },
  };
}

function open(disk: DiskPort): void {
  host.setWorkspaceFolders(['/workspace']);
  start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), clock: createManualClock() });
}

/** Acts as the click on the button Add existing Sub-task… of the row of the Story with this label, with the answers typed in its box, and waits for the command to end. */
async function addSubtask(storyLabel: string, ...answers: (string | undefined)[]): Promise<void> {
  const story = await treeRow(VIEW, storyLabel);
  host.answerInputBoxes(...answers);
  await vscode.commands.executeCommand('ticketree.addExistingSubtask', story);
}

async function rows(): Promise<RowSnapshot[]> {
  return (await readView(VIEW, manifest)).rows;
}

/** The label and the description of each Sub-task row of the Story with this label. */
async function subtasksOf(storyLabel: string): Promise<string[][]> {
  return (findRow(await rows(), storyLabel)?.children ?? []).filter((row) => row.contextValue.startsWith('subtask')).map((row) => [row.label, row.description]);
}

/** The issue file of a Sub-task ACME-302 whose parent is ACME-100: in the folder of ACME-300 it is a hidden folder. */
const HIDDEN_302 = ['**Key:** ACME-302', '**Type:** Sub-task', '**Parent:** ACME-100', '**Summary:** Elsewhere', ''].join('\n');

describe('Add existing Sub-task…, by the key, with the example data', () => {
  let files: Record<string, string>;

  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    files = {};
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('criterion 1: gives the row of the Story 300 the button add, Add existing Sub-task…, after sync, Sync this Story', async () => {
    open(liveDisk(files));
    expect(findRow(await rows(), STORY_300)?.actions.map(({ command, title, icon }) => [command, title, icon])).toEqual([
      ['ticketree.syncStory', 'Sync this Story', 'sync'],
      ['ticketree.addExistingSubtask', 'Add existing Sub-task…', 'add'],
    ]);
  });

  it('criteria 2 and 3: opens a box titled Add existing Sub-task to 300, with the prompt Sub-task key or pull request URL, empty, with no placeholder and no message', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, undefined);
    expect(host.inputBoxes).toEqual([
      { title: 'Add existing Sub-task to 300', prompt: 'Sub-task key or pull request URL', placeHolder: undefined, value: '', rejected: [], answer: undefined, open: false },
    ]);
  });

  it('criterion 6: shows the Sub-tasks 301 and 302 in the Story 300, the new one 302 with no worktree and the icon repo in disabledForeground, after ACME-302, with no notice', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, 'ACME-302');
    expect(await subtasksOf(STORY_300)).toEqual([
      ['301', 'no worktree'],
      ['302', 'no worktree'],
    ]);
    expect(findRow(await rows(), '302')).toMatchObject({ icon: 'repo', iconColor: 'disabledForeground', contextValue: 'subtask.noWorktree' });
    expect(host.messages).toEqual([]);
  });

  it('criterion 6: reveals the row 302 with selection and focus, which opens the Story 300', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, 'ACME-302');
    expect(host.view(VIEW)?.revealed).toEqual([{ element: await treeRow(VIEW, '302'), options: { select: true, focus: true } }]);
  });

  it('criterion 7: creates the folder ACME-302, empty, in the folder of ACME-300, for acme-302 typed with spaces around it', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, ' acme-302 ');
    expect(Object.keys(files).filter((path) => !path.includes('/.ticketree/'))).toEqual([`${STORIES}/ACME-300/ACME-302/`]);
  });

  it('criterion 8: creates the folder OPS-302 in the folder of ACME-300, a key of another project', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, 'OPS-302');
    expect(Object.keys(files).filter((path) => !path.includes('/.ticketree/'))).toEqual([`${STORIES}/ACME-300/OPS-302/`]);
  });

  it.each([
    ['Esc', undefined],
    ['the empty box confirmed', ''],
    ['a box of only spaces confirmed', '   '],
  ])('criteria 3 and 4: leaves the Stories folder and the state folder as they were, and reveals nothing, with %s', async (_what, answer) => {
    open(liveDisk(files));
    await rows();
    const before = { ...files };
    await addSubtask(STORY_300, answer);
    expect(host.inputBoxes[0]?.rejected).toEqual([]);
    expect(files).toEqual(before);
    expect(await subtasksOf(STORY_300)).toEqual([['301', 'no worktree']]);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('criterion 9: keeps a text that is no key in the box with Type an issue key or a pull request URL., and the box does not close on it', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, 'ACME 302', 'ACME-302');
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'ACME 302', message: 'Type an issue key or a pull request URL.' }]);
    expect(Object.keys(files)).toContain(`${STORIES}/ACME-300/ACME-302/`);
  });

  it('leaves the box open and creates nothing while only a refused text was typed', async () => {
    open(liveDisk(files));
    await rows();
    const before = { ...files };
    host.answerInputBoxes('ACME-101');
    void vscode.commands.executeCommand('ticketree.addExistingSubtask', await treeRow(VIEW, STORY_100));
    await vi.advanceTimersByTimeAsync(0);
    expect(host.inputBoxes.map((box) => [box.open, box.rejected])).toEqual([[true, [{ value: 'ACME-101', message: 'ACME-101 is already in this Story.' }]]]);
    expect(files).toEqual(before);
  });

  it('criterion 27: warns Could not create the folder of ACME-302. with Show output, writes the path and the first line of the error to the output channel, and the tree stays as it was', async () => {
    open(liveDisk(files, { create: new Error("EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-300/ACME-302'\nmore detail") }));
    await rows();
    await addSubtask(STORY_300, 'ACME-302');
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Could not create the folder of ACME-302.', ['Show output']]]);
    expect(host.outputLines('Ticketree')).toEqual(["/workspace/z-tickets/ACME-300/ACME-302: EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-300/ACME-302'"]);
    expect(await subtasksOf(STORY_300)).toEqual([['301', 'no worktree']]);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('does nothing with no row: no box opens', async () => {
    open(liveDisk(files));
    await vscode.commands.executeCommand('ticketree.addExistingSubtask');
    expect(host.inputBoxes).toEqual([]);
  });
});

describe('Add existing Sub-task…, refusing a key that is taken', () => {
  let files: Record<string, string>;

  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    files = {};
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['ACME-101', STORY_100, {}, 'ACME-101 is already in this Story.'],
    ['ACME-201', STORY_100, {}, 'ACME-201 is already in Story 200.'],
    ['ACME-100', STORY_100, {}, 'ACME-100 is the Story itself.'],
    ['ACME-200', STORY_100, {}, 'ACME-200 is a Story.'],
    ['OPS-7', STORY_100, {}, 'OPS-7 already exists in Other folders.'],
    ['ACME-302', STORY_300, { [`${STORIES}/ACME-300/ACME-302/ticket.md`]: HIDDEN_302 }, 'ACME-302 already has a folder in this Story.'],
  ])('criteria 10 and 11: keeps %s in the box of %s with a message, and the Stories folder and the state folder stay as they were', async (text, story, more: Record<string, string>, message) => {
    Object.assign(files, more);
    open(liveDisk(files));
    await rows();
    const before = { ...files };
    await addSubtask(story, text, undefined);
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: text, message }]);
    expect(files).toEqual(before);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('writes the path of the folder of the Story and the first line of the error to the output channel, opens the box and refuses ACME-101 by the last reading, when the folder of the Story cannot be listed', async () => {
    const failures: Failures = {};
    open(liveDisk(files, failures));
    await rows();
    failures.list = { path: `${STORIES}/ACME-100`, error: new Error("EACCES: permission denied, scandir '/workspace/z-tickets/ACME-100'\nmore detail") };
    await addSubtask(STORY_100, 'ACME-101', undefined);
    expect(host.outputLines('Ticketree')).toEqual(["/workspace/z-tickets/ACME-100: EACCES: permission denied, scandir '/workspace/z-tickets/ACME-100'"]);
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'ACME-101', message: 'ACME-101 is already in this Story.' }]);
  });
});

describe('the repo saved for a Sub-task, read from pr-branches.json', () => {
  const FILE = `${STORIES}/.ticketree/pr-branches.json`;
  const STORY_200 = '200 Invoice list filters';
  const SAVED_201 = '{"version":1,"subtasks":{"ACME-201":{"repo":"web-app","branch":"ACME-201-invoice-filters"}}}';
  let files: Record<string, string>;

  /** The Story 200 with the folder of ACME-201 empty: no worktree and no plan, so nothing but the saved file names its repo. */
  function openStory200(): void {
    host.setWorkspaceFolders(['/workspace']);
    const disk = (): DiskPort => createMemoryDisk(files);
    const live: DiskPort = { ...disk(), list: (path) => disk().list(path), readText: (path) => disk().readText(path), tryReadText: (path) => disk().tryReadText(path) };
    start(host.createContext(), { disk: live, git: fetchedAt(createMemoryGit({})), gh: createExampleGh(), clock: createManualClock() });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    files = { [`${STORIES}/ACME-200/ticket.md`]: '**Type:** Story\n**Summary:** Invoice list filters\n', [`${STORIES}/ACME-200/ACME-201/`]: '' };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('criterion 12: shows the row 201 web-app, no worktree, with the repo saved in the state folder', async () => {
    files[FILE] = SAVED_201;
    openStory200();
    expect(await subtasksOf(STORY_200)).toEqual([['201 web-app', 'no worktree']]);
    expect(host.messages).toEqual([]);
  });

  it('shows the row 201 with no repo and no notice with no file', async () => {
    openStory200();
    expect(await subtasksOf(STORY_200)).toEqual([['201', 'no worktree']]);
    expect(host.messages).toEqual([]);
  });

  it('criterion 14: warns Could not read the saved repos and branches. with Show output, writes the path of the file and the first line of the error to the output channel, shows the row as with no file and leaves the file as it was', async () => {
    files[FILE] = '{"version":2,"subtasks":{}}';
    openStory200();
    expect(await subtasksOf(STORY_200)).toEqual([['201', 'no worktree']]);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
      ['error', 'Could not read the saved repos and branches.', ['Show output'], false],
    ]);
    expect(host.outputLines('Ticketree')).toEqual([`${FILE}: unknown version 2`]);
    expect(files[FILE]).toBe('{"version":2,"subtasks":{}}');
  });

  it('criterion 14: warns once per reading of the tree while the failure lasts, and shows the saved repo once the file reads again', async () => {
    files[FILE] = '{ nope';
    openStory200();
    await rows();
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    await rows();
    expect(host.messages.map((message) => message.text)).toEqual(['Could not read the saved repos and branches.', 'Could not read the saved repos and branches.']);

    files[FILE] = SAVED_201;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await subtasksOf(STORY_200)).toEqual([['201 web-app', 'no worktree']]);
    expect(host.messages).toHaveLength(2);
  });
});
