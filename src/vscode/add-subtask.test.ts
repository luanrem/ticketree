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
import { CLICK_OUTSIDE } from '../../sim/vscode/quick-pick.ts';
import type { DiskPort, GhPort, PrOfAddress, PrViewReading } from '../core/ports.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const STORIES = '/workspace/z-tickets';
const STORY_100 = '100 Late fees on invoices';
const STORY_300 = '300 Export invoices to CSV';
const URL_58 = 'https://github.example/acme/web-app/pull/58';

/** The failures a disk of the tests gives from the moment they are set: creating a folder, listing a folder. */
interface Failures {
  create?: Error;
  list?: { path: string; error: Error };
}

/** The disk of the example workspace with these files more. */
function exampleDisk(files: Record<string, string>): DiskPort {
  return createExampleDisk('/workspace', files);
}

/** A disk that this factory makes over these files at each call, which the extension changes while it runs: the folders it creates and the files it writes land in them. */
function liveDisk(files: Record<string, string>, failures: Failures = {}, diskOf: (files: Record<string, string>) => DiskPort = exampleDisk): DiskPort {
  const now = (): DiskPort => diskOf(files);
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
  start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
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

  it('criterion 1: gives the row of the Story 300 the button add, Add existing Sub-task…, after sync, Sync this Story, and before ellipsis, More…', async () => {
    open(liveDisk(files));
    expect(findRow(await rows(), STORY_300)?.actions.map(({ command, title, icon }) => [command, title, icon])).toEqual([
      ['ticketree.syncStory', 'Sync this Story', 'sync'],
      ['ticketree.addExistingSubtask', 'Add existing Sub-task…', 'add'],
      ['ticketree.storyMore', 'More…', 'ellipsis'],
    ]);
  });

  it('criteria 2 and 3: opens a box titled Add existing Sub-task to 300, with the prompt Sub-task key, pull request URL or branch, empty, with no placeholder and no message', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, undefined);
    expect(host.inputBoxes).toEqual([
      { title: 'Add existing Sub-task to 300', prompt: 'Sub-task key, pull request URL or branch', placeHolder: undefined, value: '', ignoreFocusOut: false, rejected: [], answer: undefined, open: false },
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

  it('criterion 9: keeps a text that is no key, no pull request address and no branch address in the box with Type an issue key, a pull request URL or a branch., and the box does not close on it', async () => {
    open(liveDisk(files));
    await addSubtask(STORY_300, 'ACME 302', 'ACME-302');
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'ACME 302', message: 'Type an issue key, a pull request URL or a branch.' }]);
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
    start(host.createContext(), { disk: live, git: fetchedAt(createMemoryGit({})), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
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
    host.setWindowFocused(false);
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

describe('Add existing Sub-task…, by the address of a pull request', () => {
  const FILE = `${STORIES}/.ticketree/pr-branches.json`;
  const STORY_200 = '200 Invoice list filters';
  let files: Record<string, string>;

  /** The Story 200 without the Sub-task 201, with this gh. */
  function openStory200(gh: GhPort = createExampleGh()): void {
    host.setWorkspaceFolders(['/workspace']);
    start(host.createContext(), { disk: liveDisk(files, {}, createMemoryDisk), git: fetchedAt(createMemoryGit({})), gh, install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  }

  /** A gh that reads every address as this pull request, and records the addresses it was asked. */
  function ghOf(pr: PrOfAddress, asked: string[] = []): GhPort {
    return {
      ...createExampleGh(),
      readPr: (_folder, url) => {
        asked.push(url);
        return Promise.resolve({ kind: 'pr', pr });
      },
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    files = { [`${STORIES}/ACME-200/ticket.md`]: '**Type:** Story\n**Summary:** Invoice list filters\n' };
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('criterion 16: creates the folder ACME-201 for the pull request #58 pasted in the Story 200, and shows the row 201 web-app, no worktree, selected in the open Story, with no notice', async () => {
    openStory200();
    await addSubtask(STORY_200, URL_58);
    expect(Object.keys(files)).toContain(`${STORIES}/ACME-200/ACME-201/`);
    expect(await subtasksOf(STORY_200)).toEqual([['201 web-app', 'no worktree']]);
    expect(host.view(VIEW)?.revealed).toEqual([{ element: await treeRow(VIEW, '201 web-app'), options: { select: true, focus: true } }]);
    expect(host.messages).toEqual([]);
    expect(host.inputBoxes.map((box) => box.rejected)).toEqual([[]]);
  });

  it('criterion 16: takes the address copied from the browser, with /files and spaces around it, and asks gh for the address without what comes after the number', async () => {
    const asked: string[] = [];
    openStory200(ghOf({ number: 58, title: 'ACME-201: filter the invoice list', branch: 'ACME-201-invoice-filters', fork: false }, asked));
    await addSubtask(STORY_200, `  ${URL_58}/files `);
    expect(asked).toEqual([URL_58]);
    expect(await subtasksOf(STORY_200)).toEqual([['201 web-app', 'no worktree']]);
  });

  it('criterion 19: turns on the bar of progress of the view Stories while the pull request is read, and turns it off when the reading ends', async () => {
    let answer!: (reading: PrViewReading) => void;
    const gh: GhPort = { ...createExampleGh(), readPr: () => new Promise((resolve) => (answer = resolve)) };
    openStory200(gh);
    await rows();
    host.answerInputBoxes(URL_58);
    const running = vscode.commands.executeCommand('ticketree.addExistingSubtask', await treeRow(VIEW, STORY_200));
    await vi.advanceTimersByTimeAsync(0);
    expect([host.viewInProgress(VIEW), host.viewInProgress('ticketree.reference')]).toEqual([true, false]);
    answer({ kind: 'pr', pr: { number: 58, title: 'ACME-201: filter the invoice list', branch: 'ACME-201-invoice-filters', fork: false } });
    await running;
    expect(host.progressRequests).toEqual([{ viewId: VIEW, open: false }]);
  });

  it('criterion 19: turns the bar off when the reading fails too', async () => {
    openStory200();
    await addSubtask(STORY_200, 'https://github.example/acme/web-app/pull/999');
    expect(host.progressRequests).toEqual([{ viewId: VIEW, open: false }]);
  });

  it('criterion 19: shows no bar for a key', async () => {
    openStory200();
    await addSubtask(STORY_200, 'ACME-201');
    expect(host.progressRequests).toEqual([]);
  });

  it('writes ticketree.stories and the first line of the error to the output channel when the bar does not open, and goes on reading the pull request', async () => {
    openStory200();
    await rows();
    host.failProgress('no bar\nmore');
    await addSubtask(STORY_200, URL_58);
    expect(host.outputLines('Ticketree')).toEqual(['ticketree.stories: no bar']);
    expect(await subtasksOf(STORY_200)).toEqual([['201 web-app', 'no worktree']]);
  });

  it('writes only ticketree.stories and the first line of the error when VS Code refuses the bar at the request, adds the Sub-task of the pull request and shows no notice', async () => {
    openStory200();
    await rows();
    host.refuseProgress(VIEW, 'refused\nmore');
    await addSubtask(STORY_200, URL_58);
    expect(host.outputLines('Ticketree')).toEqual(['ticketree.stories: refused']);
    expect(await subtasksOf(STORY_200)).toEqual([['201 web-app', 'no worktree']]);
    expect(host.messages).toEqual([]);
  });

  it('criterion 21: asks the key in a second box titled Add existing Sub-task to 200, refuses what is no key and a key taken below it, and registers the key typed with the repo and the branch of the pull request', async () => {
    files[`${STORIES}/ACME-200/ACME-202/`] = '';
    openStory200(ghOf({ number: 58, title: 'Fix totals', branch: 'fix-totals', fork: false }));
    await addSubtask(STORY_200, URL_58, 'acme 203', 'ACME-202', ' acme-203 ');
    expect(host.inputBoxes.map(({ title, prompt, placeHolder, value, rejected, open }) => ({ title, prompt, placeHolder, value, rejected, open }))).toEqual([
      { title: 'Add existing Sub-task to 200', prompt: 'Sub-task key, pull request URL or branch', placeHolder: undefined, value: '', rejected: [], open: false },
      {
        title: 'Add existing Sub-task to 200',
        prompt: 'No issue key in pull request #58. Type the Sub-task key.',
        placeHolder: undefined,
        value: '',
        rejected: [
          { value: 'acme 203', message: 'Enter an issue key, like ACME-123.' },
          { value: 'ACME-202', message: 'ACME-202 is already in this Story.' },
        ],
        open: false,
      },
    ]);
    expect(await subtasksOf(STORY_200)).toEqual([
      ['202', 'no worktree'],
      ['203 web-app', 'no worktree'],
    ]);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, subtasks: { 'ACME-203': { repo: 'web-app', branch: 'fix-totals' } } });
    expect(host.view(VIEW)?.revealed).toEqual([{ element: await treeRow(VIEW, '203 web-app'), options: { select: true, focus: true } }]);
  });

  it.each([
    ['Esc', undefined],
    ['the empty box confirmed', ''],
  ])('criterion 21: creates nothing and leaves the state folder as it was with %s in the second box', async (_what, answer) => {
    openStory200(ghOf({ number: 58, title: 'Fix totals', branch: 'fix-totals', fork: false }));
    await rows();
    const before = { ...files };
    await addSubtask(STORY_200, URL_58, answer);
    expect(host.inputBoxes).toHaveLength(2);
    expect(files).toEqual(before);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('criterion 21: refuses in the second box, by the folders of the Story, a key with a hidden folder there', async () => {
    files[`${STORIES}/ACME-200/ACME-203/ticket.md`] = ['**Key:** ACME-203', '**Type:** Sub-task', '**Parent:** ACME-100', '**Summary:** Elsewhere', ''].join('\n');
    openStory200(ghOf({ number: 58, title: 'Fix totals', branch: 'fix-totals', fork: false }));
    await addSubtask(STORY_200, URL_58, 'ACME-203', undefined);
    expect(host.inputBoxes[1]?.rejected).toEqual([{ value: 'ACME-203', message: 'ACME-203 already has a folder in this Story.' }]);
  });

  it('criterion 24: warns Cannot read that pull request: no access. with Show output, writes the address and the first line of the error to the output channel, and creates nothing', async () => {
    openStory200();
    await rows();
    const before = { ...files };
    await addSubtask(STORY_200, 'https://github.example/acme/web-app/pull/999');
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Cannot read that pull request: no access.', ['Show output']]]);
    expect(host.outputLines('Ticketree')).toEqual(['https://github.example/acme/web-app/pull/999: HTTP 404: Not Found']);
    expect(files).toEqual(before);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('criterion 25: shows the read notice of the saved file, asks gh nothing and creates nothing for a pull request when the file cannot be read, and registers a key', async () => {
    files[FILE] = '{ nope';
    const asked: string[] = [];
    openStory200(ghOf({ number: 58, title: 'ACME-201: filter the invoice list', branch: 'ACME-201-invoice-filters', fork: false }, asked));
    await rows();
    const shown = host.messages.length;
    const before = { ...files };
    await addSubtask(STORY_200, URL_58);
    expect(host.messages.slice(shown).map((message) => [message.severity, message.text, message.buttons])).toEqual([
      ['error', 'Could not read the saved repos and branches.', ['Show output']],
    ]);
    expect(asked).toEqual([]);
    expect(files).toEqual(before);
    expect(host.progressRequests).toEqual([]);

    await addSubtask(STORY_200, 'ACME-201');
    expect(await subtasksOf(STORY_200)).toEqual([['201', 'no worktree']]);
    expect(files[FILE]).toBe('{ nope');
  });
});

describe('Add existing Sub-task…, by the address of a branch', () => {
  const FILE = `${STORIES}/.ticketree/pr-branches.json`;
  const ADDRESS = 'https://github.example/acme/billing-api/tree/';
  let files: Record<string, string>;

  /** A gh whose reading of a pull request fails and is recorded: the registration by a branch reads none. */
  function failingGh(readings: string[]): GhPort {
    return {
      ...createExampleGh(),
      readPr: (_folder, url) => {
        readings.push(url);
        return Promise.resolve({ kind: 'failed', detail: 'HTTP 404: Not Found' });
      },
    };
  }

  function openStory300(gh: GhPort = createExampleGh()): void {
    host.setWorkspaceFolders(['/workspace']);
    start(host.createContext(), { disk: liveDisk(files), git: fetchedAt(createExampleGit('/workspace')), gh, install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    files = {};
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('criterion 2: creates the folder ACME-302, saves billing-api and ACME-302-export-totals for it, and shows the row 302 billing-api, no worktree, selected, with no notice', async () => {
    openStory300();
    await addSubtask(STORY_300, `${ADDRESS}ACME-302-export-totals`);
    expect(Object.keys(files)).toContain(`${STORIES}/ACME-300/ACME-302/`);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'ACME-302-export-totals' } } });
    expect(await subtasksOf(STORY_300)).toEqual([
      ['301', 'no worktree'],
      ['302 billing-api', 'no worktree'],
    ]);
    expect(host.view(VIEW)?.revealed).toEqual([{ element: await treeRow(VIEW, '302 billing-api'), options: { select: true, focus: true } }]);
    expect(host.messages).toEqual([]);
    expect(host.inputBoxes.map((box) => box.rejected)).toEqual([[]]);
  });

  it('criterion 3: asks gh nothing and turns on no bar of progress for the address of a branch', async () => {
    const readings: string[] = [];
    openStory300(failingGh(readings));
    await addSubtask(STORY_300, `${ADDRESS}ACME-302-export-totals`);
    expect(readings).toEqual([]);
    expect(host.progressRequests).toEqual([]);
    expect(await subtasksOf(STORY_300)).toEqual([
      ['301', 'no worktree'],
      ['302 billing-api', 'no worktree'],
    ]);
  });

  it('keeps a branch address that git does not take in the box with Type an issue key, a pull request URL or a branch., and the box does not close on it', async () => {
    openStory300();
    await addSubtask(STORY_300, `${ADDRESS}export%20totals`, `${ADDRESS}/`, `${ADDRESS}ACME-302-export-totals`);
    expect(host.inputBoxes[0]?.rejected).toEqual([
      { value: `${ADDRESS}export%20totals`, message: 'Type an issue key, a pull request URL or a branch.' },
      { value: `${ADDRESS}/`, message: 'Type an issue key, a pull request URL or a branch.' },
    ]);
  });

  it('criterion 7: opens the second box, titled Add existing Sub-task to 300, with the prompt No issue key in branch export-totals. Type the Sub-task key., refuses what is no key and a key taken below it, and registers the key typed', async () => {
    openStory300();
    await addSubtask(STORY_300, `${ADDRESS}export-totals`, 'ACME 302', 'ACME-301', 'ACME-300', ' acme-302 ');
    expect(host.inputBoxes.map(({ title, prompt, placeHolder, value, rejected, open }) => ({ title, prompt, placeHolder, value, rejected, open }))).toEqual([
      { title: 'Add existing Sub-task to 300', prompt: 'Sub-task key, pull request URL or branch', placeHolder: undefined, value: '', rejected: [], open: false },
      {
        title: 'Add existing Sub-task to 300',
        prompt: 'No issue key in branch export-totals. Type the Sub-task key.',
        placeHolder: undefined,
        value: '',
        rejected: [
          { value: 'ACME 302', message: 'Enter an issue key, like ACME-123.' },
          { value: 'ACME-301', message: 'ACME-301 is already in this Story.' },
          { value: 'ACME-300', message: 'ACME-300 is the Story itself.' },
        ],
        open: false,
      },
    ]);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'export-totals' } } });
    expect(await subtasksOf(STORY_300)).toEqual([
      ['301', 'no worktree'],
      ['302 billing-api', 'no worktree'],
    ]);
  });

  it.each([
    ['Esc', undefined],
    ['the empty box confirmed', ''],
    ['a box of only spaces confirmed', '  '],
  ])('criterion 7: creates nothing and saves nothing when the second box is closed with %s', async (_what, answer) => {
    openStory300();
    await rows();
    const before = { ...files };
    await addSubtask(STORY_300, `${ADDRESS}export-totals`, answer);
    expect(files).toEqual(before);
    expect(await subtasksOf(STORY_300)).toEqual([['301', 'no worktree']]);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('criterion 7: gives the key TOTALS-2 for the branch fix-totals-2, and opens no second box', async () => {
    openStory300();
    await addSubtask(STORY_300, `${ADDRESS}fix-totals-2`);
    expect(host.inputBoxes).toHaveLength(1);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, subtasks: { 'TOTALS-2': { repo: 'billing-api', branch: 'fix-totals-2' } } });
  });

  it('criteria 8 and 25: refuses under the first box the address of the branch of ACME-303, registered by its key, with ACME-303 is already in this Story., and opens no second box', async () => {
    openStory300();
    await addSubtask(STORY_300, 'ACME-303');
    await addSubtask(STORY_300, `${ADDRESS}ACME-303-export-totals`, undefined);
    expect(host.inputBoxes[1]?.rejected).toEqual([{ value: `${ADDRESS}ACME-303-export-totals`, message: 'ACME-303 is already in this Story.' }]);
    expect(host.inputBoxes).toHaveLength(2);
    expect(files[FILE]).toBeUndefined();
  });

  it.each([
    ['the Story itself', 'ACME-300-export', 'ACME-300 is the Story itself.'],
    ['in another Story', 'ACME-101-export', 'ACME-101 is already in Story 100.'],
    ['a Story', 'ACME-100-export', 'ACME-100 is a Story.'],
  ])('criterion 8: refuses under the first box a key of the branch that is %s', async (_what, name, message) => {
    openStory300();
    await addSubtask(STORY_300, `${ADDRESS}${name}`, 'ACME-302');
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: `${ADDRESS}${name}`, message }]);
  });

  it('warns Could not create the folder of ACME-302. with Show output when the folder is not created, and leaves the saved file as it was', async () => {
    files[FILE] = '{"version":1,"subtasks":{"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals"}}}';
    host.setWorkspaceFolders(['/workspace']);
    const disk = liveDisk(files, { create: new Error('EACCES: permission denied') });
    start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await addSubtask(STORY_300, `${ADDRESS}ACME-302-export-totals`);
    expect(host.messages.map((message) => [message.severity, message.text])).toEqual([['error', 'Could not create the folder of ACME-302.']]);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, subtasks: { 'ACME-901': { repo: 'billing-api', branch: 'ACME-901-totals' } } });
  });
});

describe('Add existing Sub-task…, by the name of a branch', () => {
  const FILE = `${STORIES}/.ticketree/pr-branches.json`;
  const REPOS = ['web-app', 'billing-api', 'payments-api', 'Admin-tools'];
  let files: Record<string, string>;

  /** A gh whose reading of a pull request fails and is recorded: the registration by a branch reads none. */
  function failingGh(readings: string[]): GhPort {
    return {
      ...createExampleGh(),
      readPr: (_folder, url) => {
        readings.push(url);
        return Promise.resolve({ kind: 'failed', detail: 'HTTP 404: Not Found' });
      },
    };
  }

  async function openStory300(gh: GhPort = createExampleGh(), repos: readonly string[] = REPOS): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', [...repos]);
    start(host.createContext(), { disk: liveDisk(files), git: fetchedAt(createExampleGit('/workspace')), gh, install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  }

  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    files = {};
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('criteria 15 and 16: opens a picker titled Add existing Sub-task to 300, with the help text Pick the repo of export-totals, the repos of the Reference list in order, with no description, none marked, not busy', async () => {
    await openStory300();
    host.answerQuickPicks(undefined);
    await addSubtask(STORY_300, 'export-totals');
    expect(host.quickPicks).toEqual([
      {
        title: 'Add existing Sub-task to 300',
        placeholder: 'Pick the repo of export-totals',
        items: [
          { label: 'Admin-tools', description: '' },
          { label: 'billing-api', description: '' },
          { label: 'payments-api', description: '' },
          { label: 'web-app', description: '' },
        ],
        active: undefined,
        busy: false,
        canSelectMany: false,
        ignoreFocusOut: false,
        checked: [],
        answer: undefined,
        open: false,
      },
    ]);
  });

  it('criteria 15 and 18: asks the repo, then the key in the second box for a name with none, and saves billing-api and export-totals, as the address of the branch does', async () => {
    await openStory300();
    host.answerQuickPicks('billing-api');
    await addSubtask(STORY_300, ' export-totals ', 'acme-302');
    expect(host.inputBoxes.map(({ prompt, value }) => [prompt, value])).toEqual([
      ['Sub-task key, pull request URL or branch', ''],
      ['No issue key in branch export-totals. Type the Sub-task key.', ''],
    ]);
    expect(Object.keys(files)).toContain(`${STORIES}/ACME-300/ACME-302/`);
    const byName: unknown = JSON.parse(files[FILE] ?? '');
    expect(byName).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'export-totals' } } });
    expect(await subtasksOf(STORY_300)).toEqual([
      ['301', 'no worktree'],
      ['302 billing-api', 'no worktree'],
    ]);
    expect(host.view(VIEW)?.revealed).toEqual([{ element: await treeRow(VIEW, '302 billing-api'), options: { select: true, focus: true } }]);
    expect(host.messages).toEqual([]);

    files = {};
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await openStory300();
    await addSubtask(STORY_300, 'https://github.example/acme/billing-api/tree/export-totals', 'acme-302');
    expect(JSON.parse(files[FILE] ?? '')).toEqual(byName);
  });

  it('criterion 18: registers the key in the name with no second box once the repo is chosen, with no fork', async () => {
    await openStory300();
    host.answerQuickPicks('billing-api');
    await addSubtask(STORY_300, 'acme-302-export');
    expect(host.inputBoxes).toHaveLength(1);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'acme-302-export' } } });
    expect(await subtasksOf(STORY_300)).toEqual([
      ['301', 'no worktree'],
      ['302 billing-api', 'no worktree'],
    ]);
  });

  it('criterion 18: asks gh nothing and turns on no bar of progress for the name of a branch', async () => {
    const readings: string[] = [];
    await openStory300(failingGh(readings));
    host.answerQuickPicks('billing-api');
    await addSubtask(STORY_300, 'acme-302-export');
    expect(readings).toEqual([]);
    expect(host.progressRequests).toEqual([]);
    expect(await subtasksOf(STORY_300)).toEqual([
      ['301', 'no worktree'],
      ['302 billing-api', 'no worktree'],
    ]);
  });

  it('criterion 16: lists a repo of the Reference list that is not on the disk, with no look at the clone', async () => {
    await openStory300(createExampleGh(), ['not-cloned']);
    host.answerQuickPicks(undefined);
    await addSubtask(STORY_300, 'export-totals');
    expect(host.quickPicks[0]?.items).toEqual([{ label: 'not-cloned', description: '' }]);
  });

  it.each([
    ['a name with no key', 'export-totals'],
    ['a name with a key', 'acme-302-export'],
  ])('criterion 17: creates nothing and saves nothing with Esc in the picker, for %s', async (_what, text) => {
    await openStory300();
    await rows();
    const before = { ...files };
    host.answerQuickPicks(undefined);
    await addSubtask(STORY_300, text);
    expect(files).toEqual(before);
    expect(files[FILE]).toBeUndefined();
    expect(await subtasksOf(STORY_300)).toEqual([['301', 'no worktree']]);
    expect(host.view(VIEW)?.revealed).toEqual([]);
    expect(host.inputBoxes).toHaveLength(1);
  });

  it('criterion 17: creates nothing and saves nothing with a click outside the picker', async () => {
    await openStory300();
    await rows();
    const before = { ...files };
    host.answerQuickPicks(CLICK_OUTSIDE);
    await addSubtask(STORY_300, 'export-totals');
    expect(files).toEqual(before);
    expect(host.quickPicks[0]?.open).toBe(false);
  });

  it('criterion 17: creates nothing and saves nothing when Esc closes the second box after the picker', async () => {
    await openStory300();
    await rows();
    const before = { ...files };
    host.answerQuickPicks('billing-api');
    await addSubtask(STORY_300, 'export-totals', undefined);
    expect(files).toEqual(before);
    expect(await subtasksOf(STORY_300)).toEqual([['301', 'no worktree']]);
  });

  it('criterion 19: opens the picker with no item and the same texts for an empty Reference list, and only Esc closes it', async () => {
    await openStory300(createExampleGh(), []);
    await rows();
    const before = { ...files };
    // Enter on a picker with no item picks nothing, so the picker stays open to the Esc.
    host.answerQuickPicks('billing-api', undefined);
    await addSubtask(STORY_300, 'export-totals');
    expect(host.quickPicks).toHaveLength(1);
    expect(host.quickPicks[0]).toMatchObject({ title: 'Add existing Sub-task to 300', placeholder: 'Pick the repo of export-totals', items: [], open: false });
    expect(files).toEqual(before);
  });

  it('criterion 23: refuses under the first box a key read from the name that is taken, with the phrase of the key typed, and opens no picker', async () => {
    await openStory300();
    await addSubtask(STORY_300, 'acme-301-export', 'ACME-300-export', undefined);
    expect(host.inputBoxes[0]?.rejected).toEqual([
      { value: 'acme-301-export', message: 'ACME-301 is already in this Story.' },
      { value: 'ACME-300-export', message: 'ACME-300 is the Story itself.' },
    ]);
    expect(host.quickPicks).toEqual([]);
  });

  it.each([['export totals'], ['a..b'], ['x.lock'], ['https://github.example/acme/billing-api/blob/export-totals']])(
    'criterion 21: keeps %j in the box with Type an issue key, a pull request URL or a branch., and opens no picker',
    async (text) => {
      await openStory300();
      await addSubtask(STORY_300, text, undefined);
      expect(host.inputBoxes[0]?.rejected).toEqual([{ value: text, message: 'Type an issue key, a pull request URL or a branch.' }]);
      expect(host.quickPicks).toEqual([]);
    },
  );

  it('criterion 20: reads ACME-302 as the key, with no picker', async () => {
    await openStory300();
    await addSubtask(STORY_300, 'ACME-302');
    expect(host.quickPicks).toEqual([]);
    expect(files[FILE]).toBeUndefined();
    expect(Object.keys(files)).toContain(`${STORIES}/ACME-300/ACME-302/`);
  });
});

describe('Add existing Sub-task…, refusing the key of a pull request that is taken', () => {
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
    [STORY_100, 'ACME-201 is already in Story 200.'],
    ['200 Invoice list filters', 'ACME-201 is already in this Story.'],
  ])('criterion 22: refuses the pull request #58 pasted in the Story %s in a notice with no button, creates nothing and saves nothing', async (story, text) => {
    open(liveDisk(files));
    await rows();
    const before = { ...files };
    await addSubtask(story, URL_58);
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', text, []]]);
    expect(files).toEqual(before);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });
});
