import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { findRow, readView } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { recordingFetches } from '../../sim/ports/fetched-at.ts';
import { EXAMPLE_NOW, createManualClock, type ManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import type { GitPort } from '../core/ports.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';

const MINUTE = 60_000;
const VIEW = 'ticketree.stories';

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

/** The item Busca: the only one of the right side. */
const busca = (): (typeof host.statusBarItems)[number] => {
  const item = host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(vscode.StatusBarAlignment.Right));
  if (!item) throw new Error('no item on the right side');
  return item;
};

/** `inner` that tells the folders it fetched, and what the item Busca and the views showed when each fetch started. */
function watching(inner: GitPort): { git: GitPort; fetched: string[]; seen: { text: string; tooltip: unknown }[] } {
  const fetched: string[] = [];
  const seen: { text: string; tooltip: unknown }[] = [];
  const git: GitPort = {
    ...inner,
    fetch(folder) {
      fetched.push(folder);
      seen.push({ text: busca().text, tooltip: busca().tooltip });
      return inner.fetch(folder);
    },
  };
  return { git, fetched, seen };
}

async function openWith(git: GitPort, clock: ManualClock, workspace = '/workspace', disk = createExampleDisk('/workspace'), context = host.createContext()): Promise<void> {
  host.setWorkspaceFolders([workspace]);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(context, { disk, git, clock });
  await api.statusesRead();
  await api.referencesWritten();
  // The first reading of the last fetch of the repos, and the cycle that it decides.
  await clock.advance(0);
}

describe('the automatic fetch, with the example data', () => {
  it('shows the item Busca from Syncing 1 of 6 to Syncing 6 of 6, with no tooltip, in the cycle that starts when the window is turned on for repos that were never fetched', async () => {
    const clock = createManualClock();
    const watch = watching(recordingFetches(createExampleGit('/workspace'), clock, { kind: 'never' }));
    await openWith(watch.git, clock);
    expect(watch.seen).toEqual([1, 2, 3, 4, 5, 6].map((position) => ({ text: `$(sync~spin) Syncing ${position} of 6`, tooltip: undefined })));
    expect([busca().text, busca().tooltip]).toEqual(['fetched just now', 'Sync all repos']);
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
});

/** `inner`, with every fetch failing, as when the token of the environment reaches no repo. */
const failingEverywhere = (inner: GitPort): GitPort => ({ ...inner, fetch: () => Promise.resolve({ kind: 'failed', detail: 'fatal: no access', output: 'fatal: no access' }) });

describe('the item Busca when no repo reaches the remote, with the example data', () => {
  it('shows the time of the last fetch that worked, going on from it, and not not fetched yet, at the end of the cycle in which all six failed', async () => {
    const clock = createManualClock();
    await openWith(recordingFetches(failingEverywhere(createExampleGit('/workspace')), clock), clock);
    expect(busca().text).toBe('fetched just now');
    await clock.advance(15 * MINUTE);
    expect([busca().text, busca().tooltip]).toEqual(['fetched 15 min ago', 'Sync all repos']);
    await clock.advance(MINUTE);
    expect(busca().text).toBe('fetched 16 min ago');
    expect(host.messages).toEqual([]);
  });

  it('keeps that time in the workspaceState: a window opened again on it shows the same time, 3 h later, and not not fetched yet', async () => {
    const clock = createManualClock();
    const context = host.createContext();
    await openWith(recordingFetches(failingEverywhere(createExampleGit('/workspace')), clock), clock, '/workspace', createExampleDisk('/workspace'), context);
    await clock.advance(15 * MINUTE);
    expect(busca().text).toBe('fetched 15 min ago');

    // The window is closed and opened 3 h later: nothing is in memory but the workspaceState, and each repo says that its last attempt failed.
    host.reset();
    host.loadConfigurationDefaults(manifest);
    const later = createManualClock(EXAMPLE_NOW + 3 * 60 * MINUTE);
    const failedBefore: GitPort = { ...failingEverywhere(createExampleGit('/workspace')), readLastFetch: () => Promise.resolve({ kind: 'failed', time: EXAMPLE_NOW + 15 * MINUTE }) };
    await openWith(failedBefore, later, '/workspace', createExampleDisk('/workspace'), host.createContext('/extension', context));
    expect(busca().text).toBe('fetched 3 h ago');
    await later.advance(45 * MINUTE);
    expect(busca().text).toBe('fetched 3 h ago');
    await later.advance(15 * MINUTE);
    expect(busca().text).toBe('fetched 4 h ago');
  });

  it('says not fetched yet when no time was ever stored, in a window opened with every repo failed', async () => {
    const clock = createManualClock();
    const failedBefore: GitPort = { ...failingEverywhere(createExampleGit('/workspace')), readLastFetch: () => Promise.resolve({ kind: 'failed', time: EXAMPLE_NOW }) };
    await openWith(failedBefore, clock);
    expect(busca().text).toBe('not fetched yet');
  });

  it('stores the time that counts only when it changes, and shows no message when the store fails', async () => {
    const clock = createManualClock();
    const context = host.createContext();
    const updates: unknown[] = [];
    const { workspaceState } = context;
    Object.assign(context, { workspaceState: { ...workspaceState, get: workspaceState.get.bind(workspaceState), update: (key: string, value: unknown) => (updates.push(value), Promise.reject(new Error('disk full'))) } });
    await openWith(recordingFetches(createExampleGit('/workspace'), clock), clock, '/workspace', createExampleDisk('/workspace'), context);
    await clock.advance(10 * MINUTE);
    expect(updates).toEqual([EXAMPLE_NOW]);
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree')).toContain('ticketree.lastFetch: disk full');
    expect(busca().text).toBe('fetched 10 min ago');
  });
});

// A cycle reads the whole Reference list again after each repo, and every reading starts several git processes: on a slow machine that takes more than the default.
describe('the automatic fetch, with the real adapters and the sandbox', { timeout: 120_000 }, () => {
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-refresh-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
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

    // The tests below only read what one cycle did, so that none depends on another.
    beforeAll(async () => {
      pushed = await pushToRemote('billing-api', 'docs/NOTES.md', 'a new note\n');
      host.reset();
      host.loadConfigurationDefaults(manifest);
      const clock = createManualClock();
      const spy = watching(recordingFetches(git, clock));
      fetched = spy.fetched;
      await openWith(spy.git, clock, sandbox.workspace, createNodeDisk());
      before = await stateOf();
      await clock.advance(15 * MINUTE);
      // The cycle runs on real git: it is over when the six repos were fetched and the item is back at rest.
      await vi.waitFor(() => {
        expect(spy.fetched).toHaveLength(6);
        expect(busca().text).toMatch(/^fetched /);
      }, { timeout: 100_000, interval: 100 });
      after = await stateOf();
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
      expect(host.messages).toEqual([]);
      expect(host.outputShown('Ticketree')).toBe(false);
    });
  });
});
