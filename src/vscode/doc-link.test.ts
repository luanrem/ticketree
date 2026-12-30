import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const FILE = '/workspace/z-tickets/.ticketree/doc-links.json';
const LATE_FEES = '{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":"Late fees design"}}}';

/** A disk over the example workspace and these files, which the test changes while the extension runs. */
function liveDisk(files: Record<string, string>, writeError?: Error): DiskPort {
  const now = (): DiskPort => createExampleDisk('/workspace', files);
  return {
    list: (path) => now().list(path),
    isDirectory: (path) => now().isDirectory(path),
    readText: (path) => now().readText(path),
    tryReadText: (path) => now().tryReadText(path),
    tryReadBytes: (path) => now().tryReadBytes(path),
    writeText: (path, text) => {
      // Only the file of the doc links fails: the colors of the Stories are saved in the same folder.
      if (writeError && path === FILE) return Promise.reject(writeError);
      files[path] = text;
      return Promise.resolve();
    },
    // A path that ends with `/` is an empty folder.
    createFolder: (path) => now().createFolder(path).then(() => {
      files[`${path}/`] = '';
    }),
  };
}

/** Turns the extension on over the example workspace, with these files on top of it, and an issue URL base when one is given. */
function open(files: Record<string, string> = {}, issueUrlBase?: string, writeError?: Error): void {
  if (issueUrlBase !== undefined) host.setConfiguration({ 'ticketree.issueUrlBase': issueUrlBase });
  host.setWorkspaceFolders(['/workspace']);
  start(host.createContext(), { disk: liveDisk(files, writeError), git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
}

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(false);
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

/** The row Doc of the Story, whole, as the view hands it to the command of its button. */
async function docLinkRow(story = '100 Late fees on invoices'): Promise<Row | undefined> {
  return (await treeRow(VIEW, story)).children.find((row) => row.kind === 'docLink');
}

/** Acts as the click on the button Set doc link… of the row Doc of the Story, and waits for the command to end. */
async function setDocLink(story = '100 Late fees on invoices'): Promise<void> {
  await vscode.commands.executeCommand('ticketree.setDocLink', await docLinkRow(story));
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
    expect(rows.map((row) => row.contextValue)).toEqual(['docLink', 'notes', 'subtask', 'subtask.noWorktree']);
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
    expect((await storyRows()).map((row) => row.contextValue)).toEqual(['issueLink', 'docLink', 'notes', 'subtask', 'subtask.noWorktree']);
  });

  it('gives the row Doc the button edit with the tooltip Set doc link…, with a link and without one', async () => {
    open({ [FILE]: LATE_FEES });
    expect((await docRow('100 Late fees on invoices'))?.actions).toEqual([{ command: 'ticketree.setDocLink', title: 'Set doc link…', icon: 'edit' }]);
    expect((await docRow('200 Invoice list filters'))?.actions).toEqual([{ command: 'ticketree.setDocLink', title: 'Set doc link…', icon: 'edit' }]);
  });

  it('gives the click on the row Doc with no link the command of the button Set doc link…, with the row', async () => {
    open();
    const row = await docRow();
    expect(row?.command).toBe('ticketree.setDocLink');
    expect(row?.commandArguments).toEqual([await docLinkRow()]);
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

  it('shows and opens the address of ACME-100 without the spaces around it, when the file was edited by hand with them, and gives no warning', async () => {
    open({ [FILE]: '{"version":1,"links":{"ACME-100":{"url":" https://docs.example/late-fees ","name":"Late fees design"}}}' });
    expect(await docRow()).toMatchObject({ description: 'Late fees design', tooltip: 'https://docs.example/late-fees' });
    await click(await docRow());
    expect(host.openedExternal).toEqual(['https://docs.example/late-fees']);
    expect(host.messages).toEqual([]);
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

  it('keeps the link when the rows are built again for a worktree', async () => {
    open({ [FILE]: LATE_FEES });
    await readView(VIEW, manifest);
    // A reading of a worktree builds the rows again from the same reading of the Stories folder.
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await docRow())?.description).toBe('Late fees design');
  });

  it('reads no doc links with no folder open, and gives no warning', async () => {
    host.setWorkspaceFolders([]);
    start(host.createContext(), { disk: createMemoryDisk({}), git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    expect((await readView(VIEW, manifest)).rows).toEqual([]);
    expect(host.messages).toEqual([]);
  });
});

describe('Set doc link… of the row Doc', () => {
  const ADDRESS_BOX = { title: 'Set doc link of 100', prompt: 'Enter the address of the doc.', placeHolder: 'https://docs.example/late-fees' };
  const NAME_BOX = { title: 'Set doc link of 100', prompt: 'Enter a name for the link, or leave it blank to use the host.', placeHolder: undefined };

  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks the address and then the name of ACME-100, saves the link, and the row Doc shows it and opens it', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes('https://docs.example/late-fees', 'Late fees design');
    await setDocLink();
    expect(host.inputBoxes).toEqual([
      { ...ADDRESS_BOX, value: '', ignoreFocusOut: false, rejected: [], answer: 'https://docs.example/late-fees', open: false },
      { ...NAME_BOX, value: '', ignoreFocusOut: false, rejected: [], answer: 'Late fees design', open: false },
    ]);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, links: { 'ACME-100': { url: 'https://docs.example/late-fees', name: 'Late fees design' } } });
    expect(await docRow()).toMatchObject({ description: 'Late fees design', tooltip: 'https://docs.example/late-fees', command: 'ticketree.openLink' });
    await click(await docRow());
    expect(host.openedExternal).toEqual(['https://docs.example/late-fees']);
    expect(await docDescriptions()).toEqual(['Late fees design', 'not set', 'not set']);
  });

  it('opens the same boxes when the row Doc with no link is clicked', async () => {
    open();
    host.answerInputBoxes('https://docs.example/late-fees', 'Late fees design');
    await click(await docRow());
    expect(host.inputBoxes.map((box) => box.prompt)).toEqual([ADDRESS_BOX.prompt, NAME_BOX.prompt]);
    expect((await docRow())?.description).toBe('Late fees design');
    expect(host.openedExternal).toEqual([]);
  });

  it.each([
    ['the name in blank', ''],
    ['a name of only spaces', '   '],
  ])('saves the name as "" with %s, and the row shows the host docs.example', async (_what, name) => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes('https://docs.example/late-fees', name);
    await setDocLink();
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, links: { 'ACME-100': { url: 'https://docs.example/late-fees', name: '' } } });
    expect((await docRow())?.description).toBe('docs.example');
  });

  it('refuses in the first box, with Enter an http or https address., an address with no http or https and https:// alone, without closing it or saving', async () => {
    const files: Record<string, string> = {};
    open(files);
    // Esc after the three refused answers closes the box, so the command ends: the refused answers were all in the one box, which stayed open for each.
    host.answerInputBoxes('docs.example/late-fees', 'ftp://docs.example/late-fees', 'https://', undefined);
    await setDocLink();
    expect(host.inputBoxes).toHaveLength(1);
    expect(host.inputBoxes[0]).toMatchObject({
      open: false,
      answer: undefined,
      rejected: [
        { value: 'docs.example/late-fees', message: 'Enter an http or https address.' },
        { value: 'ftp://docs.example/late-fees', message: 'Enter an http or https address.' },
        { value: 'https://', message: 'Enter an http or https address.' },
      ],
    });
    expect(files[FILE]).toBeUndefined();
  });

  it('takes HTTPS://docs.example/late-fees in the first box', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes('HTTPS://docs.example/late-fees', 'Late fees design');
    await setDocLink();
    expect(host.inputBoxes[0]?.rejected).toEqual([]);
    expect(host.inputBoxes.every((box) => !box.open)).toBe(true);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, links: { 'ACME-100': { url: 'HTTPS://docs.example/late-fees', name: 'Late fees design' } } });
  });

  it('fills the boxes with the address and the name there are when the link is edited', async () => {
    open({ [FILE]: LATE_FEES });
    host.answerInputBoxes('https://docs.example/late-fees-v2', 'Late fees design v2');
    await setDocLink();
    expect(host.inputBoxes.map((box) => box.value)).toEqual(['https://docs.example/late-fees', 'Late fees design']);
    expect(await docRow()).toMatchObject({ description: 'Late fees design v2', tooltip: 'https://docs.example/late-fees-v2' });
  });

  it('fills the box of the name in blank when the name was saved in blank', async () => {
    open({ [FILE]: '{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":""}}}' });
    host.answerInputBoxes('https://docs.example/late-fees', undefined);
    await setDocLink();
    expect(host.inputBoxes.map((box) => box.value)).toEqual(['https://docs.example/late-fees', '']);
  });

  it.each([
    ['the first box', [undefined]],
    ['the second box', ['https://docs.example/other', undefined]],
  ])('saves nothing with Esc in %s: the row and the file stay as they were', async (_what, answers) => {
    const files: Record<string, string> = { [FILE]: LATE_FEES };
    open(files);
    host.answerInputBoxes(...answers);
    await setDocLink();
    expect(host.inputBoxes.every((box) => !box.open)).toBe(true);
    expect(files[FILE]).toBe(LATE_FEES);
    expect(await docRow()).toMatchObject({ description: 'Late fees design', tooltip: 'https://docs.example/late-fees' });
  });

  it('creates no file with Esc in the first box of a Story with no link', async () => {
    const files: Record<string, string> = {};
    open(files);
    host.answerInputBoxes(undefined);
    await setDocLink();
    expect(files[FILE]).toBeUndefined();
    expect((await docRow())?.description).toBe('not set');
  });

  it.each([
    ['an empty address', ''],
    ['an address of only spaces', '   '],
  ])('removes the link with %s, without the second box, and the row says not set again', async (_what, address) => {
    const files: Record<string, string> = { [FILE]: LATE_FEES };
    open(files);
    host.answerInputBoxes(address);
    await setDocLink();
    expect(host.inputBoxes).toHaveLength(1);
    expect(JSON.parse(files[FILE] ?? '')).toEqual({ version: 1, links: {} });
    expect(await docRow()).toMatchObject({ description: 'not set', tooltip: '', command: 'ticketree.setDocLink' });
  });

  it('keeps the links of the other Stories, the one of a Story whose folder is gone too', async () => {
    const files: Record<string, string> = { [FILE]: '{"version":1,"links":{"ACME-900":{"url":"https://docs.example/gone","name":"Gone"}}}' };
    open(files);
    host.answerInputBoxes('https://docs.example/late-fees', '');
    await setDocLink();
    expect(JSON.parse(files[FILE] ?? '')).toEqual({
      version: 1,
      links: { 'ACME-900': { url: 'https://docs.example/gone', name: 'Gone' }, 'ACME-100': { url: 'https://docs.example/late-fees', name: '' } },
    });
  });

  it('repeats the read notice and opens no box when the file cannot be read, and the file stays as it was', async () => {
    const files: Record<string, string> = { [FILE]: 'nope' };
    open(files);
    await readView(VIEW, manifest);
    host.answerInputBoxes('https://docs.example/late-fees', 'Late fees design');
    await setDocLink();
    expect(host.inputBoxes).toEqual([]);
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([
      ['error', 'Could not read the doc links.', ['Show output']],
      ['error', 'Could not read the doc links.', ['Show output']],
    ]);
    expect(files[FILE]).toBe('nope');
  });

  it('warns with Could not save the doc link. and Show output when the save fails, writes the path and the first line of the error to the output channel, and the row stays as it was', async () => {
    const files: Record<string, string> = { [FILE]: LATE_FEES };
    open(files, undefined, new Error('EACCES: permission denied, open\nmore detail'));
    await readView(VIEW, manifest);
    host.answerInputBoxes('https://docs.example/other', 'Other');
    await setDocLink();
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
      ['error', 'Could not save the doc link.', ['Show output'], false],
    ]);
    expect(host.outputLines('Ticketree')).toEqual([`${FILE}: EACCES: permission denied, open`]);
    expect(await docRow()).toMatchObject({ description: 'Late fees design', tooltip: 'https://docs.example/late-fees' });
  });

  it('reads the tree again at once after saving, with no change on the disk reported and no return of the focus', async () => {
    open();
    await readView(VIEW, manifest);
    host.answerInputBoxes('https://docs.example/late-fees', 'Late fees design');
    await vscode.commands.executeCommand('ticketree.setDocLink', await docLinkRow());
    // No timer runs: the watcher and the focus would only read after the quiet time.
    expect((await docRow())?.description).toBe('Late fees design');
  });
});
