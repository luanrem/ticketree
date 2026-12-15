import * as vscode from 'vscode';
import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { editorTitleActions, paletteCommands, titleActions } from '../../sim/host/manifest.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GhPort, GitPort } from '../core/ports.ts';
import { RESTRICTED_MODE_COMMANDS, RESTRICTED_MODE_NOTICE } from '../core/restricted-mode.ts';
import { SYNC_ALL } from '../core/sync-repos.ts';
import { start, type TestApi } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEWS = ['ticketree.whereAmI', 'ticketree.stories', 'ticketree.reference'];

/** The calls a port received, by name, so that a test can say nothing reached the disk or `git`. */
function recorded<T extends object>(port: T, calls: string[]): T {
  return new Proxy(port, {
    get(target, name, receiver) {
      const value: unknown = Reflect.get(target, name, receiver);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) => {
        calls.push(String(name));
        return (value as (...a: unknown[]) => unknown).apply(target, args);
      };
    },
  });
}

/** Opens the workspace of the sandbox, not trusted unless said otherwise, with the six Reference of the example configured. */
function open(trusted: boolean): { api: TestApi; context: vscode.ExtensionContext; calls: string[] } {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': EXAMPLE_REFERENCES.map(({ name }) => name) });
  host.setWorkspaceTrusted(trusted);
  const calls: string[] = [];
  const context = host.createContext();
  const api = start(context, { disk: recorded<DiskPort>(createExampleDisk('/workspace'), calls), git: recorded<GitPort>(createExampleGit('/workspace'), calls), gh: recorded<GhPort>(createExampleGh(), calls), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  return { api, context, calls };
}

describe('the extension in Restricted Mode', () => {
  beforeEach(() => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });

  it('calls no port of the disk, no port of git and no port of gh while the workspace is not trusted', async () => {
    const { calls } = open(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toEqual([]);
  });

  it('creates no output channel, no watcher, no decoration and no item of the status bar, and registers no command but Sync all repos, while the workspace is not trusted', async () => {
    open(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.outputChannelNames).toEqual([]);
    expect(host.watcherPatterns).toEqual([]);
    expect(host.decorationProviders).toEqual([]);
    expect(host.statusBarItems).toEqual([]);
    expect(await vscode.commands.getCommands()).toEqual(['ticketree.syncAll']);
  });

  it('sets no context key, shows no notice before a click and writes no setting while the workspace is not trusted', async () => {
    open(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.contextKeys).toEqual({});
    expect(host.messages).toEqual([]);
    expect(vscode.workspace.getConfiguration('workbench.editor.customLabels').inspect('patterns')?.workspaceValue).toBeUndefined();
    expect(vscode.workspace.getConfiguration('files').inspect('readonlyInclude')?.workspaceValue).toBeUndefined();
  });

  it('registers no provider for the Where am I, Stories and Reference views, so that VS Code shows their welcome content', () => {
    open(false);
    expect(host.views).toEqual([]);
  });

  it('shows in each of the three views the text of Restricted Mode and the button of the trust screen, with no rows, no message, no description and no counter', async () => {
    open(false);
    for (const id of VIEWS) {
      const view = await readView(id, manifest);
      expect(view, id).toMatchObject({
        rows: [],
        message: '',
        description: '',
        badge: 0,
        welcome: [{ text: 'Ticketree is off in Restricted Mode.' }, { text: 'Manage Workspace Trust', command: 'workbench.trust.manage' }],
      });
    }
  });

  it('does not show the text of the Reference with no repos, only the one of Restricted Mode, while the workspace is not trusted', async () => {
    host.setConfiguration({ 'ticketree.referenceRepos': [] });
    host.setWorkspaceFolders(['/workspace']);
    host.setWorkspaceTrusted(false);
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    expect((await readView('ticketree.reference', manifest)).welcome.map((line) => line.text)).toEqual(['Ticketree is off in Restricted Mode.', 'Manage Workspace Trust']);
  });

  it('shows the notice of Restricted Mode, an information with no modal and the button Manage Workspace Trust, when Sync all repos is called while the workspace is not trusted, and calls no port', async () => {
    const { calls } = open(false);
    void vscode.commands.executeCommand(SYNC_ALL.command);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.openMessages.map(({ severity, text, modal, buttons }) => ({ severity, text, modal, buttons }))).toEqual([
      { severity: 'info', text: 'Ticketree is off in Restricted Mode.', modal: false, buttons: ['Manage Workspace Trust'] },
    ]);
    expect(calls).toEqual([]);
    expect(host.outputChannelNames).toEqual([]);
  });

  it('opens the trust screen of VS Code when the button Manage Workspace Trust of the notice is picked', async () => {
    open(false);
    const done = vscode.commands.executeCommand(SYNC_ALL.command);
    await new Promise((resolve) => setTimeout(resolve, 0));
    host.openMessages[0]?.resolve('Manage Workspace Trust');
    await done;
    expect(host.executedCommands.map(({ command }) => command)).toEqual([SYNC_ALL.command, 'workbench.trust.manage']);
  });

  it('calls nothing when the notice is closed with no answer', async () => {
    const { calls } = open(false);
    const done = vscode.commands.executeCommand(SYNC_ALL.command);
    await new Promise((resolve) => setTimeout(resolve, 0));
    host.openMessages[0]?.resolve(undefined);
    await done;
    expect(host.executedCommands.map(({ command }) => command)).toEqual([SYNC_ALL.command]);
    expect(calls).toEqual([]);
  });

  it('shows one notice for each click: two clicks, two notices', async () => {
    open(false);
    void vscode.commands.executeCommand(SYNC_ALL.command);
    void vscode.commands.executeCommand(SYNC_ALL.command);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(host.openMessages.map(({ text }) => text)).toEqual(['Ticketree is off in Restricted Mode.', 'Ticketree is off in Restricted Mode.']);
  });

  it('ends with no error and creates nothing when VS Code does not show the notice of Restricted Mode', async () => {
    const { calls } = open(false);
    host.failNotices('the window is closing');
    await expect(vscode.commands.executeCommand(SYNC_ALL.command)).resolves.toBeUndefined();
    expect(host.messages).toEqual([]);
    expect(host.outputChannelNames).toEqual([]);
    expect(host.contextKeys).toEqual({});
    expect(calls).toEqual([]);
  });

  it('answers with the notice of Restricted Mode every command of Ticketree that shows with the workspace not trusted and no context key of Ticketree, in the palette, in the title of the three views or at the top of the editor, so that a new one that does not breaks this test', async () => {
    const keys = { isWorkspaceTrusted: false };
    const shown = new Set([
      ...paletteCommands(manifest, keys),
      ...VIEWS.flatMap((view) => titleActions(manifest, view, keys)),
      ...editorTitleActions(manifest, keys),
    ].map(({ command }) => command).filter((command) => command.startsWith('ticketree.')));
    expect([...shown].sort()).toEqual([...RESTRICTED_MODE_COMMANDS].sort());
    open(false);
    for (const command of shown) {
      const before = host.messages.length;
      void vscode.commands.executeCommand(command);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(host.messages.slice(before).map(({ severity, text, buttons }) => ({ severity, text, buttons })), command).toEqual([
        { severity: 'info', text: RESTRICTED_MODE_NOTICE.text, buttons: [RESTRICTED_MODE_NOTICE.button] },
      ]);
    }
  });

  it('runs the Sync of always for Sync all repos once the trust is granted, with no reload, and shows no notice of Restricted Mode', async () => {
    const { api, calls } = open(false);
    host.grantWorkspaceTrust();
    await api.statusesRead();
    calls.length = 0;
    await vscode.commands.executeCommand(SYNC_ALL.command);
    await api.workFinished();
    expect(calls).toContain('fetch');
    expect(host.messages).toEqual([]);
  });

  it('registers Sync all repos once, with no error of a command that already exists, however many times the trust is granted', async () => {
    open(false);
    expect(() => {
      host.grantWorkspaceTrust();
      host.grantWorkspaceTrust();
    }).not.toThrow();
    expect((await vscode.commands.getCommands()).filter((command) => command === SYNC_ALL.command)).toEqual([SYNC_ALL.command]);
  });

  it('runs the Sync for Sync all repos and shows no notice of Restricted Mode when the workspace is trusted from the start', async () => {
    const { api, calls } = open(true);
    await api.statusesRead();
    calls.length = 0;
    await vscode.commands.executeCommand(SYNC_ALL.command);
    await api.workFinished();
    expect(calls).toContain('fetch');
    expect(host.messages).toEqual([]);
  });

  it('turns the extension on in the same window when the trust is granted: the three views get a provider and the first reading fills the Stories', async () => {
    const { calls } = open(false);
    host.grantWorkspaceTrust();
    expect(host.views.map((view) => view.viewId).sort()).toEqual([...VIEWS].sort());
    const stories = await readView('ticketree.stories', manifest);
    expect(findRow(stories.rows, '100 Late fees on invoices')).toBeDefined();
    expect(stories.welcome).toEqual([]);
    expect(calls.length).toBeGreaterThan(0);
  });

  it('fills the Reference view with the repos of the sandbox, and takes the text of Restricted Mode away, when the trust is granted', async () => {
    open(false);
    host.grantWorkspaceTrust();
    const reference = await readView('ticketree.reference', manifest);
    expect(reference.rows.length).toBeGreaterThan(0);
    expect(reference.welcome).toEqual([]);
  });

  it('turns on once, with one output channel, however many times the trust is granted', () => {
    open(false);
    host.grantWorkspaceTrust();
    host.grantWorkspaceTrust();
    expect(host.outputChannelNames).toEqual(['Ticketree']);
  });

  it('hands the test inside VS Code an api at once, and the api answers after the trust is granted', async () => {
    const { api } = open(false);
    const keys = api.storyKeys();
    host.grantWorkspaceTrust();
    expect(await keys).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
    await expect(api.statusesRead()).resolves.toBeUndefined();
    await expect(api.referencesWritten()).resolves.toBeUndefined();
    await expect(api.gitRequestsAnswered()).resolves.toBeUndefined();
  });

  it('turns on with no listener and no command left when the extension is deactivated before the trust is granted', async () => {
    const { context } = open(false);
    for (const subscription of context.subscriptions) subscription.dispose();
    host.grantWorkspaceTrust();
    expect(host.views).toEqual([]);
    expect(host.outputChannelNames).toEqual([]);
    expect(await vscode.commands.getCommands()).toEqual([]);
  });

  it('turns on at once when the workspace is trusted from the start, with no wait for the event', () => {
    open(true);
    expect(host.views.map((view) => view.viewId).sort()).toEqual([...VIEWS].sort());
    expect(host.outputChannelNames).toEqual(['Ticketree']);
  });
});
