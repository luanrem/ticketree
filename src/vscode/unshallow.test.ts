import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { paletteCommands, rowMenuActions } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, mergingInConflict, status, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { StatusBarAlignment } from '../../sim/vscode/types.ts';
import type { FetchResult, GitPort, ReferenceReading, UnshallowResult } from '../core/ports.ts';
import { SYNC_SUBTASK } from '../core/sync-repos.ts';
import { UNSHALLOW } from '../core/unshallow.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.reference';
const STORIES = 'ticketree.stories';
const DOCS_SITE = '/workspace/docs-site';
const SHARED_TYPES = '/workspace/shared-types';

async function snapshot(label: string, view = VIEW): Promise<RowSnapshot> {
  const row = findRow((await readView(view, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

const fetchItem = (): string | undefined => host.statusBarItems.find(({ alignment }) => Number(alignment) === Number(StatusBarAlignment.Right))?.text;

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

describe('the button Unshallow, with the port imitated', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** Lets what waits on the timers and on the promises run, as the window does between two things the user does. */
  async function settle(ms = 10_000): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
  }

  /** Opens the window with everything read, with the clock of the test. */
  async function opened(git: GitPort): Promise<void> {
    host.setWorkspaceFolders(['/workspace']);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await settle();
  }

  /** The click on the button Unshallow of the row, which is not waited for: the click is over when the Unshallow is. Boxed, because a promise returned from an async function would be waited for. */
  async function click(label = 'docs-site'): Promise<{ done: Promise<void> }> {
    const row = await treeRow(VIEW, label);
    const done = Promise.resolve(vscode.commands.executeCommand<void>(UNSHALLOW.command, row));
    await settle(0);
    return { done };
  }

  /**
   * A git whose Unshallow ends only when the test says so, with the result it says (by default, the one of the imitation, which completes the clone), and whose readings of the
   * Reference after the Unshallow ended can be held.
   */
  function stalled(inner: GitPort = createExampleGit('/workspace')): {
    git: GitPort;
    finish: (result?: UnshallowResult | Error) => void;
    unshallowed: string[];
    readsHeld: { hold: boolean; release: () => void };
  } {
    const unshallowed: string[] = [];
    let finish: (result?: UnshallowResult | Error) => void = () => undefined;
    const readsHeld = { hold: false, release: () => undefined as void };
    const waiting: (() => void)[] = [];
    readsHeld.release = () => waiting.splice(0).forEach((resume) => resume());
    const git: GitPort = {
      ...inner,
      unshallow(folder) {
        unshallowed.push(folder);
        return new Promise((resolve, reject) => {
          finish = (result) => (result instanceof Error ? reject(result) : resolve(result ?? inner.unshallow(folder)));
        });
      },
      async readReference(path) {
        if (readsHeld.hold) await new Promise<void>((resume) => waiting.push(resume));
        return inner.readReference(path);
      },
    };
    return { git, finish: (result) => finish(result), unshallowed, readsHeld };
  }

  /** The git of the example with shared-types, the repo of the Sub-task ACME-202, read as a shallow clone until its Unshallow works, so that its Reference has the button and its repo has a worktree. */
  function withSharedTypesShallow(inner: GitPort): GitPort {
    let completed = false;
    return {
      ...inner,
      async unshallow(folder) {
        const result = await inner.unshallow(folder);
        if (folder === SHARED_TYPES && result.kind === 'unshallowed') completed = true;
        return result;
      },
      async readReference(path): Promise<ReferenceReading> {
        const reading = await inner.readReference(path);
        return !completed && path === SHARED_TYPES && reading.kind === 'repo' ? { ...reading, shallow: true } : reading;
      },
    };
  }

  it('asks for no confirmation, shows no message when it works, and the row of docs-site is then main, with no button', async () => {
    await opened(createExampleGit('/workspace'));
    const { done } = await click();
    await done;
    expect(host.messages).toEqual([]);
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo', description: 'main', icon: 'lock' });
    expect(await buttonsOf('docs-site')).toEqual([]);
  });

  it('runs the Unshallow of docs-site in its Reference, the folder where the Sync fetches it', async () => {
    const unshallow = stalled();
    await opened(unshallow.git);
    await click();
    expect(unshallow.unshallowed).toEqual([DOCS_SITE]);
  });

  it('shows the row of docs-site as referenceRepo.running, with the icon loading~spin, the description unshallowing…, no button and the label docs-site, from the click to the end', async () => {
    const unshallow = stalled();
    await opened(unshallow.git);
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', icon: 'lock', iconSpin: false, description: 'main · shallow' });

    const { done } = await click();
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.running', label: 'docs-site', icon: 'loading', iconSpin: true, description: 'unshallowing…' });
    expect(await buttonsOf('docs-site')).toEqual([]);

    unshallow.finish();
    await done;
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo', icon: 'lock', iconSpin: false, description: 'main' });
  });

  it('shows unshallowing… while the Unshallow waits in the queue behind the fetch of a Sync, and runs git only when the fetch is over', async () => {
    const unshallow = stalled();
    let fetched: (result: FetchResult) => void = () => undefined;
    const git: GitPort = { ...unshallow.git, fetch: () => new Promise((resolve) => (fetched = resolve)) };
    await opened(git);
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(STORIES, '202 shared-types'));
    await settle(0);

    const { done } = await click();
    expect(unshallow.unshallowed).toEqual([]);
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.running', icon: 'loading', iconSpin: true, description: 'unshallowing…' });
    expect(await buttonsOf('docs-site')).toEqual([]);

    fetched({ kind: 'fetched' });
    await settle(0);
    expect(unshallow.unshallowed).toEqual([DOCS_SITE]);
    expect(await snapshot('docs-site')).toMatchObject({ description: 'unshallowing…' });

    unshallow.finish();
    await done;
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
  });

  it('leaves unshallowing… only after the Reference is read again: the click is not over, and the repo not out of the set, while that reading waits', async () => {
    const unshallow = stalled();
    await opened(unshallow.git);
    const { done } = await click();
    let over = false;
    void done.then(() => (over = true));
    const seen: Promise<RowSnapshot | undefined>[] = [];
    host.view(VIEW)?.provider.onDidChangeTreeData?.(() => seen.push(readView(VIEW, manifest).then(({ rows }) => findRow(rows, 'docs-site'))));

    // The Unshallow is over for git, and the reading that follows it has not come: the tree, which shows the newest reading, waits for it too.
    unshallow.readsHeld.hold = true;
    unshallow.finish();
    await settle(0);
    expect(over).toBe(false);

    unshallow.readsHeld.hold = false;
    unshallow.readsHeld.release();
    await settle(0);
    await done;
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
    expect(seen.length).toBeGreaterThan(0);
    for (const row of await Promise.all(seen)) expect(row?.description, JSON.stringify(row)).not.toBe('main · shallow');
  });

  describe('with a worktree of docs-site', () => {
    const ACME_501_WORKTREE = '/workspace/z-tickets/ACME-500/ACME-501/docs-site';
    /** A worktree of the Sub-task ACME-501 in docs-site, read in the shallow clone until its Unshallow works. */
    const ACME_501: ExampleWorktree = {
      path: 'z-tickets/ACME-500/ACME-501/docs-site',
      branch: { kind: 'branch', name: 'ACME-501-new-page' },
      status: status('ACME-501-new-page', { commit: '4d3b8e0f6a2c7d1b9e5f3a0c8b6d2e4f1a7c9d53', defaultCommit: '4d3b8e0f6a2c7d1b9e5f3a0c8b6d2e4f1a7c9d53' }, { shallow: true }),
      file: 'index.md',
      gitFolders: { gitDir: 'docs-site/.git/worktrees/docs-site', commonDir: 'docs-site/.git' },
      committed: {},
      preview: { kind: 'clean' },
    };

    /** Opens the window with the Sub-task ACME-501 and its worktree of docs-site, with the clock of the test. */
    async function openedWithDocsSite(git: GitPort): Promise<void> {
      host.setWorkspaceFolders(['/workspace']);
      host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
      const disk = createExampleDisk('/workspace', { '/workspace/z-tickets/ACME-500/ACME-501/ACME-501.md': '# [docs-site] New page\n', [`${ACME_501_WORKTREE}/${ACME_501.file}`]: '' });
      start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
      await settle();
    }

    const subtask = (): Promise<RowSnapshot> => snapshot('501 docs-site', STORIES);

    it('leaves unshallowing… only after the worktree of the repo is read again: the click is not over, and the Reference and the Sub-task stay in the state, while that reading waits', async () => {
      const unshallow = stalled(createExampleGit('/workspace', [...EXAMPLE_WORKTREES, ACME_501]));
      const held: (() => void)[] = [];
      let hold = false;
      await openedWithDocsSite({
        ...unshallow.git,
        async readWorktreeStatus(path) {
          if (hold && path === ACME_501_WORKTREE) await new Promise<void>((resume) => held.push(resume));
          return unshallow.git.readWorktreeStatus(path);
        },
      });
      expect(await subtask()).toMatchObject({ contextValue: 'subtask.shallow', description: 'shallow' });
      const { done } = await click();
      let over = false;
      void done.then(() => (over = true));

      // The Unshallow is over for git, and the reading of the worktree that follows it has not come.
      hold = true;
      unshallow.finish();
      await settle(0);
      expect(held).toHaveLength(1);
      expect(over).toBe(false);
      expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.running', description: 'unshallowing…' });
      expect(await subtask()).toMatchObject({ contextValue: 'subtask.running', description: 'unshallowing…' });

      hold = false;
      held.splice(0).forEach((resume) => resume());
      await settle(0);
      await done;
      expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
      expect(await subtask()).toMatchObject({ contextValue: 'subtask', icon: 'repo', description: '' });
    });

    it('does not call git again for a second click on the button, or for the item of the menu, while the Unshallow waits in the queue behind the fetch of a Sync', async () => {
      const unshallow = stalled(createExampleGit('/workspace', [...EXAMPLE_WORKTREES, ACME_501]));
      let fetched: (result: FetchResult) => void = () => undefined;
      await openedWithDocsSite({ ...unshallow.git, fetch: () => new Promise((resolve) => (fetched = resolve)) });
      const button = await treeRow(VIEW, 'docs-site');
      const menu = await treeRow(STORIES, '501 docs-site');
      void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(STORIES, '202 shared-types'));
      await settle(0);

      const { done } = await click();
      // Not waited for: a request that went past the guard would wait in the queue too.
      void vscode.commands.executeCommand(UNSHALLOW.command, button);
      void vscode.commands.executeCommand(UNSHALLOW.command, menu);
      await settle(0);
      expect(unshallow.unshallowed).toEqual([]);

      fetched({ kind: 'fetched' });
      await settle(0);
      expect(unshallow.unshallowed).toEqual([DOCS_SITE]);
      unshallow.finish();
      await done;
      await settle(0);
      expect(unshallow.unshallowed).toEqual([DOCS_SITE]);
    });
  });

  it('reads again the Reference and the worktrees of the repo at the end, and no other worktree', async () => {
    const read: string[] = [];
    const inner = withSharedTypesShallow(createExampleGit('/workspace'));
    await opened({ ...inner, readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)) });
    read.length = 0;
    await (await click('shared-types')).done;
    expect(read).toEqual(['/workspace/z-tickets/ACME-200/ACME-202/shared-types']);
    expect(await snapshot('shared-types')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
  });

  it('does not call git again for a second request of the same repo while the first runs, and takes a new one when it is over', async () => {
    const unshallow = stalled();
    await opened(unshallow.git);
    const row = await treeRow(VIEW, 'docs-site');
    const first = Promise.resolve(vscode.commands.executeCommand<void>(UNSHALLOW.command, row));
    await settle(0);
    await vscode.commands.executeCommand(UNSHALLOW.command, row);
    await settle(0);
    expect(unshallow.unshallowed).toEqual([DOCS_SITE]);

    unshallow.finish({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' });
    await first;
    const again = Promise.resolve(vscode.commands.executeCommand<void>(UNSHALLOW.command, row));
    await settle(0);
    expect(unshallow.unshallowed).toEqual([DOCS_SITE, DOCS_SITE]);
    unshallow.finish();
    await again;
  });

  it('opens no bar of progress in the views and leaves the fetch item as it was, while it runs and after', async () => {
    const unshallow = stalled();
    await opened(unshallow.git);
    const before = fetchItem();
    expect(before).toMatch(/^fetched /);

    const { done } = await click();
    expect(host.progressRequests).toEqual([]);
    expect(fetchItem()).toBe(before);

    unshallow.finish();
    await done;
    expect(host.progressRequests).toEqual([]);
    expect(fetchItem()).toBe(before);
  });

  it('takes docs-site out of unshallowing… when the port throws, back to main · shallow with the button, and writes the error to the output channel', async () => {
    const unshallow = stalled();
    await opened(unshallow.git);
    const { done } = await click();

    unshallow.finish(new Error('spawn git ENOENT'));
    await done;
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', icon: 'lock', description: 'main · shallow' });
    expect(await buttonsOf('docs-site')).toEqual([[UNSHALLOW.command, 'Unshallow', 'cloud-download']]);
    expect(host.outputLines('Ticketree')).toContain(`${DOCS_SITE}: spawn git ENOENT`);
  });

  describe('when it fails', () => {
    const failing = (result: UnshallowResult, inner: GitPort = createExampleGit('/workspace')): GitPort => ({ ...inner, unshallow: () => Promise.resolve(result) });

    it('shows the error notice with the first line of git and the button Show output, and leaves the row main · shallow with the button', async () => {
      const output = "hint: some hint\nfatal: '/sandbox/remotes/docs-site.git' does not appear to be a git repository\nfatal: Could not read from remote repository.";
      await opened(failing({ kind: 'failed', detail: "fatal: '/sandbox/remotes/docs-site.git' does not appear to be a git repository", output }));
      await (await click()).done;
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons, message.modal])).toEqual([
        ['error', "Unshallow failed in docs-site. fatal: '/sandbox/remotes/docs-site.git' does not appear to be a git repository", ['Show output'], false],
      ]);
      expect(host.outputLines('Ticketree').slice(-3)).toEqual([
        `${DOCS_SITE}: fatal: '/sandbox/remotes/docs-site.git' does not appear to be a git repository`,
        "fatal: '/sandbox/remotes/docs-site.git' does not appear to be a git repository",
        'fatal: Could not read from remote repository.',
      ]);
      expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', description: 'main · shallow' });
      expect(await buttonsOf('docs-site')).toEqual([[UNSHALLOW.command, 'Unshallow', 'cloud-download']]);
    });

    it('shows the error notice and the row as the reading says when the history was completed before the failure: main, with no button', async () => {
      const inner = createExampleGit('/workspace');
      let completed = false;
      const git: GitPort = {
        ...inner,
        unshallow: () => ((completed = true), Promise.resolve({ kind: 'failed', detail: 'fatal: the remote end hung up', output: 'fatal: the remote end hung up' })),
        readReference: async (path): Promise<ReferenceReading> => {
          const reading = await inner.readReference(path);
          return completed && path === DOCS_SITE && reading.kind === 'repo' ? { ...reading, shallow: false } : reading;
        },
      };
      await opened(git);
      await (await click()).done;
      expect(host.messages.map((message) => message.text)).toEqual(['Unshallow failed in docs-site. fatal: the remote end hung up']);
      expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
      expect(await buttonsOf('docs-site')).toEqual([]);
    });

    it('says timed out after 30 minutes for an Unshallow that the limit ended', async () => {
      await opened(failing({ kind: 'failed', detail: 'timed out after 30 minutes', output: 'timed out after 30 minutes' }));
      await (await click()).done;
      expect(host.messages.map((message) => message.text)).toEqual(['Unshallow failed in docs-site. timed out after 30 minutes']);
    });

    it('tries once more after 5 seconds when it finds the lock of another fetch, and says the first line of the lock when it finds it again', async () => {
      const lock = "fatal: Unable to create '/workspace/docs-site/.git/refs/remotes/origin/main.lock': File exists.";
      const asked: string[] = [];
      const inner = createExampleGit('/workspace');
      await opened({ ...inner, unshallow: (folder) => (asked.push(folder), Promise.resolve({ kind: 'locked', detail: lock, output: `${lock}\n\nAnother git process seems to be running in this repository` })) });
      const { done } = await click();
      expect(asked).toEqual([DOCS_SITE]);
      await settle(5000);
      await done;
      expect(asked).toEqual([DOCS_SITE, DOCS_SITE]);
      expect(host.messages.map((message) => message.text)).toEqual([`Unshallow failed in docs-site. ${lock}`]);
    });

    it('does not put the repo out of access', async () => {
      await opened(failing({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' }));
      await (await click()).done;
      expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', description: 'main · shallow' });
    });
  });

  it('takes no access off the Reference and the Sub-tasks of a repo whose Unshallow works', async () => {
    let fetched: (result: FetchResult) => void = () => undefined;
    const unshallow = stalled(withSharedTypesShallow(createExampleGit('/workspace')));
    await opened({ ...unshallow.git, fetch: () => new Promise((resolve) => (fetched = resolve)) });
    void vscode.commands.executeCommand(SYNC_SUBTASK.command, await treeRow(STORIES, '202 shared-types'));
    await settle(0);
    const { done } = await click('shared-types');

    // The fetch the Unshallow waits for fails: the repo has no access, and the Reference, now in alert, says so while the Unshallow waits. The Sub-task says unshallowing…, and its
    // tooltip keeps the line of the no access.
    fetched({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' });
    await settle(0);
    expect(await snapshot('shared-types')).toMatchObject({ contextValue: 'referenceAlert.noAccess', description: 'no access' });
    expect(await snapshot('202 shared-types', STORIES)).toMatchObject({ contextValue: 'subtask.running', description: 'unshallowing…' });
    expect((await snapshot('202 shared-types', STORIES)).tooltip).toContain('fatal: nope');

    unshallow.finish();
    await done;
    expect(await snapshot('shared-types')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
    expect((await snapshot('202 shared-types', STORIES)).description).not.toContain('no access');
  });

  it('does nothing for a button pressed with a row that has nothing to complete, or with no row', async () => {
    const unshallow = stalled();
    await opened(unshallow.git);
    await vscode.commands.executeCommand(UNSHALLOW.command);
    await vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(VIEW, 'billing-api'));
    await vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(VIEW, 'admin-tools'));
    await settle(0);
    expect(unshallow.unshallowed).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  it('keeps the button of the row out of the command palette, because the command needs the row', async () => {
    await opened(createExampleGit('/workspace'));
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(UNSHALLOW.command);
  });

  describe('the item Unshallow of the menu of a Sub-task', () => {
    const WEB_APP = '/workspace/web-app';
    const ACME_102_WORKTREE = '/workspace/z-tickets/ACME-100/ACME-102/web-app';
    /** A worktree of ACME-102 in web-app, as the scenario pr-status mounts it: web-app then has two worktrees, of ACME-102 and of ACME-201, and ACME-102 comes first in the order of the Stories. */
    const ACME_102: ExampleWorktree = {
      path: 'z-tickets/ACME-100/ACME-102/web-app',
      branch: { kind: 'branch', name: 'ACME-102-late-fee-row' },
      status: status('ACME-102-late-fee-row', { commit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91', defaultCommit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91' }, {}),
      file: 'src/index.ts',
      gitFolders: { gitDir: 'web-app/.git/worktrees/web-app1', commonDir: 'web-app/.git' },
      committed: {},
      preview: { kind: 'clean' },
    };
    /** The two worktrees of web-app read as in a shallow clone, until its Unshallow works. */
    const WORKTREES = [...EXAMPLE_WORKTREES, ACME_102].map((worktree) =>
      worktree.path.endsWith('/web-app') && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, shallow: true } } : worktree,
    );

    /** The git of the example with the two worktrees of web-app shallow; `reference` changes what git reads of the Reference of web-app until its Unshallow works. */
    function webAppShallow(reference: (reading: Extract<ReferenceReading, { kind: 'repo' }>) => ReferenceReading = (reading) => reading): GitPort {
      const inner = createExampleGit('/workspace', WORKTREES);
      let completed = false;
      return {
        ...inner,
        async unshallow(folder) {
          const result = await inner.unshallow(folder);
          if (result.kind === 'unshallowed') completed = true;
          return result;
        },
        async readReference(path): Promise<ReferenceReading> {
          const reading = await inner.readReference(path);
          return !completed && path === WEB_APP && reading.kind === 'repo' ? reference(reading) : reading;
        },
      };
    }

    /** Opens the window with everything read, the issue URL base set, the two worktrees of web-app and the Reference of the list, with the clock of the test. */
    async function openedWithWebApp(git: GitPort, references: readonly string[] = REFERENCE_REPOS): Promise<void> {
      host.setWorkspaceFolders(['/workspace']);
      host.setConfiguration({ 'ticketree.referenceRepos': [...references], 'ticketree.issueUrlBase': 'https://tracker.example/browse/' });
      const disk = createExampleDisk('/workspace', { [`${ACME_102_WORKTREE}/${ACME_102.file}`]: '' });
      start(host.createContext(), { disk, git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
      await settle();
    }

    /** The click on the item Unshallow of the menu of the Sub-task, which is not waited for, as the click on the button. */
    async function clickMenu(label = '201 web-app'): Promise<{ done: Promise<void> }> {
      const row = await treeRow(STORIES, label);
      const done = Promise.resolve(vscode.commands.executeCommand<void>(UNSHALLOW.command, row));
      await settle(0);
      return { done };
    }

    const menuOf = async (label: string): Promise<string[]> => rowMenuActions(manifest, STORIES, (await snapshot(label, STORIES)).contextValue, host.contextKeyValues()).map(({ title }) => title);
    const subtaskButtonsOf = async (label: string): Promise<string[]> => (await snapshot(label, STORIES)).actions.map(({ title }) => title);

    it('gives a Sub-task whose worktree is read in a shallow clone the kind subtask.shallow, with Unshallow after Open in Jira in its menu and Sync this repo as its button', async () => {
      await openedWithWebApp(webAppShallow());
      expect(await snapshot('201 web-app', STORIES)).toMatchObject({ contextValue: 'subtask.shallow', description: 'shallow' });
      expect(await menuOf('201 web-app')).toEqual(['Open in Jira', 'Add extra repo…', 'Unshallow', 'Set title…']);
      expect(await subtaskButtonsOf('201 web-app')).toEqual(['Sync this repo']);
      expect(await menuOf('101 billing-api')).toEqual(['Open in Jira', 'Add extra repo…', 'Set title…']);
    });

    it('keeps Unshallow in the menu of a Sub-task of a shallow clone with a merge in progress, whose description has merging and shallow', async () => {
      const worktrees = WORKTREES.map((worktree) =>
        worktree.path.endsWith('/ACME-201/web-app') && worktree.status.kind === 'read' ? { ...worktree, status: mergingInConflict(worktree.status) } : worktree,
      );
      await openedWithWebApp(createExampleGit('/workspace', worktrees));
      expect(await snapshot('201 web-app', STORIES)).toMatchObject({ contextValue: 'subtask.shallow.merging', description: 'merging · conflict in 2 files shallow' });
      expect(await menuOf('201 web-app')).toContain('Unshallow');
    });

    it('runs in the Reference of the repo, which git confirmed as a clone', async () => {
      const unshallow = stalled(webAppShallow());
      await openedWithWebApp(unshallow.git);
      const { done } = await clickMenu();
      expect(unshallow.unshallowed).toEqual([WEB_APP]);
      unshallow.finish();
      await done;
    });

    it('runs in the Reference of the repo even when it is in alert, with local changes', async () => {
      const unshallow = stalled(webAppShallow((reading) => ({ ...reading, localChanges: true })));
      await openedWithWebApp(unshallow.git);
      expect(await snapshot('web-app')).toMatchObject({ contextValue: 'referenceAlert', description: 'local changes' });
      const { done } = await clickMenu();
      expect(unshallow.unshallowed).toEqual([WEB_APP]);
      unshallow.finish();
      await done;
    });

    it('with no Reference of the repo in the list, runs in its first worktree in the order of the Stories, and every Sub-task of the repo then loses shallow', async () => {
      const unshallow = stalled(webAppShallow());
      await openedWithWebApp(
        unshallow.git,
        REFERENCE_REPOS.filter((name) => name !== 'web-app'),
      );
      expect(await snapshot('102 web-app', STORIES)).toMatchObject({ contextValue: 'subtask.shallow', description: 'shallow' });
      const { done } = await clickMenu('201 web-app');
      expect(unshallow.unshallowed).toEqual([ACME_102_WORKTREE]);

      unshallow.finish();
      await done;
      expect(host.messages).toEqual([]);
      expect(await snapshot('102 web-app', STORIES)).toMatchObject({ contextValue: 'subtask', icon: 'repo', description: '' });
      expect(await snapshot('201 web-app', STORIES)).toMatchObject({ contextValue: 'subtask.update.push', icon: 'repo', description: '↓5 · conflict in 2 files ↑2' });
      expect(await menuOf('201 web-app')).toEqual(['Open in Jira', 'Add extra repo…', 'Set title…']);
    });

    it.each([
      ['the item of the menu of a Sub-task', () => clickMenu()],
      ['the button of the Reference', () => click('web-app')],
    ])('shows every Sub-task with a worktree of the repo as subtask.running, loading~spin and unshallowing…, with no button and Open in Jira in its menu, while the Unshallow asked by %s runs, and as the reading says after it', async (_by, ask) => {
      const unshallow = stalled(webAppShallow((reading) => ({ ...reading, shallow: true })));
      await openedWithWebApp(unshallow.git);
      const { done } = await ask();
      for (const label of ['102 web-app', '201 web-app']) {
        expect(await snapshot(label, STORIES)).toMatchObject({ contextValue: 'subtask.running', icon: 'loading', iconSpin: true, description: 'unshallowing…' });
        expect(await subtaskButtonsOf(label)).toEqual([]);
        expect(await menuOf(label)).toEqual(['Open in Jira', 'Set title…']);
      }
      expect(await snapshot('101 billing-api', STORIES)).toMatchObject({ contextValue: 'subtask.commit', icon: 'repo' });

      unshallow.finish();
      await done;
      expect(await snapshot('102 web-app', STORIES)).toMatchObject({ contextValue: 'subtask', icon: 'repo', iconSpin: false, description: '' });
      expect(await snapshot('201 web-app', STORIES)).toMatchObject({ contextValue: 'subtask.update.push', icon: 'repo', iconSpin: false, description: '↓5 · conflict in 2 files ↑2' });
      expect(await subtaskButtonsOf('201 web-app')).toEqual(['Update', 'Push', 'Sync this repo']);
    });

    it('does not call git again for the item of the menu while the Unshallow asked by the button of the Reference runs', async () => {
      const unshallow = stalled(webAppShallow((reading) => ({ ...reading, shallow: true })));
      await openedWithWebApp(unshallow.git);
      const shallowRow = await treeRow(STORIES, '201 web-app');
      const { done } = await click('web-app');
      await vscode.commands.executeCommand(UNSHALLOW.command, shallowRow);
      await settle(0);
      expect(unshallow.unshallowed).toEqual([WEB_APP]);
      unshallow.finish();
      await done;
    });
  });
});

/** One sandbox, in a folder of its own that is deleted at the end, opened with the real adapters; its docs-site is a shallow clone until a test completes it. */
function sandboxed(): { open: (wrap?: (git: GitPort) => GitPort) => Promise<Sandbox>; press: (label: string) => Promise<void> } {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;
  // The machine's git configuration never counts (CODING_STANDARDS.md 15).
  const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-unshallow-'));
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

  return {
    /** Opens a window on the sandbox, with `git` as `wrap` hands it over, once the window before is off and its work has ended: none keeps fetching the sandbox under the next. */
    async open(wrap = (inner) => inner) {
      await turnedOn.turnOff();
      host.setWorkspaceFolders([sandbox.workspace]);
      host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
      const api = turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: wrap(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
      await api.statusesRead();
      await api.referencesWritten();
      return sandbox;
    },
    async press(label) {
      await vscode.commands.executeCommand(UNSHALLOW.command, await treeRow(VIEW, label));
    },
  };
}

// The tests here leave docs-site shallow, each putting back what it changes; the Unshallow that works has a sandbox of its own, below.
describe('the button Unshallow, with the real adapters and the sandbox', () => {
  const { open, press } = sandboxed();

  it('opens a window only once the one before is off and the fetch it started when it opened has ended', async () => {
    const events: string[] = [];
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    let firstFetches: () => void = () => undefined;
    const firstFetching = new Promise<void>((resolve) => (firstFetches = resolve));
    let secondFetches: () => void = () => undefined;
    const secondFetching = new Promise<void>((resolve) => (secondFetches = resolve));
    await open((inner) => ({
      ...inner,
      fetch: async (folder) => {
        firstFetches();
        await held;
        const result = await inner.fetch(folder);
        events.push('first fetched');
        return result;
      },
    }));
    // The window fetches the repos that were never fetched when it opens.
    await firstFetching;
    const second = open((inner) => ({
      ...inner,
      fetch: (folder) => {
        events.push('second fetches');
        secondFetches();
        return inner.fetch(folder);
      },
    }));
    // The fetch of the first window stays held until the second window fetches, or long enough for it to have done so had it not waited.
    await Promise.race([secondFetching, new Promise((resolve) => setTimeout(resolve, 2_000))]);
    release();
    await second;
    await vi.waitFor(() => expect(events).toEqual(expect.arrayContaining(['first fetched', 'second fetches'])), { timeout: 30_000, interval: 100 });
    expect(events.lastIndexOf('first fetched')).toBeLessThan(events.indexOf('second fetches'));
  });

  it('gives docs-site the kind referenceRepo.shallow, main · shallow and one button, cloud-download Unshallow, and billing-api the kind referenceRepo, main and no button', async () => {
    await open();
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', description: 'main · shallow' });
    expect(await buttonsOf('docs-site')).toEqual([[UNSHALLOW.command, 'Unshallow', 'cloud-download']]);
    expect(await snapshot('billing-api')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
    expect(await buttonsOf('billing-api')).toEqual([]);
  });

  it('with the remote of docs-site gone from the disk, shows the error notice and the whole error in the output channel, with no hint, and leaves the row main · shallow with the button and the repo with access', async () => {
    const sandbox = await open();
    // The window fetches the repos that were never fetched when it opens, on real git: the remote goes away only after that cycle, whose fetch of docs-site would fail and mark it no access.
    await vi.waitFor(() => expect(fetchItem()).toMatch(/^fetched /), { timeout: 30_000, interval: 100 });
    const reference = sandbox.reference('docs-site');
    const remote = join(sandbox.remotes, 'docs-site.git');
    const aside = `${remote}-aside`;
    await rename(remote, aside);
    try {
      await press('docs-site');
      const line = `fatal: '${remote}' does not appear to be a git repository`;
      expect(host.messages.map((message) => [message.severity, message.text, message.buttons])).toEqual([['error', `Unshallow failed in docs-site. ${line}`, ['Show output']]]);
      const lines = host.outputLines('Ticketree');
      const at = lines.indexOf(`${reference}: ${line}`);
      expect(at).toBeGreaterThanOrEqual(0);
      expect(lines.slice(at + 1)).toContain(line);
      expect(lines.filter((text) => text.startsWith('hint:'))).toEqual([]);
      expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', description: 'main · shallow' });
      expect(await buttonsOf('docs-site')).toEqual([[UNSHALLOW.command, 'Unshallow', 'cloud-download']]);
    } finally {
      await rename(aside, remote);
    }
  });
});

describe('the button Unshallow that works, with the real adapters and a sandbox of its own', () => {
  const { open, press } = sandboxed();

  it('completes docs-site: the row is then referenceRepo, main, with no button, and no notice shows', async () => {
    const sandbox = await open();
    await press('docs-site');
    expect(host.messages).toEqual([]);
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
    expect(await buttonsOf('docs-site')).toEqual([]);
    expect(await sandbox.git(sandbox.reference('docs-site'), 'rev-parse', '--is-shallow-repository')).toBe('false');
  });
});
