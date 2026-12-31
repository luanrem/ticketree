import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { rowMenuActions } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const BASE = 'https://tracker.example/browse/';
const NOT_VALID = 'ticketree.issueUrlBase is not an http or https address:';

/** Turns the extension on over the example workspace, with this issue URL base in the settings of the workspace; undefined leaves the default. Waits for the reading of the worktrees, which gives the Sub-tasks their kind. */
async function open(issueUrlBase?: string): Promise<void> {
  if (issueUrlBase !== undefined) host.setConfiguration({ 'ticketree.issueUrlBase': issueUrlBase });
  host.setWorkspaceFolders(['/workspace']);
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: fetchedAt(createExampleGit('/workspace')), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
}

/** Changes the issue URL base as the user does in the settings, which fires the change of the configuration. */
async function changeIssueUrlBase(value: string): Promise<void> {
  await vscode.workspace.getConfiguration('ticketree').update('issueUrlBase', value);
}

async function storyRows(label = '100 Late fees on invoices'): Promise<RowSnapshot[]> {
  return findRow((await readView(VIEW, manifest)).rows, label)?.children ?? [];
}

async function allRows(): Promise<RowSnapshot[]> {
  const flat = (rows: RowSnapshot[]): RowSnapshot[] => rows.flatMap((row) => [row, ...flat(row.children)]);
  return flat((await readView(VIEW, manifest)).rows);
}

/** The titles of the menu a right click opens on a row of this kind in the Stories view, with the context keys as they are now. */
function menuOf(contextValue: string): string[] {
  return rowMenuActions(manifest, VIEW, contextValue, host.contextKeyValues()).map((action) => action.title);
}

const SUBTASK_KINDS = ['subtask', 'subtask.commit', 'subtask.noWorktree', 'subtask.behindRemote', 'subtask.running'];

describe('the row Jira of a Story and Open in Jira of a Sub-task', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives the Story ACME-100, with the issue URL base, the row Jira with the whole key and the address in the tooltip, before every Sub-task', async () => {
    await open(BASE);
    const rows = await storyRows();
    expect(rows.map((row) => row.contextValue)).toEqual(['issueLink', 'docLink', 'notes', 'subtask.commit', 'subtask.noWorktree']);
    expect(rows[0]).toMatchObject({
      label: 'Jira',
      description: 'ACME-100',
      icon: 'link-external',
      iconColor: '',
      tooltip: 'https://tracker.example/browse/ACME-100',
      contextValue: 'issueLink',
      collapsible: 'none',
      actions: [],
      children: [],
    });
  });

  it('asks to open https://tracker.example/browse/ACME-100 outside VS Code, once, when the row Jira of ACME-100 is clicked', async () => {
    await open(BASE);
    const [jira] = await storyRows();
    await vscode.commands.executeCommand(jira?.command ?? '', ...(jira?.commandArguments ?? []));
    expect(host.openedExternal).toEqual(['https://tracker.example/browse/ACME-100']);
  });

  it('opens the issue of the Sub-task itself with Open in Jira: ACME-101, with a worktree, and ACME-102, with none', async () => {
    await open(BASE);
    await vscode.commands.executeCommand('ticketree.openInJira', await treeRow(VIEW, '101 billing-api'));
    await vscode.commands.executeCommand('ticketree.openInJira', await treeRow(VIEW, '102 web-app'));
    expect(host.openedExternal).toEqual(['https://tracker.example/browse/ACME-101', 'https://tracker.example/browse/ACME-102']);
  });

  it('offers Open in Jira in the menu of every kind of Sub-task, as its first item, when the issue URL base is valid', async () => {
    await open(BASE);
    await readView(VIEW, manifest);
    for (const kind of SUBTASK_KINDS) expect(menuOf(kind)[0], kind).toBe('Open in Jira');
    // The Story has no Sub-task to open in Jira; its menu is that of its own items, Update… and Set title….
    expect(menuOf('story')).toEqual(['Update…', 'Set title…']);
    expect(menuOf('issueLink')).toEqual([]);
  });

  it('opens nothing with Open in Jira on a row that has no issue to open', async () => {
    await open(BASE);
    await vscode.commands.executeCommand('ticketree.openInJira', await treeRow(VIEW, 'Jira'));
    await vscode.commands.executeCommand('ticketree.openInJira');
    expect(host.openedExternal).toEqual([]);
  });

  it('sets the context key ticketree.issueUrlBaseValid to true when the issue URL base is valid', async () => {
    await open(BASE);
    await readView(VIEW, manifest);
    expect(host.contextKeys['ticketree.issueUrlBaseValid']).toBe(true);
  });

  it('writes to the output channel when VS Code does not take the context key, and the row Jira shows all the same', async () => {
    host.failContextKeys('no context');
    await open(BASE);
    expect((await storyRows())[0]?.contextValue).toBe('issueLink');
    expect(host.outputLines('Ticketree')).toContain('Could not set the context of Open in Jira: no context');
  });

  it.each([[undefined], ['tracker.example/browse/']])('gives no row Jira and no Open in Jira, and sets the context key to false, with the issue URL base %j', async (value) => {
    await open(value);
    expect((await allRows()).filter((row) => row.contextValue === 'issueLink')).toEqual([]);
    expect(host.contextKeys['ticketree.issueUrlBaseValid']).toBe(false);
    for (const kind of SUBTASK_KINDS) expect(menuOf(kind), kind).not.toContain('Open in Jira');
  });

  it('gives no row Jira with the default, empty, and writes nothing to the output channel about it', async () => {
    await open();
    expect((await storyRows()).map((row) => row.contextValue)).toEqual(['docLink', 'notes', 'subtask.commit', 'subtask.noWorktree']);
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith(NOT_VALID))).toEqual([]);
  });

  it.each([['tracker.example/browse/'], ['ftp://tracker.example/'], ['https://']])(
    'writes why the issue URL base %j does not count to the output channel once when it turns on, and not at each reading of the tree',
    async (value) => {
      await open(value);
      await readView(VIEW, manifest);
      host.setWindowFocused(false);
      host.setWindowFocused(true);
      await vi.advanceTimersByTimeAsync(10_000);
      await readView(VIEW, manifest);
      expect(host.outputLines('Ticketree').filter((line) => line.startsWith(NOT_VALID))).toEqual([`${NOT_VALID} ${value}`]);
    },
  );

  it('writes the line again at each change of the setting to a value that does not count, and not for a valid or empty one', async () => {
    await open('tracker.example/browse/');
    await readView(VIEW, manifest);
    await changeIssueUrlBase(BASE);
    await changeIssueUrlBase('ftp://tracker.example/');
    await changeIssueUrlBase('');
    await changeIssueUrlBase('tracker.example/browse/');
    await readView(VIEW, manifest);
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith(NOT_VALID))).toEqual([
      `${NOT_VALID} tracker.example/browse/`,
      `${NOT_VALID} ftp://tracker.example/`,
      `${NOT_VALID} tracker.example/browse/`,
    ]);
  });

  it('reads the tree again at once when the setting changes: the row Jira and Open in Jira come and go with no return of the focus and no quiet time', async () => {
    await open();
    expect((await storyRows()).map((row) => row.contextValue)).toEqual(['docLink', 'notes', 'subtask.commit', 'subtask.noWorktree']);

    await changeIssueUrlBase(BASE);
    expect((await storyRows()).map((row) => [row.contextValue, row.description])).toEqual([
      ['issueLink', 'ACME-100'],
      ['docLink', 'not set'],
      ['notes', 'spec.md · 2 more'],
      ['subtask.commit', expect.any(String)],
      ['subtask.noWorktree', 'no worktree'],
    ]);
    expect(host.contextKeys['ticketree.issueUrlBaseValid']).toBe(true);
    expect(menuOf('subtask')[0]).toBe('Open in Jira');

    await changeIssueUrlBase('https://other.example/issues');
    expect((await storyRows())[0]?.tooltip).toBe('https://other.example/issues/ACME-100');

    await changeIssueUrlBase('');
    expect((await storyRows()).map((row) => row.contextValue)).toEqual(['docLink', 'notes', 'subtask.commit', 'subtask.noWorktree']);
    expect(host.contextKeys['ticketree.issueUrlBaseValid']).toBe(false);
    expect(menuOf('subtask')).not.toContain('Open in Jira');
  });

  it('does not read the tree again for the change of another setting', async () => {
    await open(BASE);
    await readView(VIEW, manifest);
    const reads = vi.fn();
    host.view(VIEW)?.provider.onDidChangeTreeData?.(reads);
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', ['web-app']);
    await readView(VIEW, manifest);
    expect(reads).not.toHaveBeenCalled();
  });
});
