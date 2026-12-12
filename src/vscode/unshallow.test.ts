import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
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
    start(host.createContext(), { disk: createExampleDisk('/workspace'), git, gh: createExampleGh(), clock: createManualClock() });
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

    // The fetch the Unshallow waits for fails: the repo has no access, and the Reference, now in alert, and the Sub-task say so while the Unshallow waits.
    fetched({ kind: 'failed', detail: 'fatal: nope', output: 'fatal: nope' });
    await settle(0);
    expect(await snapshot('shared-types')).toMatchObject({ contextValue: 'referenceAlert.noAccess', description: 'no access' });
    expect((await snapshot('202 shared-types', STORIES)).description).toContain('no access');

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
});

/** One sandbox, in a folder of its own that is deleted at the end, opened with the real adapters; its docs-site is a shallow clone until a test completes it. */
function sandboxed(): { open: () => Promise<Sandbox>; press: (label: string) => Promise<void> } {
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

  return {
    async open() {
      host.setWorkspaceFolders([sandbox.workspace]);
      host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
      const api = turnedOn.start(host.createContext(), { disk: createNodeDisk(), git, gh: createExampleGh(), clock: createManualClock() });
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

  it('gives docs-site the kind referenceRepo.shallow, main · shallow and one button, cloud-download Unshallow, and billing-api the kind referenceRepo, main and no button', async () => {
    await open();
    expect(await snapshot('docs-site')).toMatchObject({ contextValue: 'referenceRepo.shallow', description: 'main · shallow' });
    expect(await buttonsOf('docs-site')).toEqual([[UNSHALLOW.command, 'Unshallow', 'cloud-download']]);
    expect(await snapshot('billing-api')).toMatchObject({ contextValue: 'referenceRepo', description: 'main' });
    expect(await buttonsOf('billing-api')).toEqual([]);
  });

  it('with the remote of docs-site gone from the disk, shows the error notice and the whole error in the output channel, with no hint, and leaves the row main · shallow with the button and the repo with access', async () => {
    const sandbox = await open();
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
