import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101 } from '../../sim/ports/example-worktrees.ts';
import { createManualClock, type ManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GhPort, GitPort, LastFetchReading, PrListReading } from '../core/ports.ts';
import { SYNC_ALL, SYNC_STORY, SYNC_SUBTASK } from '../core/sync-repos.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { QUIET_TIME_MS } from './quiet.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';

/** Acts as the user pressing the button of the row: the command of the button, with the row as the only argument. */
async function press(label: string): Promise<void> {
  await vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, label));
}

/** Acts as the user pressing the button of the row of a Story. */
async function pressStory(label: string): Promise<void> {
  await vscode.commands.executeCommand(SYNC_STORY.command, await treeRow(VIEW, label));
}

/** Acts as the user pressing the button of the title of the Stories view, or choosing the command in the palette: nothing is handed over. */
async function pressAll(): Promise<void> {
  await vscode.commands.executeCommand(SYNC_ALL.command);
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

/** A git that tells which folders were fetched, which were advanced and which worktrees were read, and gives everything else to `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; fetched: string[]; advanced: string[]; read: string[] } {
  const fetched: string[] = [];
  const advanced: string[] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    fetch: (folder) => (fetched.push(folder), inner.fetch(folder)),
    advanceReference: (folder, defaultBranch) => (advanced.push(folder), inner.advanceReference(folder, defaultBranch)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, fetched, advanced, read };
}

afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

describe('Sync this repo, on the rows of a Sub-task with an extra worktree', () => {
  /** The example workspace with the worktree of web-app mounted in ACME-101, next to the one of billing-api. */
  async function openWithExtra(git: GitPort): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const disk = createExampleDisk('/workspace', { [`/workspace/${EXTRA_WORKTREE_101.path}/${EXTRA_WORKTREE_101.file}`]: '' });
    const api = start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
  }

  const withExtra = (): ReturnType<typeof spyOn> => spyOn(createExampleGit('/workspace', [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]));

  it('gives each of the two rows of ACME-101 the button Sync this repo', async () => {
    await openWithExtra(withExtra().git);
    for (const label of ['101 billing-api', '101 web-app']) {
      expect((await snapshot(label)).actions.map(({ command }) => command)).toContain(SYNC_SUBTASK.command);
    }
  });

  it('fetches only web-app for Sync this repo on the row 101 web-app, and reads again its worktrees, the extra of ACME-101 too', async () => {
    const spy = withExtra();
    await openWithExtra(spy.git);
    spy.read.length = 0;
    await press('101 web-app');
    expect(spy.fetched).toEqual(['/workspace/web-app']);
    expect([...spy.read].sort()).toEqual([`/workspace/${EXTRA_WORKTREE_101.path}`, '/workspace/z-tickets/ACME-200/ACME-201/web-app']);
  });

  it('fetches only billing-api for Sync this repo on the row 101 billing-api', async () => {
    const spy = withExtra();
    await openWithExtra(spy.git);
    await press('101 billing-api');
    expect(spy.fetched).toEqual(['/workspace/billing-api']);
  });
});

describe('Sync this repo, with the example data', () => {
  async function open(git: GitPort = createExampleGit('/workspace')): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
  }

  it('gives the Sub-task with a worktree the button Sync this repo, with the icon sync, as its last button, and gives the Sub-task without a worktree no Sync this repo', async () => {
    await open();
    const buttons = (label: string) => snapshot(label).then((row) => row.actions.map(({ command, title, icon }) => [command, title, icon]));
    expect((await buttons('101 billing-api')).at(-1)).toEqual([SYNC_SUBTASK.command, 'Sync this repo', 'sync']);
    expect((await buttons('201 web-app')).at(-1)).toEqual([SYNC_SUBTASK.command, 'Sync this repo', 'sync']);
    expect((await buttons('102 web-app')).map(([command]) => command)).not.toContain(SYNC_SUBTASK.command);
  });

  it('keeps the button of the Sub-task out of the command palette, because the command needs the row', async () => {
    await open();
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(SYNC_SUBTASK.command);
  });

  it('puts the button Sync this repo on no other kind of row than the Sub-tasks with a worktree', async () => {
    await open();
    const rows = (await readView(VIEW, manifest)).rows;
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    const withButton = walk(rows).filter((row) => row.actions.some(({ command }) => command === SYNC_SUBTASK.command));
    expect(withButton.map((row) => [row.contextValue, row.label])).toEqual([
      ['subtask.commit', '101 billing-api'],
      ['subtask.update.push', '201 web-app'],
      ['subtask.behindRemote', '202 shared-types'],
    ]);
  });

  it('gives each Story the button Sync this Story, with the icon sync, as the first button, and no other kind of row', async () => {
    await open();
    const rows = (await readView(VIEW, manifest)).rows;
    const walk = (list: RowSnapshot[]): RowSnapshot[] => list.flatMap((row) => [row, ...walk(row.children)]);
    const withButton = walk(rows).filter((row) => row.actions.some(({ command }) => command === SYNC_STORY.command));
    expect(withButton.map((row) => [row.contextValue, row.label, row.actions[0]])).toEqual(
      ['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV'].map((label) => ['story', label, { command: SYNC_STORY.command, title: 'Sync this Story', icon: 'sync' }]),
    );
  });

  it('puts the button sync, with the tooltip Sync all repos, in the title of the Stories view, after the button add, and in no other view', async () => {
    await open();
    expect((await readView(VIEW, manifest)).titleActions).toEqual([
      { command: 'ticketree.addStory', title: 'Add a Story…', icon: 'add' },
      { command: SYNC_ALL.command, title: 'Sync all repos', icon: 'sync' },
    ]);
    expect((await readView('ticketree.reference', manifest)).titleActions).toEqual([]);
    expect((await readView('ticketree.whereAmI', manifest)).titleActions).toEqual([]);
  });

  it('offers Sync all repos in the command palette as "Ticketree: Sync all repos", with the category before the title, and neither Sync this Story nor Sync this repo', async () => {
    await open();
    const palette = paletteCommands(manifest, host.contextKeyValues());
    expect(palette.filter(({ command }) => command.startsWith('ticketree.sync'))).toEqual([{ command: SYNC_ALL.command, title: 'Ticketree: Sync all repos', icon: 'sync' }]);
  });

  it('fetches the six repos exactly once for Sync all repos, one at a time, each in its Reference', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    let running = 0;
    let most = 0;
    const git: GitPort = {
      ...spy.git,
      async fetch(folder) {
        running++;
        most = Math.max(most, running);
        try {
          return await spy.git.fetch(folder);
        } finally {
          running--;
        }
      },
    };
    await open(git);
    await pressAll();
    expect([...spy.fetched].sort()).toEqual(REFERENCE_REPOS.map((name) => `/workspace/${name}`));
    expect(most).toBe(1);
  });

  it('fetches six repos, not twelve, for two presses of Sync all repos in a row without waiting for the first', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await Promise.all([pressAll(), pressAll()]);
    expect(spy.fetched).toHaveLength(6);
  });

  it('fetches only web-app and shared-types for Sync this Story on the Story 200', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await pressStory('200 Invoice list filters');
    expect([...spy.fetched].sort()).toEqual(['/workspace/shared-types', '/workspace/web-app']);
  });

  it('fetches billing-api and web-app for Sync this Story on the Story 100, web-app through its Reference although ACME-102 has no worktree', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await pressStory('100 Late fees on invoices');
    expect([...spy.fetched].sort()).toEqual(['/workspace/billing-api', '/workspace/web-app']);
  });

  it('fetches nothing for Sync this Story on a Story whose Sub-tasks have no known repo, and shows nothing', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await pressStory('300 Export invoices to CSV');
    expect(spy.fetched).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  it('asks for no confirmation, and shows no message at all, for Sync all repos and Sync this Story', async () => {
    await open();
    await pressAll();
    await pressStory('200 Invoice list filters');
    expect(host.messages).toEqual([]);
  });

  it('does nothing for a button pressed with a row that has nothing to sync, or with no row', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    await vscode.commands.executeCommand(SYNC_STORY.command);
    await vscode.commands.executeCommand(SYNC_STORY.command, await treeRow(VIEW, '101 billing-api'));
    await vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(VIEW, '100 Late fees on invoices'));
    expect(spy.fetched).toEqual([]);
  });

  it('fetches only web-app, in its Reference, for ACME-201, and reads again only the worktrees of web-app', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    spy.read.length = 0;
    await press('201 web-app');
    expect(spy.fetched).toEqual(['/workspace/web-app']);
    expect(spy.read).toEqual(['/workspace/z-tickets/ACME-200/ACME-201/web-app']);
  });

  it('asks for no confirmation, and shows no message at all', async () => {
    await open();
    await press('101 billing-api');
    expect(host.messages).toEqual([]);
  });

  it('writes the failure of the advance, the folder and the first line of the error, only in the output channel, with no message, and goes on', async () => {
    const spy = spyOn(createExampleGit('/workspace'), { advanceReference: () => Promise.resolve({ kind: 'failed', output: 'fatal: Not possible to fast-forward, aborting.' }) });
    await open(spy.git);
    await press('101 billing-api');
    expect(host.outputLines('Ticketree')).toContain('/workspace/billing-api: fatal: Not possible to fast-forward, aborting.');
    expect(host.messages).toEqual([]);
    expect(host.outputShown('Ticketree')).toBe(false);
  });

  it('advances nothing, shows no message, and says only no access in the row of the Sub-task, when the fetch fails', async () => {
    await open();
    const before = await snapshot('101 billing-api');
    const failing = spyOn(createExampleGit('/workspace'), { fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) });
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await open(failing.git);
    await press('101 billing-api');
    expect(await snapshot('101 billing-api')).toEqual({ ...before, description: `${before.description} no access`, labelColor: 'list.errorForeground', tooltip: `${before.tooltip}\nfatal: nope` });
    expect(failing.advanced).toEqual([]);
    expect(host.messages).toEqual([]);
  });
});

/**
 * A git that keeps, for each folder, the time of its last fetch by the clock of the test: a fetch that works writes the time, one that fails writes a failed one, as git does.
 * `inner` says the rest.
 */
function keepingTheTime(inner: GitPort, clock: ManualClock): GitPort {
  // Every repo was fetched when the test began, so that the automatic fetch comes only 15 minutes later; the fetches of the test change the time of the repo they fetch.
  const start = clock.now();
  const readings = new Map<string, LastFetchReading>();
  return {
    ...inner,
    async fetch(folder) {
      const result = await inner.fetch(folder);
      readings.set(folder, result.kind === 'fetched' ? { kind: 'fetched', time: clock.now() } : { kind: 'failed', time: clock.now() });
      return result;
    },
    readLastFetch: (folder) => Promise.resolve(readings.get(folder) ?? { kind: 'fetched', time: start }),
  };
}

describe('the progress of the Sync, with the example data', () => {
  async function open(git: GitPort): Promise<ManualClock> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const clock = createManualClock();
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await api.referencesWritten();
    // The first reading of the last fetch of the repos.
    await clock.advance(0);
    return clock;
  }

  /** The fetch item: the only one of the right side. */
  const fetchItem = (): (typeof host.statusBarItems)[number] => {
    const item = host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(vscode.StatusBarAlignment.Right));
    if (!item) throw new Error('no item on the right side');
    return item;
  };

  /** Acts as the user clicking the fetch item: its command runs. */
  const clickFetchItem = async (): Promise<void> => {
    const { command } = fetchItem();
    if (typeof command !== 'string') throw new Error('the item has no command of its own');
    await vscode.commands.executeCommand(command);
  };

  /** What the fetch item and the views showed when each fetch started: the text, or undefined while the item was hidden, and the views with the bar on. */
  interface Seen {
    text: string | undefined;
    bars: string[];
  }
  function watching(inner: GitPort, during: (folder: string, seen: Seen[]) => Promise<void> = () => Promise.resolve()): { git: GitPort; seen: Seen[] } {
    const seen: Seen[] = [];
    const git: GitPort = {
      ...inner,
      async fetch(folder) {
        const item = fetchItem();
        seen.push({ text: item.visible ? item.text : undefined, bars: ['ticketree.stories', 'ticketree.reference', 'ticketree.whereAmI'].filter((id) => host.viewInProgress(id)) });
        await during(folder, seen);
        return inner.fetch(folder);
      },
    };
    return { git, seen };
  }

  it('shows no bar in any view before the first Sync, and the fetch item at rest', async () => {
    await open(createExampleGit('/workspace'));
    expect([fetchItem().visible, fetchItem().text]).toEqual([true, 'fetched just now']);
    expect(host.progressRequests).toEqual([]);
  });

  it('shows the fetch item from Syncing 1 of 6 to Syncing 6 of 6, in order, with one fetch for each text, and back to its text at rest at the end', async () => {
    const watch = watching(createExampleGit('/workspace'));
    const clock = await open(watch.git);
    await pressAll();
    expect(watch.seen.map(({ text }) => text)).toEqual([1, 2, 3, 4, 5, 6].map((position) => `$(sync~spin) Syncing ${position} of 6`));
    // The item is back at rest with the first reading made after the end of the round.
    await clock.advance(0);
    expect([fetchItem().visible, fetchItem().text]).toEqual([true, 'fetched just now']);
  });

  it('puts the item on the right side, with no color and no tooltip while the round goes on, and makes its click Sync all repos', async () => {
    const seen: unknown[] = [];
    const watch = watching(createExampleGit('/workspace'), () => {
      seen.push([fetchItem().alignment, fetchItem().color, fetchItem().backgroundColor, fetchItem().tooltip, fetchItem().command]);
      return Promise.resolve();
    });
    await open(watch.git);
    await pressAll();
    expect(seen[0]).toEqual([vscode.StatusBarAlignment.Right, undefined, undefined, undefined, SYNC_ALL.command]);
  });

  it('repeats no repo and starts no other queue for a click on the item in the middle of a round, and the item goes on to 6 of 6', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    let running = 0;
    let most = 0;
    let click: Promise<void> | undefined;
    const watch = watching(spy.git, async (_folder, seen) => {
      running++;
      most = Math.max(most, running);
      if (seen.length === 2) click = clickFetchItem();
      await Promise.resolve();
      running--;
    });
    await open(watch.git);
    await pressAll();
    await click;
    expect(spy.fetched).toHaveLength(6);
    expect(new Set(spy.fetched).size).toBe(6);
    expect(most).toBe(1);
    expect(watch.seen.map(({ text }) => text)).toEqual([1, 2, 3, 4, 5, 6].map((position) => `$(sync~spin) Syncing ${position} of 6`));
  });

  it('asks for the bar of progress in the views Stories and Reference, and not in Where am I, from the start to the end of the round', async () => {
    const watch = watching(createExampleGit('/workspace'));
    await open(watch.git);
    await pressAll();
    expect(watch.seen.map(({ bars }) => bars)).toEqual(Array.from({ length: 6 }, () => ['ticketree.stories', 'ticketree.reference']));
    expect(host.progressRequests).toEqual([
      { viewId: 'ticketree.stories', open: false },
      { viewId: 'ticketree.reference', open: false },
    ]);
  });

  it('asks for one bar in each view for a whole round that two presses make, and for another pair in the next round', async () => {
    await open(createExampleGit('/workspace'));
    await Promise.all([pressAll(), pressAll()]);
    expect(host.progressRequests).toHaveLength(2);
    await pressStory('200 Invoice list filters');
    expect(host.progressRequests.map(({ viewId }) => viewId)).toEqual(['ticketree.stories', 'ticketree.reference', 'ticketree.stories', 'ticketree.reference']);
  });

  it('writes one line with no user and no password for each view whose bar does not open, with an error of two lines, and goes on with the Sync', async () => {
    const watch = watching(createExampleGit('/workspace'));
    await open(watch.git);
    host.failProgress("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address");
    await pressAll();
    // The example has one repo whose fetch fails, and its line is not what is looked at here.
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith('ticketree.'))).toEqual([
      "ticketree.stories: fatal: unable to access 'https://example.test/web-app.git/'",
      "ticketree.reference: fatal: unable to access 'https://example.test/web-app.git/'",
    ]);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
    expect(watch.seen).toHaveLength(6);
    expect(host.progressRequests).toEqual([]);
  });

  it('asks for the bar of Reference when VS Code refuses the request of Stories, writes the line of the Sync with no user and no password, and goes on to the end of the round', async () => {
    const watch = watching(createExampleGit('/workspace'));
    const clock = await open(watch.git);
    host.refuseProgress('ticketree.stories', "fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address");
    await pressAll();
    await clock.advance(0);
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith('Could not show'))).toEqual([
      "Could not show the progress of the Sync: fatal: unable to access 'https://example.test/web-app.git/'",
    ]);
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
    expect(watch.seen.map(({ bars }) => bars)).toEqual(Array.from({ length: 6 }, () => ['ticketree.reference']));
    expect(host.progressRequests).toEqual([{ viewId: 'ticketree.reference', open: false }]);
    expect(fetchItem().text).toBe('fetched just now');
  });

  it('shows the bar of Stories when VS Code refuses the request of Reference, and writes the line of the Sync', async () => {
    const watch = watching(createExampleGit('/workspace'));
    await open(watch.git);
    host.refuseProgress('ticketree.reference', 'no bar\nmore');
    await pressAll();
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith('Could not show'))).toEqual(['Could not show the progress of the Sync: no bar']);
    expect(watch.seen.map(({ bars }) => bars)).toEqual(Array.from({ length: 6 }, () => ['ticketree.stories']));
  });

  it('writes one line of the Sync for each view whose request VS Code refuses in the same click, and fetches the repos', async () => {
    const watch = watching(createExampleGit('/workspace'));
    await open(watch.git);
    host.refuseProgress('ticketree.stories', 'no bar');
    host.refuseProgress('ticketree.reference', 'no bar');
    await pressAll();
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith('Could not show'))).toEqual([
      'Could not show the progress of the Sync: no bar',
      'Could not show the progress of the Sync: no bar',
    ]);
    expect(watch.seen).toHaveLength(6);
    expect(host.progressRequests).toEqual([]);
  });

  it('keeps the item at rest and asks for no bar for a press that fetches nothing', async () => {
    await open(createExampleGit('/workspace'));
    await pressStory('300 Export invoices to CSV');
    expect([fetchItem().visible, fetchItem().text]).toEqual([true, 'fetched just now']);
    expect(host.progressRequests).toEqual([]);
  });

  it('takes the bar away and puts the item back at rest although the fetch of a repo fails', async () => {
    const watch = watching({ ...createExampleGit('/workspace'), fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) });
    const clock = await open(watch.git);
    await pressAll();
    await clock.advance(0);
    expect([fetchItem().text, host.viewInProgress('ticketree.stories'), host.viewInProgress('ticketree.reference')]).toEqual(['fetched just now', false, false]);
  });

  describe('with the automatic fetch', () => {
    /** A window whose repos were all fetched when it opened, so that the clock asks for the first cycle 15 minutes later. */
    async function openCycle(git: GitPort): Promise<ManualClock> {
      host.setWorkspaceFolders(['/workspace']);
      host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
      const clock = createManualClock();
      const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: keepingTheTime(git, clock), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
      await api.statusesRead();
      await api.referencesWritten();
      await clock.advance(0);
      return clock;
    }

    it('asks for no bar in any view during a cycle of 6 repos that the clock started, and the item turns', async () => {
      const watch = watching(createExampleGit('/workspace'));
      const clock = await openCycle(watch.git);
      await clock.advance(15 * 60_000);
      expect(watch.seen.map(({ text }) => text)).toEqual([1, 2, 3, 4, 5, 6].map((position) => `$(sync~spin) Syncing ${position} of 6`));
      expect(watch.seen.flatMap(({ bars }) => bars)).toEqual([]);
      expect(host.progressRequests).toEqual([]);
    });

    it('asks for the bar in Stories and Reference, and not in Where am I, from the press of Sync this Story on the Story 200 in a cycle at Syncing 2 of 6, until the round ends', async () => {
      const spy = spyOn(createExampleGit('/workspace'));
      let press: Promise<unknown> | undefined;
      const watch = watching(spy.git, async (_folder, seen) => {
        if (seen.length !== 2) return;
        // The second fetch of the cycle: the item says 2 of 6 and no bar is on.
        expect([fetchItem().text, host.progressRequests]).toEqual(['$(sync~spin) Syncing 2 of 6', []]);
        press = Promise.resolve(vscode.commands.executeCommand(SYNC_STORY.command, story));
        await Promise.resolve();
      });
      const clock = await openCycle(watch.git);
      // Found before the cycle, so that the press lands while the second fetch runs, however many rows the walk to it passes.
      const story = await treeRow(VIEW, '200 Invoice list filters');
      await clock.advance(15 * 60_000);
      await press;
      const bars = ['ticketree.stories', 'ticketree.reference'];
      expect(watch.seen.map((one) => one.bars)).toEqual([[], [], bars, bars, bars, bars]);
      expect(host.progressRequests).toEqual([
        { viewId: 'ticketree.stories', open: false },
        { viewId: 'ticketree.reference', open: false },
      ]);
      expect(host.viewInProgress('ticketree.whereAmI')).toBe(false);
      expect(spy.fetched).toHaveLength(6);
    });

    it('asks for the bar from the click on the fetch item in the middle of a cycle', async () => {
      let click: Promise<void> | undefined;
      const watch = watching(createExampleGit('/workspace'), (_folder, seen) => {
        if (seen.length === 3) click = clickFetchItem();
        return Promise.resolve();
      });
      const clock = await openCycle(watch.git);
      await clock.advance(15 * 60_000);
      await click;
      expect(watch.seen.map(({ bars }) => bars.length)).toEqual([0, 0, 0, 2, 2, 2]);
    });

    it('asks for no bar for a press that fetches nothing in the middle of a cycle', async () => {
      let press: Promise<void> | undefined;
      const watch = watching(createExampleGit('/workspace'), (_folder, seen) => {
        if (seen.length === 2) press = pressStory('300 Export invoices to CSV');
        return Promise.resolve();
      });
      const clock = await openCycle(watch.git);
      await clock.advance(15 * 60_000);
      await press;
      expect(host.progressRequests).toEqual([]);
    });

    it('asks for the bar from the start to the end of a round that a press started, and the cycle after it has none', async () => {
      const watch = watching(createExampleGit('/workspace'));
      const clock = await openCycle(watch.git);
      await pressAll();
      expect(watch.seen.map(({ bars }) => bars)).toEqual(Array.from({ length: 6 }, () => ['ticketree.stories', 'ticketree.reference']));
      expect(host.progressRequests).toHaveLength(2);
      watch.seen.length = 0;
      await clock.advance(15 * 60_000);
      expect(watch.seen).toHaveLength(6);
      expect(watch.seen.flatMap(({ bars }) => bars)).toEqual([]);
      expect(host.progressRequests).toHaveLength(2);
    });
  });
});

describe('the pull requests asked again at the Sync, with the example data', () => {
  const ROOT = '/workspace';
  const BILLING = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const WEB_APP = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const SHARED_TYPES = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;
  /** The only pull request of a branch, in this state, with no checks, as gh lists it. */
  const onePr = (number: number, state: 'OPEN' | 'MERGED' | 'CLOSED'): PrListReading => ({
    kind: 'list',
    prs: [{ number, title: `change ${number}`, state, isDraft: false, url: `https://github.example/acme/shared-types/pull/${number}`, isCrossRepository: false, checks: [] }],
  });
  /** The pull request that the branch of ACME-202 gets after the window opened. */
  const NEW_PR = onePr(31, 'OPEN');

  /** Lets what the answers of gh started settle: the next question, and the rows built again. */
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

  /**
   * A gh that answers what `answers` gives for the path at the time of the question, and as the example one for any other, and writes `gh:{path}` in `events` for each question.
   * While `holding` is set, each question waits until the test lets it go.
   */
  function trackedGh(events: string[], answers = new Map<string, PrListReading>()) {
    const inner = createExampleGh();
    const waiting: (() => void)[] = [];
    const tracked = {
      holding: false,
      gh: {
        ...inner,
        async listBranchPrs(worktree, branch) {
          events.push(`gh:${worktree}`);
          if (tracked.holding) await new Promise<void>((resolve) => waiting.push(resolve));
          return answers.get(worktree) ?? inner.listBranchPrs(worktree, branch);
        },
      } satisfies GhPort,
      /** Lets every question that is held answer, one after the other, with the ones they lead to. */
      async letAllGo(): Promise<void> {
        tracked.holding = false;
        for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
          next();
          await settle();
        }
        await settle();
      },
    };
    return tracked;
  }

  /** A git that writes `fetch:{folder}` in `events` when a fetch starts and `fetched:{folder}` when it ends, and runs `during` in the middle. */
  function loggingGit(events: string[], inner: GitPort, during: (folder: string) => Promise<void> = () => Promise.resolve()): GitPort {
    return {
      ...inner,
      async fetch(folder) {
        events.push(`fetch:${folder}`);
        await during(folder);
        const result = await inner.fetch(folder);
        events.push(`fetched:${folder}`);
        return result;
      },
    };
  }

  async function open(git: GitPort, gh: GhPort, clock = createManualClock()): Promise<ManualClock> {
    host.setWorkspaceFolders([ROOT]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const api = start(host.createContext(), { disk: createExampleDisk(ROOT), git: keepingTheTime(git, clock), gh, install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await api.referencesWritten();
    await clock.advance(0);
    await settle();
    return clock;
  }

  /** The row of the pull request of the Sub-task with this label; undefined when it has none. */
  async function prRowOf(subtask: string): Promise<RowSnapshot | undefined> {
    return findRow((await readView(VIEW, manifest)).rows, subtask)?.children.find((row) => row.contextValue.startsWith('pr'));
  }

  const questions = (events: string[]): string[] => events.filter((event) => event.startsWith('gh:'));

  /** The index of the end of the fetch of the repo among the events; -1 when it was not fetched. */
  const fetchedOf = (events: string[], name: string): number => events.findIndex((event) => event.startsWith('fetched:') && event.endsWith(`/${name}`));

  it('asks again for ACME-202 and ACME-201 at Sync this Story on the Story 200, whatever their rows, and takes ACME-202 from no PR to the pull request opened since', async () => {
    const events: string[] = [];
    const answers = new Map<string, PrListReading>();
    const tracked = trackedGh(events, answers);
    await open(createExampleGit(ROOT), tracked.gh);
    expect((await prRowOf('202 shared-types'))?.label).toBe('no PR');
    events.length = 0;

    answers.set(SHARED_TYPES, NEW_PR);
    await pressStory('200 Invoice list filters');
    await tracked.letAllGo();
    expect(questions(events)).toEqual([`gh:${SHARED_TYPES}`, `gh:${WEB_APP}`]);
    expect(await prRowOf('202 shared-types')).toMatchObject({ label: 'PR #31', description: 'open' });
    expect(await prRowOf('201 web-app')).toMatchObject({ label: 'PR #58', description: 'draft · CI failing' });
  });

  it('asks again after the fetch of each repo, for a merged, a closed and a no access row too, and for the Sub-tasks of a repo that are in another Story', async () => {
    const events: string[] = [];
    const answers = new Map<string, PrListReading>([
      [BILLING, { kind: 'failed', detail: 'HTTP 502: Bad Gateway' }],
      [WEB_APP, onePr(58, 'MERGED')],
      [SHARED_TYPES, onePr(31, 'CLOSED')],
    ]);
    const tracked = trackedGh(events, answers);
    await open(loggingGit(events, createExampleGit(ROOT)), tracked.gh);
    expect([(await prRowOf('101 billing-api'))?.description, (await prRowOf('201 web-app'))?.description, (await prRowOf('202 shared-types'))?.description]).toEqual(['no access', 'merged', 'closed']);
    events.length = 0;

    await pressAll();
    await tracked.letAllGo();
    expect(questions(events)).toEqual([`gh:${BILLING}`, `gh:${SHARED_TYPES}`, `gh:${WEB_APP}`]);
    expect(events.indexOf(`gh:${BILLING}`)).toBeGreaterThan(fetchedOf(events, 'billing-api'));
    expect(events.indexOf(`gh:${SHARED_TYPES}`)).toBeGreaterThan(fetchedOf(events, 'shared-types'));
    expect(events.indexOf(`gh:${WEB_APP}`)).toBeGreaterThan(fetchedOf(events, 'web-app'));
  });

  it('asks again for the worktrees of a repo whose fetch failed', async () => {
    const events: string[] = [];
    const tracked = trackedGh(events);
    const git: GitPort = { ...createExampleGit(ROOT), fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }) };
    await open(git, tracked.gh);
    events.length = 0;
    await pressStory('200 Invoice list filters');
    await tracked.letAllGo();
    expect(questions(events)).toEqual([`gh:${SHARED_TYPES}`, `gh:${WEB_APP}`]);
  });

  it('ends the bar of progress and the round of the fetch item with the fetches, while the questions to gh wait, and changes the row when the answer comes', async () => {
    const events: string[] = [];
    const answers = new Map<string, PrListReading>();
    const tracked = trackedGh(events, answers);
    await open(createExampleGit(ROOT), tracked.gh);
    answers.set(SHARED_TYPES, NEW_PR);
    tracked.holding = true;
    await pressStory('200 Invoice list filters');
    await settle();
    expect(host.viewInProgress('ticketree.stories')).toBe(false);
    expect(host.viewInProgress('ticketree.reference')).toBe(false);
    const fetchItem = host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(vscode.StatusBarAlignment.Right));
    expect(fetchItem?.text).toBe('fetched just now');
    expect((await prRowOf('202 shared-types'))?.label).toBe('no PR');
    await tracked.letAllGo();
    expect((await prRowOf('202 shared-types'))?.label).toBe('PR #31');
  });

  describe('with the automatic fetch', () => {
    // Every branch has no pull request, so that the clock of 5 minutes asks for none and every question is the Sync's.
    const noPrs = (): Map<string, PrListReading> => new Map([BILLING, WEB_APP, SHARED_TYPES].map((path) => [path, { kind: 'list', prs: [] }]));

    it('asks gh nothing for the cycle that the clock starts, billing-api and the others alike', async () => {
      const events: string[] = [];
      const tracked = trackedGh(events, noPrs());
      const clock = await open(loggingGit(events, createExampleGit(ROOT)), tracked.gh);
      events.length = 0;
      await clock.advance(15 * 60_000);
      await settle();
      expect(events.filter((event) => event.startsWith('fetched:'))).toHaveLength(6);
      expect(fetchedOf(events, 'billing-api')).toBeGreaterThanOrEqual(0);
      expect(questions(events)).toEqual([]);
    });

    it('asks for the worktrees of the repos of Sync this Story pressed in a cycle after their fetch, and for those of no other repo', async () => {
      const events: string[] = [];
      let press: Promise<void> | undefined;
      const tracked = trackedGh(events, noPrs());
      const git = loggingGit(events, createExampleGit(ROOT), (folder) => {
        // The fetch of billing-api, the second of the cycle: shared-types and web-app still wait.
        if (folder.endsWith('/billing-api') && press === undefined) press = pressStory('200 Invoice list filters');
        return Promise.resolve();
      });
      const clock = await open(git, tracked.gh);
      events.length = 0;
      await clock.advance(15 * 60_000);
      await press;
      await tracked.letAllGo();
      expect(questions(events)).toEqual([`gh:${SHARED_TYPES}`, `gh:${WEB_APP}`]);
      expect(events.indexOf(`gh:${SHARED_TYPES}`)).toBeGreaterThan(fetchedOf(events, 'shared-types'));
      expect(events.indexOf(`gh:${WEB_APP}`)).toBeGreaterThan(fetchedOf(events, 'web-app'));
    });

    it('asks at once for the worktrees of a repo whose fetch is over in the cycle when Sync this Story asks for it, and after its fetch for the one that is on', async () => {
      const events: string[] = [];
      let press: Promise<void> | undefined;
      const tracked = trackedGh(events, noPrs());
      const git = loggingGit(events, createExampleGit(ROOT), async (folder) => {
        // The fetch of web-app, the last of the cycle: shared-types is over.
        if (!folder.endsWith('/web-app') || press !== undefined) return;
        press = pressStory('200 Invoice list filters');
        await settle();
      });
      const clock = await open(git, tracked.gh);
      events.length = 0;
      await clock.advance(15 * 60_000);
      await press;
      await tracked.letAllGo();
      const fetchedWebApp = fetchedOf(events, 'web-app');
      expect(questions(events)).toEqual([`gh:${SHARED_TYPES}`, `gh:${WEB_APP}`]);
      expect(events.indexOf(`gh:${SHARED_TYPES}`)).toBeLessThan(fetchedWebApp);
      expect(events.indexOf(`gh:${WEB_APP}`)).toBeGreaterThan(fetchedWebApp);
      expect(events.filter((event) => event.startsWith('fetch:'))).toHaveLength(6);
    });
  });
});

describe('the fetch item at rest, with the example data', () => {
  async function open(git: GitPort = createExampleGit('/workspace'), clock = createManualClock(), disk: DiskPort = createExampleDisk('/workspace')): Promise<ManualClock> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const api = start(host.createContext(), { disk, git: keepingTheTime(git, clock), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await api.referencesWritten();
    await clock.advance(0);
    return clock;
  }

  const fetchItem = (): (typeof host.statusBarItems)[number] => {
    const item = host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(vscode.StatusBarAlignment.Right));
    if (!item) throw new Error('no item on the right side');
    return item;
  };

  it('says not fetched yet, with the tooltip Sync all repos, when no repo has a fetch that counts and no round goes on', async () => {
    // Every last attempt failed: no repo counts, so the cycle that the window starts at once is the only one for the next 15 minutes, and the item is at rest after it.
    const clock = createManualClock();
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const git: GitPort = { ...createExampleGit('/workspace'), readLastFetch: () => Promise.resolve({ kind: 'failed', time: clock.now() }) };
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await api.referencesWritten();
    await clock.advance(0);
    expect([fetchItem().visible, fetchItem().text, fetchItem().tooltip]).toEqual([true, 'not fetched yet', 'Sync all repos']);
  });

  it('says fetched 4 min ago, with the tooltip Sync all repos, four minutes after the end of a fetch of every repo', async () => {
    const clock = await open();
    await pressAll();
    await clock.advance(0);
    expect(fetchItem().text).toBe('fetched just now');
    await clock.advance(4 * 60_000);
    expect([fetchItem().visible, fetchItem().text, fetchItem().tooltip]).toEqual([true, 'fetched 4 min ago', 'Sync all repos']);
  });

  it('moves from fetched 4 min ago to fetched 5 min ago one minute later, with no event but the clock', async () => {
    const clock = await open();
    await pressAll();
    await clock.advance(4 * 60_000);
    expect(fetchItem().text).toBe('fetched 4 min ago');
    await clock.advance(59_999);
    expect(fetchItem().text).toBe('fetched 4 min ago');
    await clock.advance(1);
    expect(fetchItem().text).toBe('fetched 5 min ago');
  });

  it('counts a fetch that someone else made, as in the terminal, the next time the item reads: at the turn of the minute', async () => {
    const clock = createManualClock();
    // The last attempt failed, so that no repo counts and the window starts one cycle at once and then waits.
    let outside: LastFetchReading = { kind: 'failed', time: clock.now() };
    const git: GitPort = { ...createExampleGit('/workspace'), readLastFetch: () => Promise.resolve(outside) };
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await api.referencesWritten();
    await clock.advance(0);
    expect(fetchItem().text).toBe('not fetched yet');
    outside = { kind: 'fetched', time: clock.now() };
    await clock.advance(60_000);
    expect(fetchItem().text).toBe('fetched 1 min ago');
  });

  it('puts the item on the right side, with no color, and makes its click run Sync all repos', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    expect([fetchItem().alignment, fetchItem().color, fetchItem().backgroundColor, fetchItem().command]).toEqual([vscode.StatusBarAlignment.Right, undefined, undefined, SYNC_ALL.command]);
    const { command } = fetchItem();
    if (typeof command !== 'string') throw new Error('the item has no command of its own');
    await vscode.commands.executeCommand(command);
    expect(spy.fetched).toHaveLength(6);
  });

  it('gives the repos that fetched the time that counts, and leaves out legacy-reports, whose fetch failed and which has no access', async () => {
    const clock = await open();
    await pressAll();
    await clock.advance(10 * 60_000);
    // The five that fetched were fetched at the start; legacy-reports failed at the start too, and it does not hold the item at not fetched yet.
    expect(fetchItem().text).toBe('fetched 10 min ago');
  });

  it('shows no item without a repo to fetch, and shows it when the Reference list gains a repo', async () => {
    // The Reference list is read again after a quiet time of the machine, which the fake timers skip.
    vi.useFakeTimers();
    const clock = createManualClock();
    const git = createMemoryGit({}, { '/workspace/billing-api': { kind: 'repo', branch: { kind: 'branch', name: 'main' }, defaultBranch: 'main', localChanges: false, localCommits: 0, shallow: false } });
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': [] });
    const api = start(host.createContext(), { disk: createMemoryDisk({}), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await clock.advance(0);
    expect(fetchItem().visible).toBe(false);
    await vscode.workspace.getConfiguration('ticketree').update('referenceRepos', ['billing-api']);
    await vi.advanceTimersByTimeAsync(QUIET_TIME_MS);
    await clock.advance(0);
    expect([fetchItem().visible, fetchItem().text]).toEqual([true, 'fetched just now']);
  });

  it('shows the item, with no repo on the Reference list, for a repo that only has a worktree', async () => {
    const clock = createManualClock();
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': [] });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await clock.advance(0);
    expect(fetchItem().visible).toBe(true);
  });

  it('stops reading when the extension is disposed: no timer of the clock is left', async () => {
    const clock = createManualClock();
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const context = host.createContext();
    const api = start(context, { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace'), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await clock.advance(0);
    for (const subscription of context.subscriptions) subscription.dispose();
    expect(clock.pending()).toBe(0);
  });
});

describe('Sync this repo, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });
  let scratchCount = 0;

  // One sandbox for the whole file: building it is the slow part. A test puts back what it changes, or works on what no other test reads.
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-sync-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await turnedOn.turnOff();
    await rm(folder, { recursive: true, force: true });
  });

  // The window of each test is off, with its work ended, before the next test cleans the imitation and opens its own.
  afterEach(async () => {
    await turnedOn.turnOff();
  });

  /** Another person pushes a commit to the main branch of the remote of the repo, from a clone of their own. Resolves with the new commit. */
  async function pushToRemote(repo: string, file: string, text: string): Promise<string> {
    const other = join(folder, `${repo}-other-${++scratchCount}`);
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, `${repo}.git`), other);
    await mkdir(dirname(join(other, file)), { recursive: true });
    await writeFile(join(other, file), text);
    await sandbox.git(other, 'add', '-A');
    await sandbox.git(other, 'commit', '--quiet', '-m', `Change ${file}`);
    await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
    return sandbox.git(other, 'rev-parse', 'HEAD');
  }

  async function open(inner: GitPort = git, list: string[] = REFERENCE_REPOS, start = turnedOn.start): Promise<void> {
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': list });
    const clock = createManualClock();
    const api = start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(inner), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await api.referencesWritten();
  }

  const behindOf = (description: string): number => Number(/↓(\d+)/.exec(description)?.[1] ?? 0);
  const descriptionOf = async (label: string): Promise<string> => (await snapshot(label)).description;

  /** A worktree for ACME-102 on a new branch at origin/main, as the user would have after Start; it is taken away at the end. */
  async function withWorktreeOfAcme102(body: (path: string) => Promise<void>): Promise<void> {
    const path = sandbox.worktree('ACME-100', 'ACME-102', 'web-app');
    await sandbox.git(sandbox.reference('web-app'), 'worktree', 'add', '--quiet', '--no-track', '-b', 'ACME-102-late-fee-row', path, 'origin/main');
    try {
      await body(path);
    } finally {
      await sandbox.git(sandbox.reference('web-app'), 'worktree', 'remove', '--force', path);
      await sandbox.git(sandbox.reference('web-app'), 'branch', '--quiet', '-D', 'ACME-102-late-fee-row');
    }
  }

  it('fetches only web-app for ACME-201, and reads again all the worktrees of web-app, with the one made for ACME-102, and no other', async () => {
    await withWorktreeOfAcme102(async (acme102) => {
      await pushToRemote('web-app', 'docs/NOTES.md', 'a new note\n');
      const spy = spyOn(git);
      await open(spy.git);
      const [behind201, behind102] = [behindOf(await descriptionOf('201 web-app')), behindOf(await descriptionOf('102 web-app'))];
      spy.read.length = 0;
      await press('201 web-app');
      expect(spy.fetched).toEqual([sandbox.reference('web-app')]);
      expect([...spy.read].sort()).toEqual([acme102, sandbox.worktree('ACME-200', 'ACME-201', 'web-app')].sort());
      expect(behindOf(await descriptionOf('201 web-app'))).toBe(behind201 + 1);
      expect(behindOf(await descriptionOf('102 web-app'))).toBe(behind102 + 1);
    });
  });

  it('fetches a repo that is not on the Reference list in the folder of its first worktree, which updates the refs of the others, and advances no Reference', async () => {
    await withWorktreeOfAcme102(async (acme102) => {
      await pushToRemote('web-app', 'docs/NOTES.md', 'another note\n');
      const spy = spyOn(git);
      await open(spy.git, REFERENCE_REPOS.filter((name) => name !== 'web-app'));
      const behind201 = behindOf(await descriptionOf('201 web-app'));
      await press('201 web-app');
      // The worktree of ACME-102 comes first in the order of the Stories, though the button was pressed on ACME-201.
      expect(spy.fetched).toEqual([acme102]);
      expect(spy.advanced).toEqual([]);
      expect(behindOf(await descriptionOf('201 web-app'))).toBe(behind201 + 1);
    });
  });

  it('does not touch a Reference with a file that the user changed, which stays changed at the same commit, and still fetches it', async () => {
    const reference = sandbox.reference('shared-types');
    const before = await sandbox.git(reference, 'rev-parse', 'HEAD');
    await writeFile(join(reference, 'README.md'), '# edited by the user\n');
    try {
      const pushed = await pushToRemote('shared-types', 'docs/NOTES.md', 'a new note\n');
      await open();
      await press('202 shared-types');
      expect(await sandbox.git(reference, 'rev-parse', 'HEAD')).toBe(before);
      expect(await sandbox.git(reference, 'rev-parse', 'origin/main')).toBe(pushed);
      expect(await readFile(join(reference, 'README.md'), 'utf8')).toBe('# edited by the user\n');
    } finally {
      await sandbox.git(reference, 'checkout', '--quiet', '--', 'README.md');
    }
  });

  it('does not touch a Reference with a commit of its own, which stays at that commit', async () => {
    const reference = sandbox.reference('shared-types');
    await sandbox.git(reference, 'switch', '--quiet', 'main');
    await writeFile(join(reference, 'mine.md'), 'mine\n');
    await sandbox.git(reference, 'add', 'mine.md');
    await sandbox.git(reference, 'commit', '--quiet', '-m', 'My own commit');
    const mine = await sandbox.git(reference, 'rev-parse', 'HEAD');
    try {
      const pushed = await pushToRemote('shared-types', 'docs/OTHER.md', 'other note\n');
      const spy = spyOn(git);
      await open(spy.git);
      await press('202 shared-types');
      expect(await sandbox.git(reference, 'rev-parse', 'HEAD')).toBe(mine);
      expect(await sandbox.git(reference, 'rev-parse', 'origin/main')).toBe(pushed);
      expect(spy.advanced).toEqual([]);
    } finally {
      await sandbox.git(reference, 'reset', '--quiet', '--hard', 'HEAD~1');
    }
  });

  describe('after a new commit on the main branch of the remote of billing-api', () => {
    const reference = (): string => sandbox.reference('billing-api');
    const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
    let pushed: string;
    let before: { description: string; staged: string; contents: string[]; branch: string; head: string };
    let after: typeof before;
    let messages: typeof host.messages;
    // The window of the Sync, on for all the tests below: the step at the end of each test of the group around them does not turn it off.
    const shared = createTurnedOn();

    async function stateOfAcme101(): Promise<typeof before> {
      return {
        description: await descriptionOf('101 billing-api'),
        staged: await sandbox.git(acme101(), 'diff', '--cached', '--name-only'),
        contents: await Promise.all(['src/late-fee.ts', 'src/late-fee.test.ts'].map((file) => readFile(join(acme101(), file), 'utf8'))),
        branch: await sandbox.git(acme101(), 'branch', '--show-current'),
        head: await sandbox.git(acme101(), 'rev-parse', 'HEAD'),
      };
    }

    // The tests below only read what one Sync did, so that none depends on another.
    beforeAll(async () => {
      pushed = await pushToRemote('billing-api', 'docs/NOTES.md', 'a new note\n');
      host.reset();
      host.loadConfigurationDefaults(manifest);
      await open(git, REFERENCE_REPOS, shared.start);
      before = await stateOfAcme101();
      await press('101 billing-api');
      after = await stateOfAcme101();
      // The cleaning before each test wipes the messages, so the tests read what the window showed here.
      messages = [...host.messages];
    });

    afterAll(async () => {
      await shared.turnOff();
    });

    it('takes the Reference of billing-api to that commit', async () => {
      expect(await sandbox.git(reference(), 'rev-parse', 'HEAD')).toBe(pushed);
    });

    it('takes the description of ACME-101 from ↓3 ●2 to ↓4 ●2', () => {
      expect([before.description, after.description]).toEqual(['↓3 ●2', '↓4 ●2']);
    });

    it('leaves the two files of ACME-101 staged, with the same contents, and its branch at the same commit', () => {
      expect(after.staged).toBe('src/late-fee.test.ts\nsrc/late-fee.ts');
      expect(after.contents).toEqual(before.contents);
      expect([after.branch, after.head]).toEqual([before.branch, before.head]);
    });

    it('asks for no confirmation', () => {
      expect(messages).toEqual([]);
    });
  });

  describe('Sync all repos', () => {
    it('fetches the six repos, leaves the Reference of admin-tools on its branch at the same commit, and goes on past legacy-reports, which has no remote', async () => {
      const admin = sandbox.reference('admin-tools');
      const before = { branch: await sandbox.git(admin, 'branch', '--show-current'), head: await sandbox.git(admin, 'rev-parse', 'HEAD') };
      const spy = spyOn(git);
      host.reset();
      host.loadConfigurationDefaults(manifest);
      await open(spy.git);
      await pressAll();
      expect([...spy.fetched].sort()).toEqual(REFERENCE_REPOS.map((name) => sandbox.reference(name)).sort());
      expect(spy.advanced).not.toContain(admin);
      expect({ branch: await sandbox.git(admin, 'branch', '--show-current'), head: await sandbox.git(admin, 'rev-parse', 'HEAD') }).toEqual(before);
      expect(before.branch).toBe('ACME-104-audit-log');
      expect(host.messages).toEqual([]);
    });
  });
});
