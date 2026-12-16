import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import * as vscode from 'vscode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { CLICK_OUTSIDE } from '../../sim/vscode/quick-pick.ts';
import type { ShownMessage } from '../../sim/vscode/state.ts';
import { readView } from '../../sim/host/snapshot.ts';
import type { ClaudeCliPort, DiskPort, GitPort } from '../core/ports.ts';
import { createNodeClaudeCli } from '../node/claude-cli.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { QUIET_TIME_MS } from './quiet.ts';
import { start } from './start.ts';

const SIX = EXAMPLE_REFERENCES.map(({ name }) => name);
const FIVE = SIX.filter((name) => name !== 'legacy-reports');
const SUMMARY = 'Ticketree is ready: 3 Stories, 6 Reference repos.';
const VIEWS = ['ticketree.whereAmI', 'ticketree.stories', 'ticketree.reference'];

/** Lets every promise the extension started settle: the ports of the example answer with no timer. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

interface Opening {
  context?: vscode.ExtensionContext;
  trusted?: boolean;
  claudeCliFound?: boolean;
  claudeCli?: ClaudeCliPort;
  referenceRepos?: readonly string[];
  disk?: DiskPort;
  git?: GitPort;
  folders?: string[];
  storiesFolder?: string;
}

/** Opens the workspace of the sandbox as it is, trusted, with the six Reference configured, and waits for the first readings. */
async function open(opening: Opening = {}): Promise<vscode.ExtensionContext> {
  host.setWorkspaceFolders(opening.folders ?? ['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': opening.referenceRepos ?? SIX, ...(opening.storiesFolder === undefined ? {} : { 'ticketree.storiesFolder': opening.storiesFolder }) });
  host.setWorkspaceTrusted(opening.trusted ?? true);
  const context = opening.context ?? host.createContext();
  start(context, {
    disk: opening.disk ?? createExampleDisk('/workspace'),
    git: opening.git ?? createExampleGit('/workspace'),
    gh: createExampleGh(),
    install: createMemoryInstall(),
    claudeCli: opening.claudeCli ?? createMemoryClaudeCli(opening.claudeCliFound ?? true),
    clock: createManualClock(),
  });
  await settle();
  return context;
}

/** The updates of the Reference list the extension wrote, each with the target it asked for. */
const listUpdates = () => host.configurationUpdates.filter(({ key }) => key === 'ticketree.referenceRepos');

/** The notices of the First run: the summary is the only one this ticket has. */
const summaries = (): { text: string; buttons: string[] }[] => host.messages.filter((message) => message.text.startsWith('Ticketree is ready:')).map(({ text, buttons }) => ({ text, buttons }));

/** The window closed and the same workspace opened again: nothing stays but the `workspaceState`. */
function closeWindow(context: vscode.ExtensionContext): vscode.ExtensionContext {
  for (const item of context.subscriptions) item.dispose();
  host.reset();
  host.loadConfigurationDefaults(manifest);
  return host.createContext('/extension', context);
}

describe('the First run', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('shows nothing and keeps nothing while no view of Ticketree is visible', async () => {
    const context = await open();
    expect(host.messages).toEqual([]);
    expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
  });

  it.each(VIEWS)('in the sandbox as it is, asks nothing and shows the summary once, when %s is the first view to become visible', async (view) => {
    await open();
    host.setViewVisible(view, true);
    await settle();
    for (const other of VIEWS) host.setViewVisible(other, true);
    await settle();
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
    expect(host.messages).toHaveLength(1);
  });

  it('starts at once when a view is already visible as the extension turns on', async () => {
    host.setViewVisible('ticketree.stories', true);
    await open();
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
  });

  it('adds the sentence of the Claude CLI to the summary when the CLI is not found', async () => {
    host.setViewVisible('ticketree.stories', true);
    await open({ claudeCliFound: false });
    expect(summaries()).toEqual([{ text: `${SUMMARY} Claude CLI not found: sessions need it.`, buttons: ['Open settings'] }]);
  });

  it('opens the settings filtered on the ones of Ticketree with Open settings', async () => {
    host.setViewVisible('ticketree.stories', true);
    await open();
    host.answer(host.messages[0]!, 'Open settings');
    await settle();
    expect(host.executedCommands).toContainEqual({ command: 'workbench.action.openSettings', args: ['@ext:luanrem.ticketree'] });
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('opens nothing when the summary is closed without its button', async () => {
    host.setViewVisible('ticketree.stories', true);
    await open();
    host.answer(host.messages[0]!, undefined);
    await settle();
    expect(host.executedCommands.map(({ command }) => command)).not.toContain('workbench.action.openSettings');
  });

  it('counts as done when the summary appears, before it is closed', async () => {
    host.setViewVisible('ticketree.stories', true);
    const context = await open();
    expect(host.openMessages.map(({ text }) => text)).toEqual([SUMMARY]);
    expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
  });

  it('shows nothing in a second activation of the same workspace after the summary', async () => {
    host.setViewVisible('ticketree.stories', true);
    const first = await open();
    const reopened = closeWindow(first);
    host.setViewVisible('ticketree.stories', true);
    await open({ context: reopened });
    host.setViewVisible('ticketree.reference', true);
    await settle();
    expect(host.messages).toEqual([]);
  });

  it('in the sandbox, where z-tickets is there, asks nothing about the Stories folder and leaves its setting as it was', async () => {
    host.setViewVisible('ticketree.stories', true);
    await open();
    expect(host.messages.map(({ text }) => text)).toEqual([SUMMARY]);
    expect(host.openDialogs).toEqual([]);
    expect(vscode.workspace.getConfiguration('ticketree').inspect('storiesFolder')?.workspaceValue).toBeUndefined();
  });

  describe('without the Stories folder', () => {
    const NOTICE = 'No Stories folder found in this workspace.';
    const OUTSIDE = 'Choose a folder inside the workspace.';
    /** The workspace of the sandbox with no z-tickets, and whatever else the test puts there. */
    const withoutStories = (extraFiles: Record<string, string> = {}): DiskPort => createExampleDisk('/workspace', extraFiles, ['z-tickets']);
    const folderNotices = (): ShownMessage[] => host.messages.filter(({ text }) => text === NOTICE);
    const savedFolder = (): unknown => vscode.workspace.getConfiguration('ticketree').inspect('storiesFolder')?.workspaceValue;
    /** Acts as the user answering the notice of the Stories folder, the only one open, and lets the flow go on. */
    const answerNotice = async (choice: string | undefined): Promise<void> => {
      host.answer(folderNotices().find(({ open: shown }) => shown)!, choice);
      await settle();
    };

    it('shows the notice with Create z-tickets and Choose folder…, in that order', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ disk: withoutStories() });
      expect(host.messages.map(({ severity, text, buttons, modal }) => ({ severity, text, buttons, modal }))).toEqual([{ severity: 'info', text: NOTICE, buttons: ['Create z-tickets', 'Choose folder…'], modal: false }]);
    });

    it('names the first button after the value of ticketree.storiesFolder', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ storiesFolder: 'work-items' });
      expect(folderNotices().map(({ buttons }) => buttons)).toEqual([['Create work-items', 'Choose folder…']]);
    });

    it('writes the line of the notice and stops, as with the notice closed, when VS Code does not show it', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.failNotices('no notices here\nmore');
      const context = await open({ disk: withoutStories(), referenceRepos: [] });
      expect(host.outputLines('Ticketree')).toContain('Could not show a notice: no notices here');
      expect(host.openDialogs).toEqual([]);
      expect(host.quickPicks).toEqual([]);
      expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
    });

    it('takes a file with the name of the folder as a missing folder', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ disk: withoutStories({ '/workspace/z-tickets': 'not a folder' }) });
      expect(folderNotices()).toHaveLength(1);
    });

    it('stops with nothing else and the setting as it was when the notice is closed, and asks again in a new activation, not when the view opens again', async () => {
      host.setViewVisible('ticketree.stories', true);
      const first = await open({ disk: withoutStories(), referenceRepos: [] });
      await answerNotice(undefined);
      expect(host.messages.map(({ text }) => text)).toEqual([NOTICE]);
      expect(host.openDialogs).toEqual([]);
      expect(host.quickPicks).toEqual([]);
      expect(savedFolder()).toBeUndefined();
      expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');

      host.setViewVisible('ticketree.stories', false);
      await settle();
      host.setViewVisible('ticketree.stories', true);
      await settle();
      expect(folderNotices()).toHaveLength(1);

      const reopened = closeWindow(first);
      host.setViewVisible('ticketree.stories', true);
      await open({ context: reopened, disk: withoutStories(), referenceRepos: [] });
      expect(folderNotices().map(({ open: shown }) => shown)).toEqual([true]);
    });

    it('creates the empty folder with Create z-tickets, leaves the setting as it was, and the summary counts its 0 Stories', async () => {
      const disk = withoutStories();
      host.setViewVisible('ticketree.stories', true);
      const context = await open({ disk });
      await answerNotice('Create z-tickets');
      expect(await disk.isDirectory('/workspace/z-tickets')).toBe(true);
      expect(savedFolder()).toBeUndefined();
      expect((await readView('ticketree.stories', manifest)).message).toBe('No Stories found in z-tickets.');
      expect(summaries()).toEqual([{ text: 'Ticketree is ready: 0 Stories, 6 Reference repos.', buttons: ['Open settings'] }]);
      expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
    });

    it('goes on to the picker of Reference repos after Create z-tickets when the list is empty', async () => {
      const disk = withoutStories();
      host.setViewVisible('ticketree.stories', true);
      host.answerQuickPicks(FIVE);
      await open({ disk, referenceRepos: [] });
      await answerNotice('Create z-tickets');
      expect(await disk.isDirectory('/workspace/z-tickets')).toBe(true);
      expect(await disk.list('/workspace/z-tickets')).toEqual([]);
      expect(host.quickPicks.map(({ title, items }) => ({ title, items: items.map(({ label }) => label) }))).toEqual([{ title: 'Choose Reference repos', items: SIX }]);
      expect(summaries()).toEqual([{ text: 'Ticketree is ready: 0 Stories, 5 Reference repos.', buttons: ['Open settings'] }]);
    });

    it('creates the folders above it with Create work/items when ticketree.storiesFolder has a /', async () => {
      const disk = withoutStories();
      host.setViewVisible('ticketree.stories', true);
      await open({ disk, referenceRepos: [], storiesFolder: 'work/items' });
      await answerNotice('Create work/items');
      expect(await disk.isDirectory('/workspace/work/items')).toBe(true);
      expect(await disk.list('/workspace/work/items')).toEqual([]);
      expect(host.quickPicks.map(({ title }) => title)).toEqual(['Choose Reference repos']);
    });

    it('shows the error with Show output, writes the path and the first line of the failure, and stops when the folder cannot be created', async () => {
      const disk = withoutStories();
      const failing: DiskPort = { ...disk, createFolder: () => Promise.reject(new Error('EACCES: permission denied, mkdir\nmore')) };
      host.setViewVisible('ticketree.stories', true);
      const first = await open({ disk: failing, referenceRepos: [] });
      await answerNotice('Create z-tickets');
      expect(host.messages.filter(({ text }) => text !== NOTICE).map(({ severity, text, buttons }) => ({ severity, text, buttons }))).toEqual([{ severity: 'error', text: 'Could not create z-tickets.', buttons: ['Show output'] }]);
      expect(host.outputLines('Ticketree')).toContain('/workspace/z-tickets: EACCES: permission denied, mkdir');
      expect(host.quickPicks).toEqual([]);
      expect(summaries()).toEqual([]);
      expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');

      host.setViewVisible('ticketree.stories', false);
      await settle();
      host.setViewVisible('ticketree.stories', true);
      await settle();
      expect(folderNotices()).toHaveLength(1);

      const reopened = closeWindow(first);
      host.setViewVisible('ticketree.stories', true);
      await open({ context: reopened, disk: withoutStories(), referenceRepos: [] });
      expect(folderNotices().map(({ open: shown }) => shown)).toEqual([true]);
    });

    it('opens the folder dialog on the workspace root with Choose folder…, for one folder and folders only, with its title and its button', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ disk: withoutStories() });
      await answerNotice('Choose folder…');
      expect(host.openDialogs).toEqual([
        { title: 'Choose the Stories folder', openLabel: 'Use as Stories folder', canSelectFiles: false, canSelectFolders: true, canSelectMany: false, defaultPath: '/workspace', answer: undefined, open: true },
      ]);
    });

    it('writes the line of the folder dialog and stops, as with the dialog cancelled, when VS Code does not open it', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.failOpenDialogs('no dialogs here\nmore');
      const context = await open({ disk: withoutStories(), referenceRepos: [] });
      await answerNotice('Choose folder…');
      expect(host.outputLines('Ticketree')).toEqual(['Could not open the folder dialog: no dialogs here']);
      expect(host.messages.map(({ text }) => text)).toEqual([NOTICE]);
      expect(host.quickPicks).toEqual([]);
      expect(savedFolder()).toBeUndefined();
      expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
    });

    it('saves the folder chosen in the settings of the workspace, and the Stories view and the summary read it', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerOpenDialogs('/workspace/work-items');
      const context = await open({ disk: withoutStories({ '/workspace/work-items/ACME-500/': '' }) });
      await answerNotice('Choose folder…');
      expect(savedFolder()).toBe('work-items');
      expect((await readView('ticketree.stories', manifest)).rows.map(({ label }) => label)).toEqual(['500']);
      expect(summaries()).toEqual([{ text: 'Ticketree is ready: 1 Story, 6 Reference repos.', buttons: ['Open settings'] }]);
      expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
    });

    it('watches the folder chosen: a Story made in it afterwards shows in the Stories view, with no return of the focus', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerOpenDialogs('/workspace/work-items');
      const disk = withoutStories({ '/workspace/work-items/ACME-500/': '' });
      await open({ disk });
      await answerNotice('Choose folder…');
      expect(host.fireWatchers('created', '/workspace/z-tickets/ACME-400')).toBe(0);

      await disk.createFolder('/workspace/work-items/ACME-400');
      expect(host.fireWatchers('created', '/workspace/work-items/ACME-400')).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, QUIET_TIME_MS + 50));
      await settle();
      expect((await readView('ticketree.stories', manifest)).rows.map(({ label }) => label)).toEqual(['400', '500']);
    });

    it('saves a deeper folder with / between the folders', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerOpenDialogs('/workspace/work/items');
      await open({ disk: withoutStories({ '/workspace/work/items/': '' }) });
      await answerNotice('Choose folder…');
      expect(savedFolder()).toBe('work/items');
    });

    it('shows the notice of a folder inside the workspace, with no button, and opens the dialog again without waiting for it, for the workspace root and a folder outside it', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerOpenDialogs('/workspace', '/elsewhere/z-tickets', '/workspace/work-items');
      await open({ disk: withoutStories({ '/workspace/work-items/': '' }) });
      await answerNotice('Choose folder…');
      expect(host.messages.filter(({ text }) => text === OUTSIDE).map(({ severity, buttons, open: shown }) => ({ severity, buttons, shown }))).toEqual([
        { severity: 'info', buttons: [], shown: true },
        { severity: 'info', buttons: [], shown: true },
      ]);
      expect(host.openDialogs).toHaveLength(3);
      expect(savedFolder()).toBe('work-items');
    });

    it('saves nothing for the workspace root or a folder outside it', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerOpenDialogs('/workspace', '/elsewhere/z-tickets');
      await open({ disk: withoutStories() });
      await answerNotice('Choose folder…');
      expect(host.openDialogs.map(({ open: shown }) => shown)).toEqual([false, false, true]);
      expect(savedFolder()).toBeUndefined();
    });

    it('stops with nothing else and the setting as it was when the dialog is cancelled, and asks again in a new activation, not when the view opens again', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerOpenDialogs(undefined);
      const first = await open({ disk: withoutStories(), referenceRepos: [] });
      await answerNotice('Choose folder…');
      expect(host.messages.map(({ text }) => text)).toEqual([NOTICE]);
      expect(host.quickPicks).toEqual([]);
      expect(savedFolder()).toBeUndefined();
      expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');

      host.setViewVisible('ticketree.stories', false);
      await settle();
      host.setViewVisible('ticketree.stories', true);
      await settle();
      expect(host.openDialogs).toHaveLength(1);
      expect(folderNotices()).toHaveLength(1);

      const reopened = closeWindow(first);
      host.setViewVisible('ticketree.stories', true);
      await open({ context: reopened, disk: withoutStories(), referenceRepos: [] });
      expect(folderNotices().map(({ open: shown }) => shown)).toEqual([true]);
    });

    it('shows the error of the settings, writes its line and stops with no summary when the Stories folder cannot be saved', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerOpenDialogs('/workspace/work-items');
      host.failConfigurationUpdates('EACCES: permission denied\nmore', 'ticketree.storiesFolder');
      const context = await open({ disk: withoutStories({ '/workspace/work-items/': '' }), referenceRepos: [] });
      await answerNotice('Choose folder…');
      expect(host.messages.filter(({ text }) => text !== NOTICE).map(({ severity, text, buttons }) => ({ severity, text, buttons }))).toEqual([{ severity: 'error', text: 'Could not save the workspace settings.', buttons: ['Show output'] }]);
      expect(host.outputLines('Ticketree')).toContain('Could not update the settings of the workspace: EACCES: permission denied');
      expect(host.quickPicks).toEqual([]);
      expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
    });

    describe('with the Reference list filled', () => {
      const locks = (): Record<string, unknown> => vscode.workspace.getConfiguration('files').inspect<Record<string, unknown>>('readonlyInclude')?.workspaceValue ?? {};
      const labels = (): Record<string, unknown> => vscode.workspace.getConfiguration('workbench.editor.customLabels').inspect<Record<string, unknown>>('patterns')?.workspaceValue ?? {};

      it('shows the notice, and before the answer there is no z-tickets and no Reference repo has a lock or a tab label', async () => {
        const disk = withoutStories();
        host.setViewVisible('ticketree.stories', true);
        await open({ disk });
        await settle();
        expect(folderNotices().map(({ open: shown }) => shown)).toEqual([true]);
        expect(await disk.isDirectory('/workspace/z-tickets')).toBe(false);
        expect([locks(), labels()]).toEqual([{}, {}]);
      });

      it('gives the Reference repos their locks and tab labels after Create z-tickets', async () => {
        const disk = withoutStories();
        host.setViewVisible('ticketree.stories', true);
        await open({ disk });
        await answerNotice('Create z-tickets');
        await vi.waitFor(() => expect(locks()).toMatchObject({ 'billing-api/**': true, 'web-app/**': true }));
        expect(labels()).toMatchObject({ 'workspace/billing-api/**': '${filename}.${extname} · REF/billing-api' });
        expect(await disk.tryReadText('/workspace/z-tickets/.ticketree/vscode-settings.json')).toMatchObject({ kind: 'text' });
      });

      it('keeps the registry in work-items/.ticketree after Choose folder… with work-items, and there is no z-tickets', async () => {
        const disk = withoutStories({ '/workspace/work-items/': '' });
        host.setViewVisible('ticketree.stories', true);
        host.answerOpenDialogs('/workspace/work-items');
        await open({ disk });
        await answerNotice('Choose folder…');
        await vi.waitFor(() => expect(locks()).toMatchObject({ 'billing-api/**': true }));
        expect(await disk.tryReadText('/workspace/work-items/.ticketree/vscode-settings.json')).toMatchObject({ kind: 'text' });
        expect(await disk.isDirectory('/workspace/z-tickets')).toBe(false);
      });
    });
  });

  it('does not run with no folder open in VS Code', async () => {
    host.setViewVisible('ticketree.stories', true);
    const context = await open({ folders: [] });
    expect(host.messages).toEqual([]);
    expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
  });

  it('shows nothing in Restricted Mode, and starts when the workspace is trusted, with a view visible', async () => {
    host.setViewVisible('ticketree.stories', true);
    const context = await open({ trusted: false });
    expect(host.messages).toEqual([]);
    expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
    host.grantWorkspaceTrust();
    await settle();
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
  });

  it('waits after the trust for a view to become visible', async () => {
    await open({ trusted: false });
    host.grantWorkspaceTrust();
    await settle();
    expect(host.messages).toEqual([]);
    host.setViewVisible('ticketree.reference', true);
    await settle();
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
  });

  it('writes the line of the workspaceState to the output channel when it cannot keep that the First run is done, and shows the summary', async () => {
    host.setViewVisible('ticketree.stories', true);
    host.failWorkspaceState('EACCES: permission denied\nmore');
    await open();
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
    expect(host.outputLines('Ticketree')).toContain('ticketree.firstRunDone: EACCES: permission denied');
  });

  it('writes the line of the Stories folder to the output channel when it cannot be read, shows nothing, keeps nothing, and tries again in a new activation', async () => {
    const exampleDisk = createExampleDisk('/workspace');
    // With the registry there, the sync of the settings does not ask for the folder: only the First run meets the failure.
    await exampleDisk.writeText('/workspace/z-tickets/.ticketree/vscode-settings.json', JSON.stringify({ version: 1, customLabels: {}, readonlyInclude: {} }));
    const failingDisk: DiskPort = { ...exampleDisk, isDirectory: (path) => (path === '/workspace/z-tickets' ? Promise.reject(new Error('EACCES: permission denied\nmore')) : exampleDisk.isDirectory(path)) };
    host.setViewVisible('ticketree.stories', true);
    const first = await open({ disk: failingDisk });
    expect(host.outputLines('Ticketree')).toContain('Could not read z-tickets: EACCES: permission denied');
    expect(host.messages).toEqual([]);
    expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');

    const reopened = closeWindow(first);
    host.setViewVisible('ticketree.stories', true);
    await open({ context: reopened });
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
  });

  it('writes the line of a setup that could not finish when something else than the look at the Stories folder fails, shows nothing, keeps nothing, and tries again in a new activation', async () => {
    host.setViewVisible('ticketree.stories', true);
    const first = await open({ claudeCli: { isFound: () => Promise.reject(new Error('spawn claude EACCES\nmore')) } });
    expect(host.outputLines('Ticketree')).toContain('Could not finish the setup: spawn claude EACCES');
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith('Could not read'))).toEqual([]);
    expect(host.messages).toEqual([]);
    expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');

    const reopened = closeWindow(first);
    host.setViewVisible('ticketree.stories', true);
    await open({ context: reopened });
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
  });

  it('writes the line of the notice to the output channel when the summary cannot be shown, and counts as done, since the summary was asked for', async () => {
    host.setViewVisible('ticketree.stories', true);
    host.failNotices('no notices here\nmore');
    const context = await open();
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toContain('Could not show a notice: no notices here');
    expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
  });

  describe('with the Reference list empty', () => {
    const PICKER = 'Choose Reference repos';
    const pickers = () => host.quickPicks.filter(({ title }) => title === PICKER);
    const savedList = (): unknown => vscode.workspace.getConfiguration('ticketree').inspect('referenceRepos')?.workspaceValue;
    /** The entries of the Reference in the settings of the workspace: the locks and the patterns of the tab labels of the six folders. */
    const referenceEntries = (): string[] => {
      const locks = Object.keys(vscode.workspace.getConfiguration('files').inspect<Record<string, unknown>>('readonlyInclude')?.workspaceValue ?? {});
      const labels = Object.keys(vscode.workspace.getConfiguration('workbench.editor.customLabels').inspect<Record<string, unknown>>('patterns')?.workspaceValue ?? {});
      return [...locks, ...labels].filter((entry) => SIX.some((name) => entry.startsWith(`${name}/`) || entry.startsWith(`workspace/${name}/`)));
    };

    it('opens the picker Choose Reference repos with the six clones of the sandbox, in order, only the name, all checked, which clicking outside does not close', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ referenceRepos: [] });
      expect(pickers().map(({ placeholder, items, canSelectMany, ignoreFocusOut, checked, open: shown }) => ({ placeholder, items, canSelectMany, ignoreFocusOut, checked, shown }))).toEqual([
        {
          placeholder: 'Checked repos get a lock and follow their default branch',
          items: SIX.map((label) => ({ label, description: undefined })),
          canSelectMany: true,
          ignoreFocusOut: true,
          checked: SIX,
          shown: true,
        },
      ]);
    });

    it('locks nothing and writes no tab label of a Reference before the picker is confirmed', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ referenceRepos: [] });
      // The Reference view is read, and the time a change of the list waits for is over: the picker is still open.
      await readView('ticketree.reference', manifest);
      await new Promise((resolve) => setTimeout(resolve, QUIET_TIME_MS + 50));
      expect(pickers().map(({ open: shown }) => shown)).toEqual([true]);
      expect(referenceEntries()).toEqual([]);
    });

    it('saves the other five in the settings of the workspace, in order, when legacy-reports is unchecked, and shows the summary with them', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerQuickPicks(FIVE);
      const context = await open({ referenceRepos: [] });
      await settle();
      expect(savedList()).toEqual(FIVE);
      expect(listUpdates()).toEqual([{ key: 'ticketree.referenceRepos', value: FIVE, target: vscode.ConfigurationTarget.Workspace }]);
      expect(summaries()).toEqual([{ text: 'Ticketree is ready: 3 Stories, 5 Reference repos.', buttons: ['Open settings'] }]);
      expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
      // Only then the five get their lock, from the reading of the Reference that the new list starts, a moment after it.
      await vi.waitFor(() => expect(vscode.workspace.getConfiguration('files').inspect('readonlyInclude')?.workspaceValue).toEqual(Object.fromEntries(FIVE.map((name) => [`${name}/**`, true]))));
    });

    it('stays open when clicked outside, and takes the answer that comes after', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerQuickPicks(CLICK_OUTSIDE, FIVE);
      await open({ referenceRepos: [] });
      expect(savedList()).toEqual(FIVE);
    });

    it('keeps the list empty with Esc, shows no summary, and asks again in a new activation, not when the view opens again', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerQuickPicks(undefined);
      const first = await open({ referenceRepos: [] });
      expect(savedList()).toEqual([]);
      expect(listUpdates()).toEqual([]);
      expect(host.messages).toEqual([]);
      expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
      expect((await readView('ticketree.reference', manifest)).welcome[0]).toEqual({ text: 'No Reference repos configured.' });

      host.setViewVisible('ticketree.stories', false);
      await settle();
      host.setViewVisible('ticketree.stories', true);
      await settle();
      expect(pickers()).toHaveLength(1);

      const reopened = closeWindow(first);
      host.setViewVisible('ticketree.stories', true);
      await open({ context: reopened, referenceRepos: [] });
      expect(pickers().map(({ open: shown }) => shown)).toEqual([true]);
    });

    it('counts the picker confirmed with nothing checked as an answer: the list stays empty and the summary says 0 Reference repos', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerQuickPicks([]);
      const context = await open({ referenceRepos: [] });
      expect(savedList()).toEqual([]);
      expect(summaries()).toEqual([{ text: 'Ticketree is ready: 3 Stories, 0 Reference repos.', buttons: ['Open settings'] }]);
      expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
    });

    it('opens no picker with no clone in the workspace root, and the summary says 0 Reference repos', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ referenceRepos: [], disk: createExampleDisk('/workspace', {}, SIX) });
      expect(host.quickPicks).toEqual([]);
      expect(summaries()).toEqual([{ text: 'Ticketree is ready: 3 Stories, 0 Reference repos.', buttons: ['Open settings'] }]);
    });

    it('writes a line to the output channel when the workspace root cannot be listed for the picker, shows nothing, keeps nothing, and tries again in a new activation', async () => {
      const exampleDisk = createExampleDisk('/workspace');
      const failingDisk: DiskPort = { ...exampleDisk, list: (path) => (path === '/workspace' ? Promise.reject(new Error('EACCES: permission denied\nmore')) : exampleDisk.list(path)) };
      host.setViewVisible('ticketree.stories', true);
      const first = await open({ referenceRepos: [], disk: failingDisk });
      expect(host.outputLines('Ticketree')).toContain('Could not read /workspace: EACCES: permission denied');
      expect(host.messages).toEqual([]);
      expect(host.quickPicks).toEqual([]);
      expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');

      const reopened = closeWindow(first);
      host.setViewVisible('ticketree.stories', true);
      await open({ context: reopened, referenceRepos: [] });
      expect(pickers().map(({ open: shown }) => shown)).toEqual([true]);
    });

    it('writes a line for each clone git could not be asked about, opens no picker, and goes on to the summary with 0 Reference repos', async () => {
      const exampleGit = createExampleGit('/workspace');
      const clones = SIX.map((name) => `/workspace/${name}`);
      const failingGit: GitPort = { ...exampleGit, isWorktreeRoot: (path) => (clones.includes(path) ? Promise.resolve({ root: false, problem: 'spawn git ENOENT' }) : exampleGit.isWorktreeRoot(path)) };
      host.setViewVisible('ticketree.stories', true);
      const context = await open({ referenceRepos: [], git: failingGit });
      expect(host.outputLines('Ticketree')).toEqual(expect.arrayContaining(clones.map((path) => `${path}: spawn git ENOENT`)));
      expect(host.quickPicks).toEqual([]);
      expect(summaries()).toEqual([{ text: 'Ticketree is ready: 3 Stories, 0 Reference repos.', buttons: ['Open settings'] }]);
      expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
    });

    it('shows the error of the settings, writes its line and stops with no summary when the list cannot be saved', async () => {
      host.setViewVisible('ticketree.stories', true);
      host.answerQuickPicks(FIVE);
      host.failConfigurationUpdates('EACCES: permission denied\nmore', 'ticketree.referenceRepos');
      const context = await open({ referenceRepos: [] });
      expect(host.messages.map(({ text, buttons }) => ({ text, buttons }))).toEqual([{ text: 'Could not save the workspace settings.', buttons: ['Show output'] }]);
      expect(host.outputLines('Ticketree')).toContain('Could not update the settings of the workspace: EACCES: permission denied');
      expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
    });
  });

  it('opens no picker with the Reference list filled', async () => {
    host.setViewVisible('ticketree.stories', true);
    await open();
    expect(host.quickPicks).toEqual([]);
  });

  describe('Run setup again and Choose repos…', () => {
    const savedList = (): unknown => vscode.workspace.getConfiguration('ticketree').inspect('referenceRepos')?.workspaceValue;
    /** The items of each picker, and the ones checked: as it opened while it is open, as it was confirmed once answered. */
    const checkedOf = () => host.quickPicks.map(({ items, checked }) => ({ items: items.map(({ label }) => label), checked }));
    /** Calls a command as the palette or a button does, and lets the flow go on. */
    const run = async (command: string): Promise<void> => {
      void vscode.commands.executeCommand(command);
      await settle();
    };

    it('opens the picker with Run setup again after the First run is done, with no question about z-tickets, and the list as it is: the five checked and legacy-reports unchecked', async () => {
      host.setViewVisible('ticketree.stories', true);
      await open({ referenceRepos: FIVE });
      expect(summaries().map(({ text }) => text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos.']);
      await run('ticketree.runSetupAgain');
      expect(host.messages.filter(({ text }) => text === 'No Stories folder found in this workspace.')).toEqual([]);
      expect(checkedOf()).toEqual([{ items: SIX, checked: FIVE }]);
    });

    it('saves the list confirmed in the picker of Run setup again and ends with the summary, with the First run still done', async () => {
      host.setViewVisible('ticketree.stories', true);
      const context = await open({ referenceRepos: FIVE });
      host.answerQuickPicks(SIX);
      await run('ticketree.runSetupAgain');
      expect(savedList()).toEqual(SIX);
      expect(summaries().map(({ text }) => text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos.', SUMMARY]);
      expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
    });

    it('asks for the Stories folder with Run setup again only when it is missing', async () => {
      await open({ disk: createExampleDisk('/workspace', {}, ['z-tickets']), referenceRepos: [] });
      await run('ticketree.runSetupAgain');
      expect(host.messages.map(({ text, buttons }) => ({ text, buttons }))).toEqual([{ text: 'No Stories folder found in this workspace.', buttons: ['Create z-tickets', 'Choose folder…'] }]);
    });

    it('keeps payments-api, missing from the disk, out of the picker and in the list when the picker of Run setup again is confirmed', async () => {
      host.answerQuickPicks(FIVE);
      await open({ referenceRepos: ['payments-api', ...FIVE] });
      await run('ticketree.runSetupAgain');
      expect(host.quickPicks.map(({ items }) => items.map(({ label }) => label))).toEqual([SIX]);
      expect(savedList()).toEqual(['admin-tools', 'billing-api', 'docs-site', 'payments-api', 'shared-types', 'web-app']);
      expect(summaries().map(({ text }) => text)).toEqual(['Ticketree is ready: 3 Stories, 6 Reference repos.']);
    });

    it('shows Choose repos… below the text of the empty Reference view, in the place of Open settings', async () => {
      await open({ referenceRepos: [] });
      expect((await readView('ticketree.reference', manifest)).welcome).toEqual([{ text: 'No Reference repos configured.' }, { text: 'Choose repos…', command: 'ticketree.chooseReferenceRepos' }]);
    });

    it('opens the same picker with Choose repos…, all checked with the list empty', async () => {
      await open({ referenceRepos: [] });
      await run('ticketree.chooseReferenceRepos');
      expect(host.quickPicks.map(({ title, placeholder, canSelectMany, ignoreFocusOut }) => ({ title, placeholder, canSelectMany, ignoreFocusOut }))).toEqual([
        { title: 'Choose Reference repos', placeholder: 'Checked repos get a lock and follow their default branch', canSelectMany: true, ignoreFocusOut: true },
      ]);
      expect(checkedOf()).toEqual([{ items: SIX, checked: SIX }]);
    });

    it('opens the picker of Choose repos… with the list as it is, when the list is filled', async () => {
      await open({ referenceRepos: ['payments-api', 'web-app'] });
      await run('ticketree.chooseReferenceRepos');
      expect(checkedOf()).toEqual([{ items: SIX, checked: ['web-app'] }]);
    });

    it('saves the list confirmed in the picker of Choose repos… with no summary, and the Reference view shows the repos, without counting the First run as done', async () => {
      host.answerQuickPicks(FIVE);
      const context = await open({ referenceRepos: [] });
      await run('ticketree.chooseReferenceRepos');
      expect(savedList()).toEqual(FIVE);
      expect(host.messages).toEqual([]);
      expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
      await vi.waitFor(async () => expect((await readView('ticketree.reference', manifest)).rows.map(({ label }) => label)).toEqual(['admin-tools', 'up to date']));
    });

    it('changes nothing when the picker of Choose repos… is closed with Esc', async () => {
      host.answerQuickPicks(undefined);
      await open({ referenceRepos: [] });
      await run('ticketree.chooseReferenceRepos');
      expect(savedList()).toEqual([]);
      expect(listUpdates()).toEqual([]);
      expect(host.messages).toEqual([]);
      expect((await readView('ticketree.reference', manifest)).welcome[0]).toEqual({ text: 'No Reference repos configured.' });
    });

    it('shows the notice No git repos in this workspace., with no button, and opens no picker with Choose repos… in a workspace root with no clone', async () => {
      await open({ referenceRepos: [], disk: createExampleDisk('/workspace', {}, SIX) });
      await run('ticketree.chooseReferenceRepos');
      expect(host.messages.map(({ severity, text, buttons }) => ({ severity, text, buttons }))).toEqual([{ severity: 'info', text: 'No git repos in this workspace.', buttons: [] }]);
      expect(host.quickPicks).toEqual([]);
    });

    it('does nothing when the First run, Run setup again or Choose repos… is called again while one has a question open', async () => {
      const context = await open({ referenceRepos: [] });
      await run('ticketree.chooseReferenceRepos');
      expect(host.quickPicks.map(({ open: shown }) => shown)).toEqual([true]);
      await run('ticketree.chooseReferenceRepos');
      await run('ticketree.runSetupAgain');
      host.setViewVisible('ticketree.stories', true);
      await settle();
      expect(host.quickPicks).toHaveLength(1);
      expect(host.messages).toEqual([]);
      expect(context.workspaceState.keys()).not.toContain('ticketree.firstRunDone');
    });

    it('runs again once the flow with a question open ended', async () => {
      host.answerQuickPicks(undefined);
      await open({ referenceRepos: [] });
      await run('ticketree.chooseReferenceRepos');
      host.answerQuickPicks(FIVE);
      await run('ticketree.runSetupAgain');
      expect(host.quickPicks).toHaveLength(2);
      expect(savedList()).toEqual(FIVE);
      expect(summaries().map(({ text }) => text)).toEqual(['Ticketree is ready: 3 Stories, 5 Reference repos.']);
    });

    it('does nothing with no folder open in VS Code', async () => {
      await open({ folders: [] });
      await run('ticketree.runSetupAgain');
      await run('ticketree.chooseReferenceRepos');
      expect(host.messages).toEqual([]);
      expect(host.quickPicks).toEqual([]);
    });
  });
});

describe('the First run, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;
  let home: string;

  /** Every file and folder below the folder of the test, the workspace and the home folder, relative to it, a folder with a / at the end. */
  const everything = async (): Promise<string[]> =>
    (await readdir(folder, { recursive: true, withFileTypes: true })).map((entry) => `${relative(folder, join(entry.parentPath, entry.name))}${entry.isDirectory() ? '/' : ''}`).sort();

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-first-run-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
    home = join(folder, 'home');
    await mkdir(home);
  });

  afterAll(async () => {
    await turnedOn.turnOff();
    await rm(folder, { recursive: true, force: true });
  });

  afterEach(async () => {
    await turnedOn.turnOff();
  });

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('writes only in the settings and the state of the workspace, but for the folder Create work-items made and the record of the Reference in it: nothing new in the repos, the Stories folder or the home folder', async () => {
    const before = await everything();
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': [], 'ticketree.storiesFolder': 'work-items' });
    host.setViewVisible('ticketree.stories', true);
    host.answerQuickPicks(FIVE);
    const context = host.createContext();
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    turnedOn.start(context, {
      disk: createNodeDisk(),
      git: fetchedAt(git),
      gh: createExampleGh(),
      install: createMemoryInstall(),
      claudeCli: createNodeClaudeCli({ command: 'claude', path: '', home, platform: 'linux' }),
      clock: createManualClock(),
    });
    await vi.waitFor(() => expect(host.messages.map(({ text }) => text)).toContain('No Stories folder found in this workspace.'));
    host.answer(host.messages.find(({ text }) => text === 'No Stories folder found in this workspace.')!, 'Create work-items');
    await vi.waitFor(() => expect(host.messages.map(({ text }) => text)).toContain('Ticketree is ready: 0 Stories, 5 Reference repos. Claude CLI not found: sessions need it.'));
    expect(vscode.workspace.getConfiguration('ticketree').inspect('referenceRepos')?.workspaceValue).toEqual(FIVE);
    expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
    await vi.waitFor(async () => expect(await everything()).toContain('sandbox/workspace/work-items/.ticketree/vscode-settings.json'), { timeout: 5000 });
    await turnedOn.turnOff();
    const after = await everything();
    expect(after.filter((path) => !before.includes(path))).toEqual(['sandbox/workspace/work-items/', 'sandbox/workspace/work-items/.ticketree/', 'sandbox/workspace/work-items/.ticketree/vscode-settings.json']);
    expect(before.filter((path) => !after.includes(path))).toEqual([]);
  });
});
