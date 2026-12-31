import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { treeRow } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { CLICK_OUTSIDE } from '../../sim/vscode/quick-pick.ts';
import { STORY_MORE, STORY_MORE_ITEMS } from '../core/story-more.ts';
import { UPDATE_STORY } from '../core/update-picker.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const STORY_200 = '200 Invoice list filters';
const STORY_300 = '300 Export invoices to CSV';

/** Lets the window do what waits on the promises and the timers, as it does between two things the user does. */
const settle = async (): Promise<void> => {
  for (let tries = 0; tries < 20; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
};

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(files: Record<string, string> = {}): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace', files), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

/** Clicks the `ellipsis` of the row of the Story and lets the click go as far as the answers of the test take it: the pickers wait for them. */
async function pressMore(story: string): Promise<void> {
  await vscode.commands.executeCommand<void>(STORY_MORE.command, await treeRow(VIEW, story));
  await settle();
}

describe('More… of the Story', () => {
  it('opens a picker of two items, titled with the label of the row of the Story, with no help text, and the items Update… and Set title…', async () => {
    await open();
    host.answerQuickPicks(undefined);
    await pressMore(STORY_200);
    expect(host.quickPicks).toHaveLength(1);
    expect(host.quickPicks[0]).toMatchObject({ title: '200 Invoice list filters', placeholder: undefined, items: [{ label: 'Update…', description: undefined }, { label: 'Set title…', description: undefined }], canSelectMany: false, busy: false, ignoreFocusOut: false });
  });

  it('titles the picker of another Story with the label of its row', async () => {
    await open();
    host.answerQuickPicks(undefined);
    await pressMore(STORY_300);
    expect(host.quickPicks[0]?.title).toBe('300 Export invoices to CSV');
  });

  it('titles the picker of a Story with a typed title with the label of its row, 400 Late fee rules', async () => {
    // An empty folder is a path that ends with `/`.
    await open({ '/workspace/z-tickets/ACME-400/': '', '/workspace/z-tickets/.ticketree/titles.json': '{"version":1,"titles":{"ACME-400":"Late fee rules"}}' });
    host.answerQuickPicks(undefined);
    await pressMore('400 Late fee rules');
    expect(host.quickPicks[0]?.title).toBe('400 Late fee rules');
  });

  it('opens the picker of the Update of the same Story when Update… is chosen, as the menu of the row does', async () => {
    await open();
    host.answerQuickPicks('Update…', undefined);
    await pressMore(STORY_200);
    expect(host.quickPicks).toHaveLength(2);
    expect(host.quickPicks[0]).toMatchObject({ title: '200 Invoice list filters', open: false, answer: 'Update…' });
    expect(host.quickPicks[1]).toMatchObject({ title: 'Update 200 with the default branch', placeholder: 'Pick worktrees', canSelectMany: true });
  });

  it('opens the box of the title of the same Story when Set title… is chosen, as the menu of the row does', async () => {
    await open();
    host.answerQuickPicks('Set title…');
    host.answerInputBoxes(undefined);
    await pressMore(STORY_200);
    expect(host.quickPicks).toHaveLength(1);
    expect(host.quickPicks[0]).toMatchObject({ title: '200 Invoice list filters', open: false, answer: 'Set title…' });
    expect(host.inputBoxes).toEqual([
      { title: 'Set title of 200', prompt: 'Title shown for ACME-200. Empty removes it.', value: '', ignoreFocusOut: false, rejected: [], answer: undefined, open: false },
    ]);
  });

  it('opens the box of the Story whose button was clicked, and not of another, with its typed title', async () => {
    await open({ '/workspace/z-tickets/.ticketree/titles.json': '{"version":1,"titles":{"ACME-300":"Export"}}' });
    host.answerQuickPicks('Set title…');
    host.answerInputBoxes(undefined);
    await pressMore('300 Export');
    expect(host.inputBoxes[0]).toMatchObject({ title: 'Set title of 300', value: 'Export' });
  });

  it('opens the picker of the Update of the Story whose button was clicked, and not of another', async () => {
    await open();
    host.answerQuickPicks('Update…', undefined);
    await pressMore(STORY_300);
    expect(host.quickPicks[1]).toMatchObject({ title: 'Update 300 with the default branch', canSelectMany: true });
  });

  const closings: [string, string | undefined | typeof CLICK_OUTSIDE][] = [
    ['Esc', undefined],
    ['a click outside', CLICK_OUTSIDE],
  ];

  it.each(closings)('opens nothing more, no confirmation and no notice, with %s', async (_name, answer) => {
    await open();
    host.answerQuickPicks(answer);
    await pressMore(STORY_200);
    expect(host.quickPicks).toHaveLength(1);
    expect(host.quickPicks[0]?.open).toBe(false);
    expect(host.openMessages).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  it('opens nothing when the click has no row of a Story, and keeps the command out of the command palette', async () => {
    await open();
    await vscode.commands.executeCommand(STORY_MORE.command);
    await vscode.commands.executeCommand(STORY_MORE.command, await treeRow(VIEW, '201 web-app'));
    expect(host.quickPicks).toEqual([]);
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(STORY_MORE.command);
  });

  it('has the same items as the context menu of the Story, in the same order', () => {
    const menus = (manifest.contributes as { menus: Record<string, { command: string; when?: string; group?: string }[]> }).menus;
    const commands = (manifest.contributes as { commands: { command: string; title: string }[] }).commands;
    const entries = (menus['view/item/context'] ?? []).filter(({ when, group }) => when === 'view == ticketree.stories && viewItem == story' && group?.startsWith('navigation'));
    const order = (group: string | undefined): number => Number(group?.split('@')[1]);
    const menu = entries.sort((a, b) => order(a.group) - order(b.group)).map(({ command }) => ({ command, label: commands.find((item) => item.command === command)?.title }));
    expect(STORY_MORE_ITEMS.map(({ command, label }) => ({ command, label }))).toEqual(menu);
    expect(STORY_MORE_ITEMS).toEqual([
      { command: UPDATE_STORY.command, label: UPDATE_STORY.title },
      { command: 'ticketree.setTitle', label: 'Set title…' },
    ]);
  });
});
