import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { collectWorkbench, findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const STORIES = '/workspace/z-tickets';

/** A disk over the example workspace and these files, which the extension changes while it runs: what it writes and the folders it creates land in the record. */
function liveDisk(files: Record<string, string>, base: (files: Record<string, string>) => DiskPort, createError?: Error): DiskPort {
  const now = (): DiskPort => base(files);
  return {
    list: (path) => now().list(path),
    isDirectory: (path) => now().isDirectory(path),
    readText: (path) => now().readText(path),
    tryReadText: (path) => now().tryReadText(path),
    tryReadBytes: (path) => now().tryReadBytes(path),
    writeText: (path, text) => {
      files[path] = text;
      return Promise.resolve();
    },
    createFolder: (path) => {
      if (createError) return Promise.reject(createError);
      // A path that ends with `/` is an empty folder.
      return now()
        .createFolder(path)
        .then(() => {
          files[`${path}/`] = '';
        });
    },
  };
}

const example = (files: Record<string, string>): DiskPort => createExampleDisk('/workspace', files);

/** Turns the extension on over the disk, with the example git, and an issue URL base when one is given. */
function open(disk: DiskPort, issueUrlBase?: string, folders = ['/workspace']): void {
  if (issueUrlBase !== undefined) host.setConfiguration({ 'ticketree.issueUrlBase': issueUrlBase });
  host.setWorkspaceFolders(folders);
  start(host.createContext(), { disk, git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), clock: createManualClock() });
}

/** Acts as the click on the button Add a Story… of the title of the view, with the answers typed in its box, and waits for the command to end. */
async function addStory(...answers: (string | undefined)[]): Promise<void> {
  host.answerInputBoxes(...answers);
  await vscode.commands.executeCommand('ticketree.addStory');
}

async function firstLevel(): Promise<RowSnapshot[]> {
  return (await readView(VIEW, manifest)).rows;
}

describe('Add a Story…, with the example data', () => {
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

  it('opens a box titled Add a Story, with the prompt Story key, like ACME-400, empty and with no placeholder', async () => {
    open(liveDisk(files, example));
    await addStory(undefined);
    expect(host.inputBoxes).toEqual([{ title: 'Add a Story', prompt: 'Story key, like ACME-400', placeHolder: undefined, value: '', rejected: [], answer: undefined, open: false }]);
  });

  it('creates the folder ACME-400, empty, in the Stories folder, for acme-400 typed in lower case', async () => {
    open(liveDisk(files, example));
    await addStory('acme-400');
    expect(Object.keys(files).filter((path) => !path.includes('/.ticketree/'))).toEqual([`${STORIES}/ACME-400/`]);
    expect(host.messages).toEqual([]);
  });

  it('shows the Stories 100, 200, 300 and 400 and then Other folders at the first level, after ACME-400 is added', async () => {
    open(liveDisk(files, example));
    await addStory('ACME-400');
    expect((await firstLevel()).map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', '400', 'Other folders']);
  });

  it('gives the row 400 no description, the kind story, the color pink, closed, with the row Doc not set inside', async () => {
    open(liveDisk(files, example));
    await addStory('ACME-400');
    // The workbench draws the rows as they start; readView opens them all to read what is inside.
    const drawn = (await collectWorkbench(manifest)).containers.flatMap((container) => container.views).find((view) => view.id === VIEW);
    expect(findRow(drawn?.rows ?? [], '400')).toMatchObject({ label: '400', description: '', contextValue: 'story', collapsible: 'collapsed', iconColor: 'ticketree.storyPink' });
    expect(findRow(await firstLevel(), '400')?.children.map((child) => [child.label, child.description])).toEqual([['Doc', 'not set']]);
  });

  it('gives the row 400 the row Jira with ACME-400 before the row Doc, with the issue URL base', async () => {
    open(liveDisk(files, example), 'https://tracker.example/browse/');
    await addStory('ACME-400');
    expect(findRow(await firstLevel(), '400')?.children.map((child) => [child.label, child.description])).toEqual([
      ['Jira', 'ACME-400'],
      ['Doc', 'not set'],
    ]);
  });

  it('reveals the row 400 with selection and focus', async () => {
    open(liveDisk(files, example));
    await addStory('ACME-400');
    expect(host.view(VIEW)?.revealed).toEqual([{ element: await treeRow(VIEW, '400'), options: { select: true, focus: true } }]);
  });

  it('keeps a refused text in the box with the message Not an issue key. Example: ACME-400., and the box does not close on it', async () => {
    open(liveDisk(files, example));
    await addStory('ACME 400', 'acme-400');
    expect(host.inputBoxes[0]?.rejected).toEqual([{ value: 'ACME 400', message: 'Not an issue key. Example: ACME-400.' }]);
    expect(Object.keys(files)).toContain(`${STORIES}/ACME-400/`);
  });

  it('leaves the box open and creates nothing while only a text that is no issue key was typed', async () => {
    open(liveDisk(files, example));
    await firstLevel();
    const before = { ...files };
    host.answerInputBoxes('acme');
    void vscode.commands.executeCommand('ticketree.addStory');
    await vi.advanceTimersByTimeAsync(0);
    expect(host.inputBoxes.map((box) => [box.open, box.rejected])).toEqual([[true, [{ value: 'acme', message: 'Not an issue key. Example: ACME-400.' }]]]);
    expect(files).toEqual(before);
  });

  it.each([
    ['Esc', undefined],
    ['the empty box confirmed', ''],
    ['a box of only spaces confirmed', '   '],
  ])('leaves the Stories folder and the state folder as they were, and reveals nothing, with %s', async (_what, answer) => {
    open(liveDisk(files, example));
    await firstLevel();
    const before = { ...files };
    await addStory(answer);
    expect(host.inputBoxes[0]?.rejected).toEqual([]);
    expect(files).toEqual(before);
    expect((await firstLevel()).map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', 'Other folders']);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('warns Could not create the Story ACME-400. with Show output, writes the path and the first line of the error to the output channel, and the tree stays as it was, when the folder cannot be created', async () => {
    open(liveDisk(files, example, new Error("EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-400'\nmore detail")));
    await firstLevel();
    await addStory('ACME-400');
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', 'Could not create the Story ACME-400.', ['Show output']]]);
    expect(host.outputLines('Ticketree')).toEqual(["/workspace/z-tickets/ACME-400: EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-400'"]);
    expect((await firstLevel()).map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', 'Other folders']);
    expect(host.view(VIEW)?.revealed).toEqual([]);
  });

  it('does nothing with no folder open: no box opens', async () => {
    open(liveDisk(files, example), undefined, []);
    await addStory('ACME-400');
    expect(host.inputBoxes).toEqual([]);
    expect(files).toEqual({});
  });
});

describe('Add a Story…, in a workspace with no Stories folder', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('creates the Stories folder and the folder ACME-400 in it, and shows the Story 400 alone', async () => {
    const files: Record<string, string> = { '/workspace/readme.md': 'x' };
    open(liveDisk(files, (now) => createMemoryDisk(now)));
    expect((await readView(VIEW, manifest)).message).toBe('No Stories found in z-tickets.');
    await addStory('ACME-400');
    expect(Object.keys(files)).toContain(`${STORIES}/ACME-400/`);
    expect((await firstLevel()).map((row) => row.label)).toEqual(['400']);
    expect((await readView(VIEW, manifest)).message).toBe('');
  });
});
