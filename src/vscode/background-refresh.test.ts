import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { findRow, readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { recordingFetches } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { EXAMPLE_NOW, createManualClock, type ManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import type { GitPort, LastFetchReading } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { SYNC_ALL } from '../core/sync-repos.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const MINUTE = 60_000;
const VIEW = 'ticketree.stories';

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

/** The fetch item: the only one of the right side. */
const fetchItem = (): (typeof host.statusBarItems)[number] => {
  const item = host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(vscode.StatusBarAlignment.Right));
  if (!item) throw new Error('no item on the right side');
  return item;
};

/** `inner` that tells the folders it fetched, and what the fetch item and the views showed when each fetch started. */
function watching(inner: GitPort): { git: GitPort; fetched: string[]; seen: { text: string; tooltip: unknown }[] } {
  const fetched: string[] = [];
  const seen: { text: string; tooltip: unknown }[] = [];
  const git: GitPort = {
    ...inner,
    fetch(folder) {
      fetched.push(folder);
      seen.push({ text: fetchItem().text, tooltip: fetchItem().tooltip });
      return inner.fetch(folder);
    },
  };
  return { git, fetched, seen };
}

async function openWith(git: GitPort, clock: ManualClock, workspace = '/workspace', disk = createExampleDisk('/workspace'), context = host.createContext(), turnOn = start, referenceRepos: readonly string[] = REFERENCE_REPOS): Promise<void> {
  host.setWorkspaceFolders([workspace]);
  host.setConfiguration({ 'ticketree.referenceRepos': referenceRepos });
  const api = turnOn(context, { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
  await api.statusesRead();
  await api.referencesWritten();
  // The first reading of the last fetch of the repos, and the cycle that it decides.
  await clock.advance(0);
}

describe('the automatic fetch, with the example data', () => {
  it('shows the fetch item from Syncing 1 of 6 to Syncing 6 of 6, with no tooltip, in the cycle that starts when the window is turned on for repos that were never fetched', async () => {
    const clock = createManualClock();
    const watch = watching(recordingFetches(createExampleGit('/workspace'), clock, { kind: 'never' }));
    await openWith(watch.git, clock);
    expect(watch.seen).toEqual([1, 2, 3, 4, 5, 6].map((position) => ({ text: `$(sync~spin) Syncing ${position} of 6`, tooltip: undefined })));
    expect([fetchItem().text, fetchItem().tooltip]).toEqual(['fetched just now', 'Sync all repos']);
  });

  it('fetches nothing before minute 15, and at minute 15 fetches each of the six repos once, in its Reference, one at a time', async () => {
    const clock = createManualClock();
    const spy = watching(recordingFetches(createExampleGit('/workspace'), clock));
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
    await openWith(git, clock);
    await clock.advance(15 * MINUTE - 1);
    expect(spy.fetched).toEqual([]);
    await clock.advance(1);
    expect([...spy.fetched].sort()).toEqual(REFERENCE_REPOS.map((name) => `/workspace/${name}`));
    expect(most).toBe(1);
  });

  it('runs the cycle in the same way with the window out of focus', async () => {
    host.setWindowFocused(false);
    const clock = createManualClock();
    const spy = watching(recordingFetches(createExampleGit('/workspace'), clock));
    await openWith(spy.git, clock);
    await clock.advance(15 * MINUTE);
    expect(spy.fetched).toHaveLength(6);
    expect(spy.seen.map(({ text }) => text)).toEqual([1, 2, 3, 4, 5, 6].map((position) => `$(sync~spin) Syncing ${position} of 6`));
  });

  it('goes on to the other five repos when the fetch of legacy-reports fails, and shows no message', async () => {
    const clock = createManualClock();
    const spy = watching(recordingFetches(createExampleGit('/workspace'), clock));
    await openWith(spy.git, clock);
    await clock.advance(15 * MINUTE);
    expect(spy.fetched).toContain('/workspace/legacy-reports');
    expect(spy.fetched).toHaveLength(6);
    expect(host.messages).toEqual([]);
    expect(host.outputShown('Ticketree')).toBe(false);
  });

  it('fetches again 15 minutes after the first cycle, and not before', async () => {
    const clock = createManualClock();
    const spy = watching(recordingFetches(createExampleGit('/workspace'), clock));
    const git = spy.git;
    await openWith(git, clock);
    await clock.advance(15 * MINUTE);
    expect(spy.fetched).toHaveLength(6);
    await clock.advance(15 * MINUTE - 1);
    expect(spy.fetched).toHaveLength(6);
    await clock.advance(1);
    expect(spy.fetched).toHaveLength(12);
  });

  it('waits 15 minutes after the end of each cycle with the example git, whose time no fetch changes: one cycle at minute 15 and one at minute 30', async () => {
    const clock = createManualClock();
    const minutes: number[] = [];
    const example = createExampleGit('/workspace');
    const git: GitPort = {
      ...example,
      fetch(folder) {
        minutes.push((clock.now() - EXAMPLE_NOW) / MINUTE);
        // A fetch after the twelfth never ends, so that cycles started one after another at the same instant stop the queue instead of the test: the vitest timeout cannot fire while they run.
        return minutes.length > 12 ? new Promise(() => undefined) : example.fetch(folder);
      },
    };
    await openWith(git, clock);
    await clock.advance(30 * MINUTE);
    expect(minutes).toEqual([...Array<number>(6).fill(15), ...Array<number>(6).fill(30)]);
  });
});

describe('the automatic fetch of the repos that the scope all reaches, with the example data', () => {
  const WEB_APP_WORKTREE = '/workspace/z-tickets/ACME-200/ACME-201/web-app';

  it('waits for the time of the worktree of web-app, out of the Reference list and older than the others, and then fetches that worktree and the five Reference repos', async () => {
    // The window opens at minute 10: the worktree of web-app was fetched at minute 0, and the five clones just now.
    const clock = createManualClock(EXAMPLE_NOW + 10 * MINUTE);
    const recorded = recordingFetches(createExampleGit('/workspace'), clock);
    const watch = watching(recorded);
    const git: GitPort = {
      ...watch.git,
      readLastFetch: (folder) => (watch.fetched.includes(folder) ? recorded.readLastFetch(folder) : Promise.resolve({ kind: 'fetched', time: folder === WEB_APP_WORKTREE ? EXAMPLE_NOW : EXAMPLE_NOW + 10 * MINUTE })),
    };
    await openWith(git, clock, '/workspace', createExampleDisk('/workspace'), host.createContext(), start, REFERENCE_REPOS.filter((name) => name !== 'web-app'));
    expect(fetchItem().text).toBe('fetched 10 min ago');
    await clock.advance(5 * MINUTE - 1);
    expect(watch.fetched).toEqual([]);
    await clock.advance(1);
    expect([...watch.fetched].sort()).toEqual([...REFERENCE_REPOS.filter((name) => name !== 'web-app').map((name) => `/workspace/${name}`), WEB_APP_WORKTREE].sort());
  });

  it('says not fetched yet with the tooltip Sync all repos, and starts no fetch in the 14 minutes after the cycle of the opening, when docs-site is never fetched and the fetches work', async () => {
    const clock = createManualClock();
    const recorded = recordingFetches(createExampleGit('/workspace'), clock);
    const watch = watching(recorded);
    // A repo that no fetch records, as one whose FETCH_HEAD git leaves out: the reading says never before and after each fetch.
    const git: GitPort = { ...watch.git, readLastFetch: (folder) => (folder === '/workspace/docs-site' ? Promise.resolve({ kind: 'never' }) : recorded.readLastFetch(folder)) };
    await openWith(git, clock);
    // The cycle of the opening fetched the six repos, and docs-site is still never fetched at the end of it.
    expect(watch.fetched).toHaveLength(6);
    expect([fetchItem().text, fetchItem().tooltip]).toEqual(['not fetched yet', 'Sync all repos']);
    await clock.advance(14 * MINUTE);
    expect(watch.fetched).toHaveLength(6);
    expect([fetchItem().text, fetchItem().tooltip]).toEqual(['not fetched yet', 'Sync all repos']);
  });
});

/**
 * `inner`, with the reading of the last fetch under the control of the test: `hold` makes the next reading wait for `release`, which is what a slow disk does, and `failing` makes every reading fail
 * while it is set. `onFetch` is called when a fetch starts, with the folder, for the test to hold the reading that the end of the round starts.
 */
function slowReads(inner: GitPort, onFetch: (folder: string) => void = () => undefined) {
  const control = { gate: undefined as Promise<void> | undefined, failing: false };
  let release = (): void => undefined;
  const git: GitPort = {
    ...inner,
    fetch(folder) {
      onFetch(folder);
      return inner.fetch(folder);
    },
    async readLastFetch(folder) {
      const held = control.gate;
      control.gate = undefined;
      await held;
      if (control.failing) throw new Error('cannot read FETCH_HEAD');
      return inner.readLastFetch(folder);
    },
  };
  return {
    git,
    control,
    hold(): void {
      control.gate = new Promise<void>((resolve) => (release = resolve));
    },
    release: (): void => release(),
  };
}

describe('the fetch item at the start and at the end of a round, with the example data', () => {
  const LAST_REPO = '/workspace/web-app';

  it('goes from Syncing 6 of 6 straight to fetched just now at the end of a cycle of the clock, with the reading of the end held, and never shows the text of before', async () => {
    const clock = createManualClock();
    const slow = slowReads(recordingFetches(createExampleGit('/workspace'), clock), (folder) => folder === LAST_REPO && slow.hold());
    await openWith(slow.git, clock);
    await clock.advance(15 * MINUTE);
    expect(fetchItem().text).toBe('$(sync~spin) Syncing 6 of 6');
    slow.release();
    await clock.advance(0);
    expect([fetchItem().text, fetchItem().tooltip]).toEqual(['fetched just now', 'Sync all repos']);
  });

  it('goes from Syncing 6 of 6 straight to fetched just now at the end of a Sync all repos that was clicked', async () => {
    const clock = createManualClock();
    const slow = slowReads(recordingFetches(createExampleGit('/workspace'), clock), (folder) => folder === LAST_REPO && slow.hold());
    await openWith(slow.git, clock);
    await clock.advance(4 * MINUTE);
    expect(fetchItem().text).toBe('fetched 4 min ago');
    await vscode.commands.executeCommand(SYNC_ALL.command);
    expect(fetchItem().text).toBe('$(sync~spin) Syncing 6 of 6');
    slow.release();
    await clock.advance(0);
    expect(fetchItem().text).toBe('fetched just now');
  });

  it('leaves Syncing with the text of before when the reading of the end fails, and shows the new time with the reading of the next minute', async () => {
    const clock = createManualClock();
    const slow = slowReads(recordingFetches(createExampleGit('/workspace'), clock), (folder) => folder === LAST_REPO && (slow.control.failing = true));
    await openWith(slow.git, clock);
    await clock.advance(4 * MINUTE);
    await vscode.commands.executeCommand(SYNC_ALL.command);
    await clock.advance(0);
    expect(fetchItem().text).toBe('fetched 4 min ago');
    slow.control.failing = false;
    await clock.advance(MINUTE);
    expect(fetchItem().text).toBe('fetched 1 min ago');
  });

  it('shows Syncing 1 of 6 for a Sync all repos clicked before the first reading of the last fetch, and fetched just now at the end of it', async () => {
    const clock = createManualClock();
    const slow = slowReads(recordingFetches(createExampleGit('/workspace'), clock));
    const watch = watching(slow.git);
    // The first reading waits for the disk, so the window knows no repo yet when the click comes.
    slow.hold();
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: watch.git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
    await api.statusesRead();
    await api.referencesWritten();
    expect(host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(vscode.StatusBarAlignment.Right))?.visible).not.toBe(true);
    await vscode.commands.executeCommand(SYNC_ALL.command);
    expect(watch.seen.map(({ text }) => text)).toEqual([1, 2, 3, 4, 5, 6].map((position) => `$(sync~spin) Syncing ${position} of 6`));
    slow.release();
    await clock.advance(0);
    expect(fetchItem().text).toBe('fetched just now');
  });
});

/** `inner`, with every fetch failing, as when the token of the environment reaches no repo. */
const failingEverywhere = (inner: GitPort): GitPort => ({ ...inner, fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: no access', output: 'fatal: no access' }) });

describe('the fetch item when no repo reaches the remote, with the example data', () => {
  it('shows the time of the last fetch that worked, going on from it, and not not fetched yet, at the end of the cycle in which all six failed', async () => {
    const clock = createManualClock();
    await openWith(recordingFetches(failingEverywhere(createExampleGit('/workspace')), clock), clock);
    expect(fetchItem().text).toBe('fetched just now');
    await clock.advance(15 * MINUTE);
    expect([fetchItem().text, fetchItem().tooltip]).toEqual(['fetched 15 min ago', 'Sync all repos']);
    await clock.advance(MINUTE);
    expect(fetchItem().text).toBe('fetched 16 min ago');
    expect(host.messages).toEqual([]);
  });

  it('keeps that time in the workspaceState: a window opened again on it shows the same time, 3 h later, and not not fetched yet', async () => {
    const clock = createManualClock();
    const context = host.createContext();
    await openWith(recordingFetches(failingEverywhere(createExampleGit('/workspace')), clock), clock, '/workspace', createExampleDisk('/workspace'), context);
    await clock.advance(15 * MINUTE);
    expect(fetchItem().text).toBe('fetched 15 min ago');

    // The window is closed and opened 3 h later: nothing is in memory but the workspaceState, and each repo says that its last attempt failed.
    host.reset();
    host.loadConfigurationDefaults(manifest);
    const later = createManualClock(EXAMPLE_NOW + 3 * 60 * MINUTE);
    const failedBefore: GitPort = { ...failingEverywhere(createExampleGit('/workspace')), readLastFetch: () => Promise.resolve({ kind: 'failed', time: EXAMPLE_NOW + 15 * MINUTE }) };
    await openWith(failedBefore, later, '/workspace', createExampleDisk('/workspace'), host.createContext('/extension', context));
    expect(fetchItem().text).toBe('fetched 3 h ago');
    await later.advance(45 * MINUTE);
    expect(fetchItem().text).toBe('fetched 3 h ago');
    await later.advance(15 * MINUTE);
    expect(fetchItem().text).toBe('fetched 4 h ago');
  });

  it('says not fetched yet when no time was ever stored, in a window opened with every repo failed', async () => {
    const clock = createManualClock();
    const failedBefore: GitPort = { ...failingEverywhere(createExampleGit('/workspace')), readLastFetch: () => Promise.resolve({ kind: 'failed', time: EXAMPLE_NOW }) };
    await openWith(failedBefore, clock);
    expect(fetchItem().text).toBe('not fetched yet');
  });

  it('deletes the stored time when a repo that counts was never fetched, and a window opened again on it with every repo failing says not fetched yet', async () => {
    const clock = createManualClock();
    const context = host.createContext();
    let readings: 'fetched' | 'docs-site never' | 'failed' = 'fetched';
    const reading = (folder: string): LastFetchReading => {
      if (readings === 'failed') return { kind: 'failed', time: EXAMPLE_NOW };
      return readings === 'docs-site never' && folder.endsWith('/docs-site') ? { kind: 'never' } : { kind: 'fetched', time: EXAMPLE_NOW };
    };
    const git: GitPort = { ...failingEverywhere(createExampleGit('/workspace')), readLastFetch: (folder) => Promise.resolve(reading(folder)) };
    await openWith(git, clock, '/workspace', createExampleDisk('/workspace'), context);
    expect(context.workspaceState.get('ticketree.lastFetch')).toBe(EXAMPLE_NOW);

    readings = 'docs-site never';
    await clock.advance(MINUTE);
    expect(fetchItem().text).toBe('not fetched yet');
    expect(context.workspaceState.keys()).not.toContain('ticketree.lastFetch');

    // The window is closed and opened again with the same workspaceState, and every repo failed.
    readings = 'failed';
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await openWith(git, createManualClock(EXAMPLE_NOW + 20 * MINUTE), '/workspace', createExampleDisk('/workspace'), host.createContext('/extension', context));
    expect(fetchItem().text).toBe('not fetched yet');
  });

  it('stores the time that counts only when it changes, and shows no message when the store fails', async () => {
    const clock = createManualClock();
    const context = host.createContext();
    const updates: unknown[] = [];
    const { workspaceState } = context;
    Object.assign(context, { workspaceState: { ...workspaceState, get: workspaceState.get.bind(workspaceState), update: (key: string, value: unknown) => (key === 'ticketree.lastFetch' && updates.push(value), Promise.reject(new Error('disk full'))) } });
    await openWith(recordingFetches(createExampleGit('/workspace'), clock), clock, '/workspace', createExampleDisk('/workspace'), context);
    await clock.advance(10 * MINUTE);
    expect(updates).toEqual([EXAMPLE_NOW]);
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toContain('ticketree.lastFetch: disk full');
    expect(fetchItem().text).toBe('fetched 10 min ago');
  });

  it('writes one line with no user and no password when the store of the time fails, with an error of two lines', async () => {
    const clock = createManualClock();
    const context = host.createContext();
    host.failWorkspaceState("fatal: unable to access 'https://user:token@example.test/web-app.git/'\nhint: check the address");
    await openWith(recordingFetches(createExampleGit('/workspace'), clock), clock, '/workspace', createExampleDisk('/workspace'), context);
    await clock.advance(10 * MINUTE);
    expect(host.outputLines('Ticketree')).toContain("ticketree.lastFetch: fatal: unable to access 'https://example.test/web-app.git/'");
    expect(host.outputLines('Ticketree').join('\n')).not.toContain('token');
    expect(host.messages).toEqual([]);
  });
});

describe('the automatic fetch, with the real adapters and the sandbox', () => {
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });
  const turnedOn = createTurnedOn();

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-refresh-'));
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
    const other = join(folder, `${repo}-other`);
    await sandbox.git(folder, 'clone', '--quiet', join(sandbox.remotes, `${repo}.git`), other);
    await mkdir(dirname(join(other, file)), { recursive: true });
    await writeFile(join(other, file), text);
    await sandbox.git(other, 'add', '-A');
    await sandbox.git(other, 'commit', '--quiet', '-m', `Change ${file}`);
    await sandbox.git(other, 'push', '--quiet', 'origin', 'HEAD:main');
    return sandbox.git(other, 'rev-parse', 'HEAD');
  }

  const descriptionOf = async (label: string): Promise<string> => {
    const row = findRow((await readView(VIEW, manifest)).rows, label);
    if (!row) throw new Error(`no row ${label}`);
    return row.description;
  };

  const acme101 = (): string => sandbox.worktree('ACME-100', 'ACME-101', 'billing-api');
  const acme202 = (): string => sandbox.worktree('ACME-200', 'ACME-202', 'shared-types');

  async function stateOf(): Promise<{ description101: string; staged: string; index: string; contents: string[]; branch101: string; head101: string; description202: string; branch202: string; head202: string }> {
    return {
      description101: await descriptionOf('101 billing-api'),
      staged: await sandbox.git(acme101(), 'diff', '--cached', '--name-only'),
      // The mode, the blob and the stage of every entry of the index: what is staged, byte for byte.
      index: await sandbox.git(acme101(), 'ls-files', '--stage'),
      contents: await Promise.all(['src/late-fee.ts', 'src/late-fee.test.ts'].map((file) => readFile(join(acme101(), file), 'utf8'))),
      branch101: await sandbox.git(acme101(), 'branch', '--show-current'),
      head101: await sandbox.git(acme101(), 'rev-parse', 'HEAD'),
      description202: await descriptionOf('202 shared-types'),
      branch202: await sandbox.git(acme202(), 'branch', '--show-current'),
      head202: await sandbox.git(acme202(), 'rev-parse', 'HEAD'),
    };
  }

  describe('after a new commit on the main branch of the remote of billing-api and a cycle', () => {
    let pushed: string;
    let before: Awaited<ReturnType<typeof stateOf>>;
    let after: typeof before;
    let fetched: string[];
    let messages: typeof host.messages;
    let outputShown: boolean;
    // The window of the cycle, on for all the tests below: the step at the end of each test of the group around them does not turn it off.
    const shared = createTurnedOn();

    // The tests below only read what one cycle did, so that none depends on another.
    beforeAll(async () => {
      pushed = await pushToRemote('billing-api', 'docs/NOTES.md', 'a new note\n');
      host.reset();
      host.loadConfigurationDefaults(manifest);
      const clock = createManualClock();
      const spy = watching(recordingFetches(git, clock));
      fetched = spy.fetched;
      await openWith(spy.git, clock, sandbox.workspace, createNodeDisk(), host.createContext(), shared.start);
      before = await stateOf();
      await clock.advance(15 * MINUTE);
      // The cycle runs on real git: it is over when the six repos were fetched and the item is back at rest.
      await vi.waitFor(() => {
        expect(spy.fetched).toHaveLength(6);
        expect(fetchItem().text).toMatch(/^fetched /);
      }, { timeout: 30_000, interval: 100 });
      after = await stateOf();
      // The cleaning before each test wipes the messages and the output channel, so the tests read what the window showed here.
      messages = [...host.messages];
      outputShown = host.outputShown('Ticketree');
    });

    afterAll(async () => {
      await shared.turnOff();
    });

    it('fetches each of the six repos once, in its Reference', () => {
      expect([...fetched].sort()).toEqual(REFERENCE_REPOS.map((name) => sandbox.reference(name)).sort());
    });

    it('takes the Reference of billing-api to that commit', async () => {
      expect(await sandbox.git(sandbox.reference('billing-api'), 'rev-parse', 'HEAD')).toBe(pushed);
    });

    it('takes the description of ACME-101 from ↓3 ●2 to ↓4 ●2', () => {
      expect([before.description101, after.description101]).toEqual(['↓3 ●2', '↓4 ●2']);
    });

    it('leaves the two files of ACME-101 staged, with the same contents, and its branch at the same commit', () => {
      expect(after.staged).toBe('src/late-fee.test.ts\nsrc/late-fee.ts');
      expect(before.index).toContain('src/late-fee.ts');
      expect(after.index).toBe(before.index);
      expect(after.contents).toEqual(before.contents);
      expect([after.branch101, after.head101]).toEqual([before.branch101, before.head101]);
    });

    it('leaves the branch of ACME-202 at the same commit, with the description ⇣4 from remote', () => {
      expect([after.branch202, after.head202]).toEqual([before.branch202, before.head202]);
      expect([before.description202, after.description202]).toEqual(['⇣4 from remote', '⇣4 from remote']);
    });

    it('goes on past legacy-reports, which has no remote, and shows no message', () => {
      expect(fetched).toContain(sandbox.reference('legacy-reports'));
      expect(messages).toEqual([]);
      expect(outputShown).toBe(false);
    });
  });
});
