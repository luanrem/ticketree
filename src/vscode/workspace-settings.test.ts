import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GitPort } from '../core/ports.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const PATTERNS = 'workbench.editor.customLabels.patterns';
const READONLY = 'files.readonlyInclude';
const SETTINGS_FILE = '/workspace/.vscode/settings.json';
const REGISTRY = '/workspace/z-tickets/.ticketree/vscode-settings.json';
const UNSAVED_TEXT = 'Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.';
const UNSAVED_LINE = `${SETTINGS_FILE}: unsaved changes`;
const VSCODE_TEXT = 'Unable to write into workspace settings because the file has unsaved changes. Please save the workspace settings file first and then try again.';

const workspaceLabels = (): unknown => vscode.workspace.getConfiguration('workbench.editor.customLabels').inspect('patterns')?.workspaceValue;
const workspaceLocks = (): unknown => vscode.workspace.getConfiguration('files').inspect('readonlyInclude')?.workspaceValue;
const messageTexts = (): string[] => host.messages.map((message) => message.text);
const outputLines = (): string[] => host.outputLines('Ticketree');

/** What the example workspace is read through: the registry writes and the calls that read the Stories folder are counted. */
function countingPorts(): { disk: DiskPort; git: GitPort; registryWrites: () => number; treeReadings: () => number } {
  const disk = createExampleDisk('/workspace');
  const git = createExampleGit('/workspace');
  let registryWrites = 0;
  let treeReadings = 0;
  return {
    disk: {
      ...disk,
      writeText(path, text) {
        if (path === REGISTRY) registryWrites++;
        return disk.writeText(path, text);
      },
    },
    git: {
      ...git,
      isWorktreeRoot(path) {
        treeReadings++;
        return git.isWorktreeRoot(path);
      },
    },
    registryWrites: () => registryWrites,
    treeReadings: () => treeReadings,
  };
}

/** Starts the extension and waits for its first reading of the Stories folder and of the Reference, which is when the settings are written. */
async function open(ports = countingPorts(), folders = ['/workspace'], list: string[] = ['billing-api', 'web-app']) {
  host.setWorkspaceFolders(folders);
  host.setConfiguration({ 'ticketree.referenceRepos': list });
  const api = start(host.createContext(), { disk: ports.disk, git: ports.git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.storyKeys();
  await readView('ticketree.reference', manifest);
  return ports;
}

/** Acts as the return of the focus of the window, which reads both again, and waits for the readings. Needs fake timers. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(false);
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

/** Lets the write that a save of the file started finish. Needs fake timers. */
const settle = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(100);
};

describe('the settings of the workspace, with the settings file open and unsaved', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives one notice and one output line, and nothing more, when the writes of both settings are refused with the file unsaved in three readings', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    await readAgain();
    await readAgain();
    expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', UNSAVED_TEXT, ['Show output']]]);
    expect(outputLines()).toEqual([UNSAVED_LINE]);
  });

  it('takes the user to the output channel when the button of the notice is picked', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    expect(host.outputShown('Ticketree')).toBe(false);
    host.answer(host.openMessages[0]!, 'Show output');
    await settle();
    expect(host.outputShown('Ticketree')).toBe(true);
  });

  it('recognises the case by the open file, whatever the text of the error says', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('No se puede escribir en la configuración');
    await open();
    expect(messageTexts()).toEqual([UNSAVED_TEXT]);
  });

  it('gives the notices of today when the refusal says the file has unsaved changes and the file is saved', async () => {
    host.openDocument(SETTINGS_FILE);
    host.failConfigurationUpdates(VSCODE_TEXT);
    await open();
    expect(new Set(messageTexts())).toEqual(new Set(['Could not save the tab labels.', 'Could not save the Reference locks.']));
    expect(outputLines()).not.toContain(UNSAVED_LINE);
  });

  it('gives the notices of today, at every reading, when the file is not open at all', async () => {
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    const first = host.messages.length;
    await readAgain();
    expect(first).toBeGreaterThan(0);
    expect(host.messages.length).toBeGreaterThan(first);
    expect(new Set(messageTexts())).toEqual(new Set(['Could not save the tab labels.', 'Could not save the Reference locks.']));
  });

  it('keeps giving Could not save the tab labels and Could not save the Reference locks, with Show output, at every reading, when the refusal has another cause', async () => {
    host.openDocument(SETTINGS_FILE);
    host.failConfigurationUpdates('EACCES: permission denied');
    await open();
    const first = host.messages.length;
    await readAgain();
    expect(host.messages.length).toBeGreaterThan(first);
    expect(host.messages.every((message) => message.buttons.join() === 'Show output')).toBe(true);
    expect(new Set(messageTexts())).toEqual(new Set(['Could not save the tab labels.', 'Could not save the Reference locks.']));
  });

  it('looks only at the settings file of the first folder of the workspace', async () => {
    host.openDocument('/elsewhere/.vscode/settings.json', { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open(countingPorts(), ['/workspace', '/elsewhere']);
    expect(messageTexts()).not.toContain(UNSAVED_TEXT);
    expect(messageTexts()).toContain('Could not save the tab labels.');
  });

  it('writes neither the settings nor the registry in the readings while the file stays unsaved, and does not warn or write to the output channel for that', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    const ports = await open();
    const registryWrites = ports.registryWrites();
    // The refusal is over, so that a write that was tried would show: the settings must still be empty.
    host.failConfigurationUpdates(undefined);
    await readAgain();
    await readAgain();
    expect([workspaceLabels(), workspaceLocks()]).toEqual([undefined, undefined]);
    expect(ports.registryWrites()).toBe(registryWrites);
    expect(host.messages).toHaveLength(1);
    expect(outputLines()).toEqual([UNSAVED_LINE]);
  });

  it('writes both settings when the file is saved, without reading the tree again, and does not warn again', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    const ports = await open();
    host.failConfigurationUpdates(undefined);
    const readings = ports.treeReadings();
    host.saveDocument(SETTINGS_FILE);
    await settle();
    expect(workspaceLabels()).toMatchObject({ 'workspace/z-tickets/ACME-100/ACME-101/billing-api/**': '${filename}.${extname} · 101' });
    expect(workspaceLocks()).toBeDefined();
    expect(ports.treeReadings()).toBe(readings);
    expect(host.messages).toHaveLength(1);
    expect(outputLines()).toEqual([UNSAVED_LINE]);
  });

  it('writes the last reading of each side after the save, and not the one that was refused', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only', PATTERNS);
    await open(countingPorts(), ['/workspace'], ['billing-api']);
    // While it waits, the list of the Reference changes and is read, but not written.
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', ['web-app'], vscode.ConfigurationTarget.Workspace);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(workspaceLocks()).toBeUndefined();
    host.failConfigurationUpdates(undefined);
    host.saveDocument(SETTINGS_FILE);
    await settle();
    expect(workspaceLocks()).toEqual({ 'web-app/**': true });
  });

  it('goes back to waiting with a new notice and a new line, once, when the write after the save is refused again with the file unsaved', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    // A formatter on save changes the file again before the write that the save asked for.
    vscode.workspace.onDidSaveTextDocument((document) => host.setDocumentDirty(document.uri.fsPath, true));
    host.saveDocument(SETTINGS_FILE);
    await settle();
    expect(messageTexts()).toEqual([UNSAVED_TEXT, UNSAVED_TEXT]);
    expect(outputLines()).toEqual([UNSAVED_LINE, UNSAVED_LINE]);
    await readAgain();
    expect(messageTexts()).toHaveLength(2);
    expect(outputLines()).toHaveLength(2);
  });

  it('gives the notices of today when the write after the save is refused again with the file saved', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    host.saveDocument(SETTINGS_FILE);
    await settle();
    expect(messageTexts()).toEqual([UNSAVED_TEXT, 'Could not save the tab labels.', 'Could not save the Reference locks.']);
  });

  it('writes in the next reading when the file is closed without saving', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    host.failConfigurationUpdates(undefined);
    host.closeDocument(SETTINGS_FILE);
    expect(workspaceLabels()).toBeUndefined();
    await readAgain();
    expect(workspaceLabels()).toBeDefined();
    expect(workspaceLocks()).toBeDefined();
    expect(host.messages).toHaveLength(1);
  });

  it('writes in the next reading when the changes of the file are undone without a save', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    host.failConfigurationUpdates(undefined);
    host.setDocumentDirty(SETTINGS_FILE, false);
    await readAgain();
    expect(workspaceLabels()).toBeDefined();
  });

  it('gives a new notice, once, when a refusal with the file unsaved comes after a write that went well', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    host.failConfigurationUpdates(undefined);
    host.saveDocument(SETTINGS_FILE);
    await settle();
    expect(host.messages).toHaveLength(1);

    // The user types in the file again, and the next change of the Reference list is refused.
    host.setDocumentDirty(SETTINGS_FILE, true);
    host.failConfigurationUpdates('settings.json is read-only', PATTERNS);
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', ['web-app'], vscode.ConfigurationTarget.Workspace);
    await vi.advanceTimersByTimeAsync(10_000);
    await readAgain();
    await readAgain();
    expect(messageTexts()).toEqual([UNSAVED_TEXT, UNSAVED_TEXT]);
    expect(outputLines()).toEqual([UNSAVED_LINE, UNSAVED_LINE]);
  });

  it('does nothing when another file is saved while it waits', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.openDocument('/workspace/billing-api/src/late-fee.ts', { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    host.failConfigurationUpdates(undefined);
    host.saveDocument('/workspace/billing-api/src/late-fee.ts');
    await settle();
    expect(workspaceLabels()).toBeUndefined();
  });

  it('does nothing when the file is saved and the extension was not waiting', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    const ports = await open();
    const writes = ports.registryWrites();
    const changes: string[] = [];
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(PATTERNS) || event.affectsConfiguration(READONLY)) changes.push('changed');
    });
    host.saveDocument(SETTINGS_FILE);
    await settle();
    expect(changes).toEqual([]);
    expect(ports.registryWrites()).toBe(writes);
  });

  it('never asks to save or to revert a document, and leaves the file with its unsaved changes while it waits', async () => {
    host.openDocument(SETTINGS_FILE, { dirty: true });
    host.failConfigurationUpdates('settings.json is read-only');
    await open();
    await readAgain();
    expect(host.saveAndRevertRequests).toEqual([]);
    expect(vscode.workspace.textDocuments.map((document) => [document.uri.fsPath, document.isDirty])).toEqual([[SETTINGS_FILE, true]]);
    host.failConfigurationUpdates(undefined);
    host.saveDocument(SETTINGS_FILE);
    await settle();
    expect(host.saveAndRevertRequests).toEqual([]);
  });

  it('writes one line with no user and no password when the settings cannot be updated at all, with an error of two lines, and goes on', async () => {
    host.failConfigurationInspects("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address");
    await open();
    expect(outputLines()).toContain("Could not update the settings of the workspace: fatal: unable to access 'https://example.test/web-app.git/'");
    expect(outputLines().join('\n')).not.toContain('token');
    expect(await readView('ticketree.stories', manifest)).toMatchObject({ message: '' });
  });
});

describe('the settings of the workspace, when the Stories folder changes', () => {
  const KEY = 'ticketree.ownedEntriesFolder';
  const NEW_REGISTRY = '/workspace/work-items/.ticketree/vscode-settings.json';
  const NOTICE = 'No Stories folder found in this workspace.';
  const advance = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(10_000);
  };
  const setFolder = (folder: string) => vscode.workspace.getConfiguration('ticketree').update('storiesFolder', folder, vscode.ConfigurationTarget.Workspace);
  const setList = (list: string[]) => vscode.workspace.getConfiguration('ticketree').update('referenceRepos', list, vscode.ConfigurationTarget.Workspace);
  const worktreeLabels = (): string[] => Object.keys((workspaceLabels() ?? {}) as Record<string, string>).filter((pattern) => pattern.includes('/z-tickets/'));

  /** The example workspace with an empty work-items next to z-tickets. */
  async function withWorkItems(): Promise<ReturnType<typeof countingPorts>> {
    const ports = countingPorts();
    await ports.disk.createFolder('/workspace/work-items');
    return ports;
  }

  /** Starts the extension in a window with this context, and waits for its readings. */
  async function openWith(context: vscode.ExtensionContext, ports: ReturnType<typeof countingPorts>, settings: Record<string, unknown>): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration(settings);
    start(context, { disk: ports.disk, git: ports.git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await advance();
  }

  /** The window closed and the same workspace opened again: the settings file and the disk stay, and the `workspaceState`. */
  function closeWindow(context: vscode.ExtensionContext): { context: vscode.ExtensionContext; settings: Record<string, unknown> } {
    const settings = { [PATTERNS]: workspaceLabels(), [READONLY]: workspaceLocks(), 'ticketree.referenceRepos': ['billing-api', 'web-app'] };
    for (const item of context.subscriptions) item.dispose();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
    return { context: host.createContext('/extension', context), settings };
  }

  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the Stories folder of the registry in the workspaceState after the first reading', async () => {
    const context = host.createContext();
    await openWith(context, countingPorts(), { 'ticketree.referenceRepos': ['billing-api', 'web-app'] });
    expect(context.workspaceState.get(KEY)).toBe('z-tickets');
  });

  it('takes the lock of billing-api out when it leaves the list after the folder changed in the settings with the window open, and the labels of z-tickets go', async () => {
    const context = host.createContext();
    const ports = await withWorkItems();
    await openWith(context, ports, { 'ticketree.referenceRepos': ['billing-api', 'web-app'] });
    expect(worktreeLabels()).not.toEqual([]);
    await setFolder('work-items');
    await advance();
    expect(workspaceLocks()).toEqual({ 'billing-api/**': true, 'web-app/**': true });
    expect(worktreeLabels()).toEqual([]);
    expect(context.workspaceState.get(KEY)).toBe('work-items');
    expect(await ports.disk.readText(NEW_REGISTRY)).toContain('billing-api/**');

    await setList(['web-app']);
    await advance();
    expect(workspaceLocks()).toEqual({ 'web-app/**': true });
  });

  it('carries the registry on the next opening when the folder changed with the window closed', async () => {
    const first = host.createContext();
    const ports = await withWorkItems();
    await openWith(first, ports, { 'ticketree.referenceRepos': ['billing-api', 'web-app'] });
    const { context, settings } = closeWindow(first);
    await openWith(context, ports, { ...settings, 'ticketree.storiesFolder': 'work-items' });
    expect(worktreeLabels()).toEqual([]);
    expect(context.workspaceState.get(KEY)).toBe('work-items');

    await setList(['web-app']);
    await advance();
    expect(workspaceLocks()).toEqual({ 'web-app/**': true });
  });

  it('carries the registry when the folder is changed by Choose folder… of the First run', async () => {
    const first = host.createContext();
    const ports = await withWorkItems();
    await openWith(first, ports, { 'ticketree.referenceRepos': ['billing-api', 'web-app'] });
    const { context, settings } = closeWindow(first);
    host.setViewVisible('ticketree.stories', true);
    host.answerOpenDialogs('/workspace/work-items');
    await openWith(context, ports, { ...settings, 'ticketree.storiesFolder': 'gone' });
    host.answer(host.messages.find(({ text, open }) => text === NOTICE && open)!, 'Choose folder…');
    await advance();
    expect(vscode.workspace.getConfiguration('ticketree').inspect('storiesFolder')?.workspaceValue).toBe('work-items');
    expect(context.workspaceState.get(KEY)).toBe('work-items');

    await setList(['web-app']);
    await advance();
    expect(workspaceLocks()).toEqual({ 'web-app/**': true });
  });

  it('shows nothing and writes no line when it carries the registry', async () => {
    const context = host.createContext();
    await openWith(context, await withWorkItems(), { 'ticketree.referenceRepos': ['billing-api', 'web-app'] });
    await setFolder('work-items');
    await advance();
    expect([host.messages, outputLines()]).toEqual([[], []]);
  });

  it('writes the line of the workspaceState, and shows nothing, when the Stories folder of the registry cannot be kept', async () => {
    host.failWorkspaceState('EACCES: permission denied\nmore');
    const context = host.createContext();
    await openWith(context, countingPorts(), { 'ticketree.referenceRepos': ['billing-api', 'web-app'] });
    expect(outputLines()).toContain('ticketree.ownedEntriesFolder: EACCES: permission denied');
    expect(host.messages).toEqual([]);
  });
});
