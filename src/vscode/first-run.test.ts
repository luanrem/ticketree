import type * as vscode from 'vscode';
import { beforeEach, describe, expect, it } from 'vitest';
import manifest from '../../package.json';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_REFERENCES } from '../../sim/ports/example-references.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort } from '../core/ports.ts';
import { start } from './start.ts';

const SIX = EXAMPLE_REFERENCES.map(({ name }) => name);
const SUMMARY = 'Ticketree is ready: 3 Stories, 6 Reference repos.';
const VIEWS = ['ticketree.whereAmI', 'ticketree.stories', 'ticketree.reference'];

/** Lets every promise the extension started settle: the ports of the example answer with no timer. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

interface Opening {
  context?: vscode.ExtensionContext;
  trusted?: boolean;
  claudeCliFound?: boolean;
  referenceRepos?: readonly string[];
  disk?: DiskPort;
  folders?: string[];
}

/** Opens the workspace of the sandbox as it is, trusted, with the six Reference configured, and waits for the first readings. */
async function open(opening: Opening = {}): Promise<vscode.ExtensionContext> {
  host.setWorkspaceFolders(opening.folders ?? ['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': opening.referenceRepos ?? SIX });
  host.setWorkspaceTrusted(opening.trusted ?? true);
  const context = opening.context ?? host.createContext();
  start(context, {
    disk: opening.disk ?? createExampleDisk('/workspace'),
    git: createExampleGit('/workspace'),
    gh: createExampleGh(),
    install: createMemoryInstall(),
    claudeCli: createMemoryClaudeCli(opening.claudeCliFound ?? true),
    clock: createManualClock(),
  });
  await settle();
  return context;
}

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

  it.each([
    { case: 'the Reference list is empty', opening: { referenceRepos: [] } },
    { case: 'the Stories folder is missing', opening: { disk: createExampleDisk('/workspace', {}, ['z-tickets']) } },
  ])('stops with nothing on the screen and nothing kept when $case, and tries again in a new activation, not when the view opens again', async ({ opening }) => {
    host.setViewVisible('ticketree.stories', true);
    const first = await open(opening);
    expect(host.messages).toEqual([]);
    expect(first.workspaceState.keys()).not.toContain('ticketree.firstRunDone');

    // The bar closed and opened again in the same window: no new try.
    host.setViewVisible('ticketree.stories', false);
    await settle();
    host.setViewVisible('ticketree.stories', true);
    await settle();
    expect(host.messages).toEqual([]);

    // A new activation of the same workspace, now with the folder and the list: it tries again, from the start.
    const reopened = closeWindow(first);
    host.setViewVisible('ticketree.stories', true);
    await open({ context: reopened });
    expect(summaries()).toEqual([{ text: SUMMARY, buttons: ['Open settings'] }]);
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

  it('writes the line of the notice to the output channel when the summary cannot be shown, and counts as done, since the summary was asked for', async () => {
    host.setViewVisible('ticketree.stories', true);
    host.failNotices('no notices here\nmore');
    const context = await open();
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toContain('Could not show a notice: no notices here');
    expect(context.workspaceState.get('ticketree.firstRunDone')).toBe(true);
  });
});
