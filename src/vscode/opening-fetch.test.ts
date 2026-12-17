import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { findRow, readView, treeRow } from '../../sim/host/snapshot.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { START } from '../core/start-subtask.ts';
import type { TestApi } from './start.ts';
import { createSystemClock } from '../node/clock.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';

// The fetch of the opening (feature 10) in a window opened on an example just built, which is how the owner opens it to run the validation scripts: admin-tools, docs-site and
// legacy-reports were never fetched, so the window fetches the six repos at once, and legacy-reports, whose remote is gone, gets no access (feature 09). Nothing stands in for the
// last fetch here: the time is what the folders of git say, read with the clock of the machine, as in a real window. docs/features/24-validation-run-corrections.md, "A busca da abertura".

const UNSAVED_TEXT = 'Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.';
const VSCODE_TEXT = 'Unable to write into workspace settings because the file has unsaved changes. Please save the workspace settings file first and then try again.';

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

/** The fetch item, the only one of the right side, if the window made it. */
const rightItem = (): (typeof host.statusBarItems)[number] | undefined => host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(vscode.StatusBarAlignment.Right));

const fetchItem = (): (typeof host.statusBarItems)[number] => {
  const item = rightItem();
  if (!item) throw new Error('no item on the right side');
  return item;
};

describe('the fetch of the opening, in a window opened on the example just built', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;

  // The fetch of the opening writes in the clones: each test opens its window on an example of its own, just built.
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-opening-fetch-'));
  });

  beforeEach(async () => {
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  // The window of each test is off, with its work ended, before the next test builds the example again.
  afterEach(async () => {
    await turnedOn.turnOff();
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  function open(context = host.createContext()): TestApi {
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });
    return turnedOn.start(context, { disk: createNodeDisk(), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createSystemClock() });
  }

  /** The lines of the error of legacy-reports, whose remote is gone, in the output channel. */
  const errorLines = (): string[] => host.outputLines('Ticketree').filter((line) => line.startsWith(`${sandbox.reference('legacy-reports')}: fatal: `));

  /**
   * Waits for the end of the fetch of the opening: the line of the error of legacy-reports in the output channel, legacy-reports with no access in the Reference, and the fetch item
   * (the only one of the right side) out of Syncing {i} of 6 and back at rest, fetched just now.
   */
  async function openingFetched(): Promise<void> {
    // The cycle runs on real git: never wait for it with no limit.
    await vi.waitFor(
      async () => {
        expect(errorLines()).not.toEqual([]);
        expect(findRow((await readView('ticketree.reference', manifest)).rows, 'legacy-reports')?.description).toBe('no access');
        expect(fetchItem()).toMatchObject({ visible: true, text: 'fetched just now' });
      },
      { timeout: 30_000, interval: 100 },
    );
  }

  /** Waits for the end of the fetch of the opening, and reads what it left: the lines of legacy-reports in the output channel, its row of the Reference and its item in the picker of the Start. */
  async function afterTheOpening(): Promise<{ lines: string[]; row: ReturnType<typeof findRow>; picked: { label: string; description: string | undefined } | undefined }> {
    await openingFetched();
    const lines = errorLines();
    const row = findRow((await readView('ticketree.reference', manifest)).rows, 'legacy-reports');
    host.answerQuickPicks(undefined);
    await vscode.commands.executeCommand(START.command, await treeRow('ticketree.stories', '102 web-app'));
    const picked = host.quickPicks[0]?.items.find((item) => item.label === 'legacy-reports');
    return { lines, row, picked };
  }

  it('fetches the six repos when it opens, and legacy-reports gets the line of its error in the output channel, no access in the Reference and no access in the picker of the Start', async () => {
    const api = open();
    const { lines, row, picked } = await afterTheOpening();
    // What the test inside a real VS Code reads (test-in-vscode/), which has no view to look at.
    expect(await api.noAccessRepos()).toEqual(['legacy-reports']);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/: fatal: '.*missing\.git' does not appear to be a git repository$/);
    expect(row).toMatchObject({ description: 'no access', contextValue: 'referenceAlert.noAccess' });
    expect(picked).toEqual({ label: 'legacy-reports', description: 'no access' });
  });

  it('does the same when VS Code refuses to save the workspace settings, with settings.json open and unsaved, and gives the notice of feature 07', async () => {
    host.openDocument(join(sandbox.workspace, '.vscode/settings.json'), { dirty: true });
    host.failConfigurationUpdates(VSCODE_TEXT);
    const api = open();
    const { lines, row, picked } = await afterTheOpening();
    expect(await api.noAccessRepos()).toEqual(['legacy-reports']);
    expect(host.messages.map((message) => message.text)).toEqual([UNSAVED_TEXT]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/: fatal: '.*missing\.git' does not appear to be a git repository$/);
    expect(row).toMatchObject({ description: 'no access', contextValue: 'referenceAlert.noAccess' });
    expect(picked).toEqual({ label: 'legacy-reports', description: 'no access' });
  });

  it('does not fetch in a second window opened on the example that the first one fetched less than 15 minutes ago, and legacy-reports has no no access there', async () => {
    const firstContext = host.createContext();
    open(firstContext);
    await openingFetched();
    await turnedOn.turnOff();

    // A new window on the same workspace: VS Code gives it the workspaceState of the first one, and nothing else of it.
    host.reset();
    host.loadConfigurationDefaults(manifest);
    // Every text the fetch item of the second window shows, in order: a round shows Syncing {i} of 6 in it, however fast it goes.
    const texts: string[] = [];
    const listening = host.onDidChange(() => {
      const text = rightItem()?.text;
      if (text !== undefined && texts.at(-1) !== text) texts.push(text);
    });
    const second = open(host.createContext('/extension', firstContext));
    // The opening is over when the work of the window has ended with the item at rest: a round that runs keeps the work going and the item at Syncing. Never wait with no limit.
    await vi.waitFor(
      async () => {
        await second.workFinished();
        expect(fetchItem()).toMatchObject({ visible: true, text: 'fetched just now' });
      },
      { timeout: 30_000, interval: 100 },
    );
    await second.workFinished();
    listening.dispose();

    // Not a defect: the rule of feature 10 with the empty record of a fetch that failed. The five repos that answer were fetched seconds ago, and legacy-reports, whose fetch
    // failed, does not count, so the time is fetched just now and the cycle is not due; no access lives only in the memory of the window that fetched.
    expect(texts.filter((text) => text.includes('Syncing'))).toEqual([]);
    expect(errorLines()).toEqual([]);
    expect(fetchItem().text).toBe('fetched just now');
    expect(await second.noAccessRepos()).toEqual([]);
    expect(findRow((await readView('ticketree.reference', manifest)).rows, 'legacy-reports')).toMatchObject({ description: 'main', contextValue: 'referenceRepo' });
  });
});
