import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const FILE = '/workspace/z-tickets/.ticketree/titles.json';
const LATE_FEE_RULES = '{"version":1,"titles":{"ACME-400":"Late fee rules"}}';
/** An empty folder is a path that ends with `/`. */
const STORY_400 = '/workspace/z-tickets/ACME-400/';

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
    createFolder: (path) => now().createFolder(path).then(() => {
      files[`${path}/`] = '';
    }),
  };
}

function open(files: Record<string, string>): void {
  host.setWorkspaceFolders(['/workspace']);
  start(host.createContext(), { disk: liveDisk(files), git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
}

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(false);
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

async function storyLabels(): Promise<string[]> {
  return (await readView(VIEW, manifest)).rows.map((row) => row.label);
}

describe('the typed titles, read from titles.json', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the Story 400, with no issue file, as 400 Late fee rules between the Story 300 and Other folders', async () => {
    open({ [STORY_400]: '', [FILE]: LATE_FEE_RULES });
    expect(await storyLabels()).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', '400 Late fee rules', 'Other folders']);
    expect(host.messages).toEqual([]);
  });

  it('shows the Story 400 with the short key only when the file is not there, with no warning and nothing in the output channel', async () => {
    open({ [STORY_400]: '' });
    expect((await storyLabels()).slice(3, 4)).toEqual(['400']);
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('shows an edit by hand of the file at the next reading of the tree', async () => {
    const files: Record<string, string> = { [STORY_400]: '' };
    open(files);
    expect((await storyLabels())[3]).toBe('400');

    files[FILE] = '{"version":1,"titles":{"ACME-400":" Late fee rules ","ACME-100":"Fees"}}';
    await readAgain();
    expect(await storyLabels()).toEqual(['100 Fees', '200 Invoice list filters', '300 Export invoices to CSV', '400 Late fee rules', 'Other folders']);

    files[FILE] = '{"version":1,"titles":{}}';
    await readAgain();
    expect(await storyLabels()).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', '400', 'Other folders']);
  });

  it.each([
    ['invalid JSON', '{ "version": 1, ', 'not valid JSON: Expected double-quoted property name in JSON at position 16 (line 1 column 17)'],
    ['an unknown version', '{"version":2,"titles":{}}', 'unknown version 2'],
    ['titles that are not an object', '{"version":1,"titles":[]}', '"titles" is not an object'],
    ['a title that is not text', '{"version":1,"titles":{"ACME-100":3}}', 'the title of ACME-100 is not text'],
  ])('warns with a Show output button when the file has %s, keeps the Summary on every row and leaves the file as it was', async (_what, text, detail) => {
    const files = { [FILE]: text };
    open(files);
    expect(await storyLabels()).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', 'Other folders']);
    expect(host.openMessages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([['error', 'Could not read the titles.', ['Show output'], false]]);
    expect(host.outputLines('Ticketree')).toEqual([`${FILE}: ${detail}`]);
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
    expect(host.messages.map((message) => message.text)).toEqual(['Could not read the titles.', 'Could not read the titles.']);

    files[FILE] = '{"version":1,"titles":{"ACME-100":"Fees"}}';
    await readAgain();
    expect((await storyLabels())[0]).toBe('100 Fees');
    expect(host.messages.map((message) => message.text)).toEqual(['Could not read the titles.', 'Could not read the titles.']);
  });
});
