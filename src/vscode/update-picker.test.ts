import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { afterCommit, EXAMPLE_WORKTREES, EXTRA_WORKTREE_101, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { CLICK_OUTSIDE } from '../../sim/vscode/quick-pick.ts';
import type { GitPort, MergeDefaultResult, WorktreeStatus } from '../core/ports.ts';
import { UPDATE_STORY } from '../core/update-picker.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const ACME_101 = '/workspace/z-tickets/ACME-100/ACME-101/billing-api';
const ACME_201 = '/workspace/z-tickets/ACME-200/ACME-201/web-app';
const ACME_202 = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';
const EXTRA = `/workspace/${EXTRA_WORKTREE_101.path}`;
const STORY_100 = '100 Late fees on invoices';
const STORY_200 = '200 Invoice list filters';
const STORY_300 = '300 Export invoices to CSV';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example worktrees with the two files of ACME-101 committed: 3 commits behind main, nothing local, and one commit not pushed. */
const COMMITTED = EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith('/ACME-101/billing-api') && worktree.status.kind === 'read' ? { ...worktree, status: afterCommit(worktree.status) } : worktree));

/** The extra worktree of ACME-101, 2 commits behind main and clean. */
const EXTRA_BEHIND: ExampleWorktree = { ...EXTRA_WORKTREE_101, status: { ...(EXTRA_WORKTREE_101.status as Read), behindDefault: 2 } };

/** The worktree of ACME-202, which is level with main in the example, 2 commits behind it. */
const BEHIND_202 = EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith('/ACME-202/shared-types') && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, behindDefault: 2 } } : worktree));

/** A git that tells which worktrees were merged and which were read, and gives everything else to `inner`. */
function spyOn(inner: GitPort, changes: Partial<GitPort> = {}): { git: GitPort; merged: string[]; read: string[] } {
  const merged: string[] = [];
  const read: string[] = [];
  const git: GitPort = {
    ...inner,
    mergeDefault: (folder, defaultBranch) => (merged.push(folder), inner.mergeDefault(folder, defaultBranch)),
    readWorktreeStatus: (path) => (read.push(path), inner.readWorktreeStatus(path)),
    ...changes,
  };
  return { git, merged, read };
}

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

/** The modals open on the screen, as the user sees them. */
const modals = (): [string, string, string | undefined, boolean, string[]][] =>
  host.openMessages.filter((message) => message.modal).map((message) => [message.severity, message.text, message.detail, message.modal, message.buttons]);

/** The notices that are not a modal, as the user sees them. */
const notices = (): [string, string, string[]][] => host.messages.filter((message) => !message.modal).map((message) => [message.severity, message.text, message.buttons]);

/** Answers the modal of the Update, with its button or with Cancel (undefined). */
function answerModal(choice: string | undefined): void {
  const modal = host.openMessages.find((message) => message.modal);
  if (!modal) throw new Error('no modal open');
  host.answer(modal, choice);
}

/** Lets the window do what waits on the promises and the timers, as it does between two things the user does. */
const settle = async (): Promise<void> => {
  for (let tries = 0; tries < 20; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
};

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(git: GitPort, files: Record<string, string> = {}): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace', files), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
}

/** The files the disk needs for the extra worktree of ACME-101 to be there. */
const WITH_EXTRA = { [`${EXTRA}/${EXTRA_WORKTREE_101.file}`]: '' };

/** Clicks `Update…` on the row of the Story and leaves the click going: the picker and what follows wait for the answers of the test. */
async function pressUpdate(story: string): Promise<{ done: Promise<void> }> {
  const done = Promise.resolve(vscode.commands.executeCommand<void>(UPDATE_STORY.command, await treeRow(VIEW, story)));
  await settle();
  // Boxed, because a promise returned from an async function would be waited for.
  return { done };
}

describe('Update… of the Story, the picker with the example data', () => {
  it('opens a picker of many items titled Update 200 with the default branch, with the help text Pick worktrees', async () => {
    await open(createExampleGit('/workspace'));
    await pressUpdate(STORY_200);
    expect(host.quickPicks).toHaveLength(1);
    expect(host.quickPicks[0]).toMatchObject({ title: 'Update 200 with the default branch', placeholder: 'Pick worktrees', canSelectMany: true, busy: false, open: true });
  });

  it('lists only 201 web-app, with ↓5 · conflict in 2 files, unchecked, and not 202 shared-types, which is level with main', async () => {
    await open(createExampleGit('/workspace'));
    await pressUpdate(STORY_200);
    expect(host.quickPicks[0]?.items).toEqual([{ label: '201 web-app', description: '↓5 · conflict in 2 files' }]);
    expect(host.quickPicks[0]?.checked).toEqual([]);
  });

  it('lists 202 shared-types checked, after 201, when it is 2 commits behind main with no conflict', async () => {
    await open(createExampleGit('/workspace', BEHIND_202));
    await pressUpdate(STORY_200);
    expect(host.quickPicks[0]?.items).toEqual([
      { label: '201 web-app', description: '↓5 · conflict in 2 files' },
      { label: '202 shared-types', description: '↓2 · no conflicts' },
    ]);
    expect(host.quickPicks[0]?.checked).toEqual(['202 shared-types']);
  });

  it('lists one item for each worktree of a Sub-task with two, the primary first, and the extra with its repo', async () => {
    await open(createExampleGit('/workspace', [...COMMITTED, EXTRA_BEHIND]), WITH_EXTRA);
    await pressUpdate(STORY_100);
    expect(host.quickPicks[0]?.items).toEqual([
      { label: '101 billing-api', description: '↓3 · no conflicts' },
      { label: '101 web-app', description: '↓2 · no conflicts' },
    ]);
    expect(host.quickPicks[0]?.checked).toEqual(['101 billing-api', '101 web-app']);
  });

  it('shows Nothing to update. on the Story 300, which has no worktree, and opens no confirmation', async () => {
    await open(createExampleGit('/workspace'));
    await pressUpdate(STORY_300);
    expect(host.quickPicks[0]).toMatchObject({ title: 'Update 300 with the default branch', placeholder: 'Nothing to update.', items: [], open: true });
    expect(host.openMessages).toEqual([]);
  });

  it('shows Nothing to update · 1 not available (local changes) on the Story 100, whose 101 has two files staged', async () => {
    await open(createExampleGit('/workspace'));
    await pressUpdate(STORY_100);
    expect(host.quickPicks[0]).toMatchObject({ title: 'Update 100 with the default branch', placeholder: 'Nothing to update · 1 not available (local changes)', items: [], busy: false });
  });

  it('counts a worktree with an action running on it as busy, in the help text of the picker', async () => {
    const inner = createExampleGit('/workspace', [...COMMITTED, EXTRA_BEHIND]);
    let release: (result: MergeDefaultResult) => void = () => undefined;
    const spy = spyOn(inner, { mergeDefault: () => new Promise((resolve) => (release = resolve)) });
    await open(spy.git, WITH_EXTRA);
    host.answerQuickPicks(['101 billing-api']);
    const first = await pressUpdate(STORY_100);
    answerModal('Update');
    await settle();
    // The Update of 101 billing-api runs, and a second picker of the same Story leaves it out.
    await pressUpdate(STORY_100);
    expect(host.quickPicks[1]?.items).toEqual([{ label: '101 web-app', description: '↓2 · no conflicts' }]);
    expect(host.quickPicks[1]?.placeholder).toBe('Pick worktrees · 1 not available (busy)');
    release({ kind: 'merged' });
    await first.done;
  });

  it('opens at once with the title, the help text Pick worktrees and the busy indicator, and shows the items only when the worktrees are read again', async () => {
    const inner = createExampleGit('/workspace');
    const held: (() => void)[] = [];
    let hold = false;
    const spy = spyOn(inner, {
      async readWorktreeStatus(path) {
        if (hold) await new Promise<void>((resume) => held.push(resume));
        return inner.readWorktreeStatus(path);
      },
    });
    await open(spy.git);
    hold = true;
    await pressUpdate(STORY_200);
    expect(host.quickPicks[0]).toMatchObject({ title: 'Update 200 with the default branch', placeholder: 'Pick worktrees', busy: true, items: [], open: true });
    hold = false;
    held.splice(0).forEach((resume) => resume());
    await settle();
    expect(host.quickPicks[0]).toMatchObject({ busy: false, items: [{ label: '201 web-app', description: '↓5 · conflict in 2 files' }] });
  });

  it('reads the worktrees of the Story again, with no fetch, so that the list tells the truth of the hour', async () => {
    const spy = spyOn(createExampleGit('/workspace'), { fetch: () => Promise.reject(new Error('no fetch for the picker')) });
    await open(spy.git);
    spy.read.length = 0;
    await pressUpdate(STORY_200);
    expect(spy.read.sort()).toEqual([ACME_201, ACME_202]);
  });

  it('opens nothing when the Story is not a row, and keeps the command out of the command palette', async () => {
    await open(createExampleGit('/workspace'));
    await vscode.commands.executeCommand(UPDATE_STORY.command);
    expect(host.quickPicks).toEqual([]);
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(UPDATE_STORY.command);
  });
});

describe('Update… of the Story, when the picker is closed with nothing chosen', () => {
  const closings: [string, string[] | undefined | typeof CLICK_OUTSIDE][] = [
    ['OK with nothing checked', []],
    ['Esc', undefined],
    ['a click outside', CLICK_OUTSIDE],
  ];

  it.each(closings)('opens no confirmation and changes nothing with %s', async (_name, answer) => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    const before = await snapshot('201 web-app');
    host.answerQuickPicks(answer);
    const { done } = await pressUpdate(STORY_200);
    await done;
    expect(host.quickPicks[0]?.open).toBe(false);
    expect(host.openMessages).toEqual([]);
    expect(spy.merged).toEqual([]);
    expect(notices()).toEqual([]);
    expect(await snapshot('201 web-app')).toEqual(before);
  });

  it('opens nothing when Esc comes while the worktrees are read, and the reading that arrives after it does not open the picker again', async () => {
    const inner = createExampleGit('/workspace');
    const held: (() => void)[] = [];
    let hold = false;
    const spy = spyOn(inner, {
      async readWorktreeStatus(path) {
        if (hold) await new Promise<void>((resume) => held.push(resume));
        return inner.readWorktreeStatus(path);
      },
    });
    await open(spy.git);
    hold = true;
    host.answerQuickPicks(undefined);
    const { done } = await pressUpdate(STORY_200);
    expect(host.quickPicks[0]).toMatchObject({ busy: true, items: [], open: false });
    hold = false;
    held.splice(0).forEach((resume) => resume());
    await done;
    expect(host.quickPicks).toHaveLength(1);
    expect(host.quickPicks[0]).toMatchObject({ items: [], open: false });
    expect(host.openMessages).toEqual([]);
    expect(spy.merged).toEqual([]);
  });
});

describe('Update… of the Story, when the reading of the worktrees fails as a whole', () => {
  /**
   * A git whose calculation of the preview throws, with no promise, once `breakNow` is called, which no reading survives (a promise that rejects is a preview that failed, and the reading
   * goes on): the one of 201 web-app, the only worktree of the Story 200 that needs it, which gets a new commit then, as the window remembers the preview of the old pair. The readings
   * of the status wait for the promise that `breakNow` is given, if any.
   */
  function breakable(): { git: GitPort; breakNow: (hold?: Promise<void>) => void } {
    const inner = createExampleGit('/workspace');
    let broken = false;
    let hold: Promise<void> | undefined;
    const git: GitPort = {
      ...inner,
      async readWorktreeStatus(path) {
        await hold;
        const status = await inner.readWorktreeStatus(path);
        return broken && status.kind === 'read' ? { ...status, commit: '9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b' } : status;
      },
      previewConflicts(path, pair) {
        if (!broken) return inner.previewConflicts(path, pair);
        throw new Error('fatal: unable to read the index\nhint: the second line stays in git');
      },
    };
    return {
      git,
      breakNow: (held) => {
        broken = true;
        hold = held;
      },
    };
  }

  it('closes the picker and shows Could not read the worktrees of Story 200. with Show output, writes the line to the channel once, and the command does not reject', async () => {
    const { git, breakNow } = breakable();
    await open(git);
    const before = host.outputLines('Ticketree').length;
    breakNow();
    const { done } = await pressUpdate(STORY_200);
    await expect(done).resolves.toBeUndefined();
    expect(host.quickPicks).toHaveLength(1);
    expect(host.quickPicks[0]).toMatchObject({ items: [], open: false });
    expect(notices()).toEqual([['error', 'Could not read the worktrees of Story 200.', ['Show output']]]);
    expect(host.outputLines('Ticketree').slice(before).filter((line) => line === 'Could not read the worktrees: fatal: unable to read the index')).toHaveLength(1);
    expect(host.openMessages.filter((message) => message.modal)).toEqual([]);
  });

  it('shows nothing, and only writes the line to the channel, when Esc came before the reading failed', async () => {
    const { git, breakNow } = breakable();
    await open(git);
    const before = host.outputLines('Ticketree').length;
    let fail: () => void = () => undefined;
    breakNow(new Promise<void>((resolve) => (fail = resolve)));
    host.answerQuickPicks(undefined);
    const { done } = await pressUpdate(STORY_200);
    expect(host.quickPicks[0]).toMatchObject({ busy: true, open: false });
    fail();
    await expect(done).resolves.toBeUndefined();
    await settle();
    expect(notices()).toEqual([]);
    expect(host.outputLines('Ticketree').slice(before).filter((line) => line === 'Could not read the worktrees: fatal: unable to read the index')).toHaveLength(1);
  });
});

describe('Update… of the Story, when the reading of a worktree of the Story fails', () => {
  const UNREADABLE_202 = `${ACME_202}: left out of the Update of Story 200: could not read the worktree`;

  /** A git whose reading of 202 shared-types fails once `breakNow` is called, after `hold`, if any. */
  function failing202(): { git: GitPort; breakNow: (hold?: Promise<void>) => void } {
    const inner = createExampleGit('/workspace');
    let broken = false;
    let hold: Promise<void> | undefined;
    const git: GitPort = {
      ...inner,
      async readWorktreeStatus(path) {
        await hold;
        return broken && path === ACME_202 ? { kind: 'failed', detail: 'fatal: not a git repository' } : inner.readWorktreeStatus(path);
      },
    };
    return {
      git,
      breakNow: (held) => {
        broken = true;
        hold = held;
      },
    };
  }

  it('counts it in the help text, and writes the line of the picker to the channel after the line of the reading, once the list is shown', async () => {
    const { git, breakNow } = failing202();
    await open(git);
    const before = host.outputLines('Ticketree').length;
    breakNow();
    await pressUpdate(STORY_200);
    expect(host.quickPicks[0]).toMatchObject({ placeholder: 'Pick worktrees · 1 not available (could not read the worktree)', busy: false, open: true });
    expect(host.quickPicks[0]?.items).toEqual([{ label: '201 web-app', description: '↓5 · conflict in 2 files' }]);
    expect(host.outputLines('Ticketree').slice(before)).toEqual([`${ACME_202}: fatal: not a git repository`, UNREADABLE_202]);
  });

  it('writes the line again at each opening of the picker', async () => {
    const { git, breakNow } = failing202();
    await open(git);
    breakNow();
    await pressUpdate(STORY_200);
    await pressUpdate(STORY_200);
    expect(host.outputLines('Ticketree').filter((line) => line === UNREADABLE_202)).toHaveLength(2);
  });

  it('writes no line of the picker when Esc came before the reading ended', async () => {
    const { git, breakNow } = failing202();
    await open(git);
    const before = host.outputLines('Ticketree').length;
    let finish: () => void = () => undefined;
    breakNow(new Promise<void>((resolve) => (finish = resolve)));
    host.answerQuickPicks(undefined);
    const { done } = await pressUpdate(STORY_200);
    expect(host.quickPicks[0]).toMatchObject({ busy: true, open: false });
    finish();
    await expect(done).resolves.toBeUndefined();
    await settle();
    expect(host.outputLines('Ticketree').slice(before)).toEqual([`${ACME_202}: fatal: not a git repository`]);
  });

  it('writes no line to the channel when every worktree was read', async () => {
    await open(createExampleGit('/workspace'));
    const before = host.outputLines('Ticketree').length;
    await pressUpdate(STORY_200);
    expect(host.outputLines('Ticketree').slice(before)).toEqual([]);
  });
});

describe('Update… of the Story, with one worktree chosen', () => {
  it('asks the confirmation of the Update of the row, with the files it expects in conflict, and merges only that worktree once confirmed', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    host.answerQuickPicks(['201 web-app']);
    const { done } = await pressUpdate(STORY_200);
    expect(modals()).toEqual([
      ['warning', 'Update 201 with main?', 'Merges 5 commits from origin/main into ACME-201-invoice-filters.\nConflicts expected in 2 files:\nsrc/invoices/filters.tsx\nsrc/invoices/list.tsx', true, ['Update']],
    ]);
    answerModal('Update');
    await done;
    expect(spy.merged).toEqual([ACME_201]);
    // The merge stops in conflict: no notice, the row has the merge in progress.
    expect(notices()).toEqual([]);
    expect(await snapshot('201 web-app')).toMatchObject({ contextValue: 'subtask.merging', description: 'merging · conflict in 2 files ↑2' });
  });

  it('changes nothing when the confirmation is cancelled: no merge, no notice and no row in updating…', async () => {
    const spy = spyOn(createExampleGit('/workspace'));
    await open(spy.git);
    const before = await snapshot('201 web-app');
    host.answerQuickPicks(['201 web-app']);
    const { done } = await pressUpdate(STORY_200);
    answerModal(undefined);
    await done;
    expect(spy.merged).toEqual([]);
    expect(notices()).toEqual([]);
    expect(await snapshot('201 web-app')).toEqual(before);
  });
});

describe('Update… of the Story, with two worktrees chosen', () => {
  /** A git whose merges each end only when the test says so, with what the imitation does of a merge that works. */
  function stalled(): { git: GitPort; merged: string[]; end: () => void } {
    const inner = createExampleGit('/workspace', [...COMMITTED, EXTRA_BEHIND]);
    const merged: string[] = [];
    const ends: (() => void)[] = [];
    const git: GitPort = {
      ...inner,
      mergeDefault(folder, defaultBranch) {
        merged.push(folder);
        return new Promise((resolve) => ends.push(() => resolve(inner.mergeDefault(folder, defaultBranch))));
      },
    };
    return { git, merged, end: () => ends.shift()?.() };
  }

  it('asks exactly one confirmation before any merge, Update 2 worktrees?, with one line for each in the order of the list, and the button Update', async () => {
    const update = stalled();
    await open(update.git, WITH_EXTRA);
    host.answerQuickPicks(['101 billing-api', '101 web-app']);
    await pressUpdate(STORY_100);
    expect(modals()).toEqual([['warning', 'Update 2 worktrees?', '101 billing-api: 3 commits, no conflicts\n101 web-app: 2 commits, no conflicts', true, ['Update']]]);
    expect(update.merged).toEqual([]);
  });

  it('changes nothing when the confirmation is cancelled: no merge, and the rows as they were', async () => {
    const update = stalled();
    await open(update.git, WITH_EXTRA);
    const before = [await snapshot('101 billing-api'), await snapshot('101 web-app')];
    host.answerQuickPicks(['101 billing-api', '101 web-app']);
    const { done } = await pressUpdate(STORY_100);
    answerModal(undefined);
    await done;
    expect(update.merged).toEqual([]);
    expect([await snapshot('101 billing-api'), await snapshot('101 web-app')]).toEqual(before);
  });

  it('puts both rows in updating… from the confirmation, merges one at a time in the order of the list, and takes each row out of updating… when its own Update is over', async () => {
    const update = stalled();
    await open(update.git, WITH_EXTRA);
    host.answerQuickPicks(['101 billing-api', '101 web-app']);
    const { done } = await pressUpdate(STORY_100);
    answerModal('Update');
    await settle();
    expect(update.merged).toEqual([ACME_101]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'loading', description: 'updating…', contextValue: 'subtask.running' });
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', description: 'updating…', contextValue: 'subtask.running' });

    update.end();
    await settle();
    expect(update.merged).toEqual([ACME_101, EXTRA]);
    expect(await snapshot('101 billing-api')).toMatchObject({ icon: 'repo', contextValue: 'subtask.undo.push' });
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'loading', description: 'updating…' });

    update.end();
    await done;
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'repo', contextValue: 'subtask.undo.push' });
    // No summary at the end: each row says how it ended.
    expect(notices()).toEqual([]);
  });

  it('skips the worktree that got local changes before its turn with Update skipped in web-app (101): local changes., and the other one is updated', async () => {
    const update = stalled();
    const changed = createExampleGit('/workspace', [...COMMITTED, { ...EXTRA_BEHIND, status: { ...(EXTRA_BEHIND.status as Read), localChanges: [{ path: 'docs/note.md', oldPath: undefined, code: ' M' }] } }]);
    await open(update.git, WITH_EXTRA);
    host.answerQuickPicks(['101 billing-api', '101 web-app']);
    const { done } = await pressUpdate(STORY_100);
    answerModal('Update');
    await settle();
    // The user changes a file of the extra while it waits for its turn.
    update.git.readWorktreeStatus = (path) => changed.readWorktreeStatus(path);
    update.end();
    await done;
    expect(update.merged).toEqual([ACME_101]);
    expect(notices()).toEqual([['info', 'Update skipped in web-app (101): local changes.', []]]);
    expect(await snapshot('101 web-app')).toMatchObject({ icon: 'repo', description: '↓2 ●1' });
  });

  it('asks the Update of the row of a worktree in the queue to wait in the same queue, as one more Update, with its row in updating…', async () => {
    const update = stalled();
    await open(update.git, WITH_EXTRA);
    host.answerQuickPicks(['101 billing-api']);
    const picked = await pressUpdate(STORY_100);
    answerModal('Update');
    await settle();
    expect(update.merged).toEqual([ACME_101]);
    const row = Promise.resolve(vscode.commands.executeCommand<void>('ticketree.update', await treeRow(VIEW, '101 web-app')));
    await settle();
    answerModal('Update');
    await settle();
    expect(await snapshot('101 web-app')).toMatchObject({ description: 'updating…' });
    expect(update.merged).toEqual([ACME_101]);
    update.end();
    await settle();
    expect(update.merged).toEqual([ACME_101, EXTRA]);
    update.end();
    await Promise.all([picked.done, row]);
  });
});
