import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const FILE = '/workspace/z-tickets/.ticketree/doc-links.json';
const LATE_FEES = '{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":"Late fees design"}}}';

/** A disk over the example workspace and these files, which the test changes while the extension runs. */
function liveDisk(files: Record<string, string>): DiskPort {
  const now = (): DiskPort => createExampleDisk('/workspace', files);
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
  };
}

/** Turns the extension on over the example workspace, with these files on top of it, and an issue URL base when one is given. */
function open(files: Record<string, string> = {}, issueUrlBase?: string): void {
  if (issueUrlBase !== undefined) host.setConfiguration({ 'ticketree.issueUrlBase': issueUrlBase });
  host.setWorkspaceFolders(['/workspace']);
  start(host.createContext(), { disk: liveDisk(files), git: fetchedAt(createExampleGit('/workspace')), clock: createManualClock() });
}

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

async function storyRows(label = '100 Late fees on invoices'): Promise<RowSnapshot[]> {
  return findRow((await readView(VIEW, manifest)).rows, label)?.children ?? [];
}

async function docRow(label = '100 Late fees on invoices'): Promise<RowSnapshot | undefined> {
  return (await storyRows(label)).find((row) => row.contextValue === 'docLink');
}

async function docDescriptions(): Promise<string[]> {
  return [
    (await docRow('100 Late fees on invoices'))?.description ?? '',
    (await docRow('200 Invoice list filters'))?.description ?? '',
    (await docRow('300 Export invoices to CSV'))?.description ?? '',
  ];
}

async function click(row: RowSnapshot | undefined): Promise<void> {
  await vscode.commands.executeCommand(row?.command ?? '', ...(row?.commandArguments ?? []));
}

describe('the row Doc of a Story, read from doc-links.json', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives a Story with no link the row Doc, not set, with no tooltip, before every Sub-task', async () => {
    open();
    const rows = await storyRows();
    expect(rows.map((row) => row.contextValue)).toEqual(['docLink', 'subtask', 'subtask.noWorktree']);
    expect(rows[0]).toMatchObject({
      label: 'Doc',
      description: 'not set',
      icon: 'link-external',
      iconColor: '',
      tooltip: '',
      contextValue: 'docLink',
      collapsible: 'none',
      children: [],
    });
  });

  it('puts the row Doc after the row Jira, with the issue URL base', async () => {
    open({}, 'https://tracker.example/browse/');
    expect((await storyRows()).map((row) => row.contextValue)).toEqual(['issueLink', 'docLink', 'subtask', 'subtask.noWorktree']);
  });

  it('gives the row Doc with no link no command for the click', async () => {
    open();
    expect((await docRow())?.command).toBe('');
  });

  it('gives ACME-100, with its link, the name and the address in the tooltip, and ACME-200 not set', async () => {
    open({ [FILE]: LATE_FEES });
    expect(await docRow()).toMatchObject({ label: 'Doc', description: 'Late fees design', tooltip: 'https://docs.example/late-fees' });
    expect(await docDescriptions()).toEqual(['Late fees design', 'not set', 'not set']);
  });

  it('asks to open https://docs.example/late-fees outside VS Code, once, when the row Doc of ACME-100 is clicked', async () => {
    open({ [FILE]: LATE_FEES });
    await click(await docRow());
    expect(host.openedExternal).toEqual(['https://docs.example/late-fees']);
  });

  it.each([
    ['the name in blank', ''],
    ['a name of only spaces', '   '],
  ])('shows the host of the address, docs.example, with %s', async (_what, name) => {
    open({ [FILE]: JSON.stringify({ version: 1, links: { 'ACME-100': { url: 'https://docs.example/late-fees', name } } }) });
    expect(await docRow()).toMatchObject({ description: 'docs.example', tooltip: 'https://docs.example/late-fees' });
  });

  it('shows the link again after a new activation, read from the file', async () => {
    const files = { [FILE]: LATE_FEES };
    open(files);
    expect((await docRow())?.description).toBe('Late fees design');

    host.reset();
    host.loadConfigurationDefaults(manifest);
    open(files);
    expect((await docRow())?.description).toBe('Late fees design');
  });

  it('shows an edit by hand of the file at the next reading of the tree', async () => {
    const files: Record<string, string> = {};
    open(files);
    expect(await docDescriptions()).toEqual(['not set', 'not set', 'not set']);

    files[FILE] = '{"version":1,"links":{"ACME-200":{"url":"https://docs.example/filters","name":""}}}';
    await readAgain();
    expect(await docDescriptions()).toEqual(['not set', 'docs.example', 'not set']);
  });

  it('gives no warning and writes nothing to the output channel when the file is not there', async () => {
    open();
    await readView(VIEW, manifest);
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{ "version": 1, ', 'not valid JSON: Expected double-quoted property name in JSON at position 16 (line 1 column 17)'],
    ['an unknown version', '{"version":2,"links":{}}', 'unknown version 2'],
    ['links that are not an object', '{"version":1,"links":[]}', '"links" is not an object'],
    ['a link with no url as text', '{"version":1,"links":{"ACME-100":{"url":3,"name":""}}}', 'the url of ACME-100 is not text'],
    ['a name that is not text', '{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":null}}}', 'the name of ACME-100 is not text'],
    ['a url that is not an http or https address', '{"version":1,"links":{"ACME-100":{"url":"https://","name":""}}}', 'the url of ACME-100 is not an http or https address'],
  ])('warns with a Show output button when the file has %s, shows every Story not set and leaves the file as it was', async (_what, text, detail) => {
    const files = { [FILE]: text };
    open(files);
    await readView(VIEW, manifest);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
      ['error', 'Could not read the doc links.', ['Show output'], false],
    ]);
    expect(host.outputLines('Ticketree')).toEqual([`${FILE}: ${detail}`]);
    expect(await docDescriptions()).toEqual(['not set', 'not set', 'not set']);
    expect(files[FILE]).toBe(text);
  });

  it('opens the output channel with the path of the file when the user picks Show output', async () => {
    open({ [FILE]: 'nope' });
    await readView(VIEW, manifest);
    const [message] = host.openMessages;
    if (!message) throw new Error('no warning was shown');
    host.answer(message, 'Show output');
    await Promise.resolve();
    expect(host.outputShown('Ticketree')).toBe(true);
    expect(host.outputLines('Ticketree').join('\n')).toContain(FILE);
  });

  it('warns once at each reading of the tree while the file stays unreadable, and no more once it is fixed', async () => {
    const files: Record<string, string> = { [FILE]: 'nope' };
    open(files);
    await readView(VIEW, manifest);
    await readAgain();
    await readView(VIEW, manifest);
    expect(host.messages.map((message) => message.text)).toEqual(['Could not read the doc links.', 'Could not read the doc links.']);

    files[FILE] = LATE_FEES;
    await readAgain();
    expect((await docRow())?.description).toBe('Late fees design');
    expect(host.messages.map((message) => message.text)).toEqual(['Could not read the doc links.', 'Could not read the doc links.']);
    expect(files[FILE]).toBe(LATE_FEES);
  });

  it('gives no button to the row Doc in this ticket, and keeps the link when the rows are built again for a worktree', async () => {
    open({ [FILE]: LATE_FEES });
    await readView(VIEW, manifest);
    expect((await docRow())?.actions).toEqual([]);
    // A reading of a worktree builds the rows again from the same reading of the Stories folder.
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await docRow())?.description).toBe('Late fees design');
  });

  it('reads no doc links with no folder open, and gives no warning', async () => {
    host.setWorkspaceFolders([]);
    start(host.createContext(), { disk: createMemoryDisk({}), git: fetchedAt(createExampleGit('/workspace')), clock: createManualClock() });
    expect((await readView(VIEW, manifest)).rows).toEqual([]);
    expect(host.messages).toEqual([]);
  });
});
