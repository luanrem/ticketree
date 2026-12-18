import { describe, expect, it } from 'vitest';
import type { MergeDefaultResult, WorktreeStatus } from './ports.ts';
import type { Story, Subtask, Worktree } from './stories.ts';
import type { RunningActions } from './stories-view.ts';
import { parseIssueKey } from './issue-key.ts';
import { createUpdateQueue } from './update-queue.ts';
import type { UpdatePoint } from './update-point.ts';
import { UPDATE_PICKER_HELP, UPDATE_STORY, updateChosen, updatePickerConfirmation, updatePickerOf, updatePickerPaths, updatePickerReadingFailure, updatePickerTitle, type UpdateChosenPorts, type UpdatePickerItem } from './update-picker.ts';
import type { ConflictPreview } from './ports.ts';
import type { WorktreeState } from './worktree-state.ts';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

const ROOT = '/workspace/z-tickets';

/** A worktree on its branch, 5 commits behind the default, with no merge in progress, no local change and out of a shallow clone. */
function status(changes: Partial<Read> = {}): Read {
  return {
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    defaultBranch: 'main',
    commit: '2b1f6c8d4e0a5b9f7c3d1e8a6b4f0c2d9e5a7b31',
    defaultCommit: '8d2e4f6a1b3c5d7e9f0a2b4c6d8e1f3a5b7c9d91',
    behindDefault: 5,
    behindRemote: 0,
    unpushed: 0,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
    ...changes,
  };
}

const CLEAN: ConflictPreview = { kind: 'clean' };
const CONFLICT_IN_2: ConflictPreview = { kind: 'conflict', files: ['src/a.ts', 'src/b.ts'] };
const CONFLICT_IN_1: ConflictPreview = { kind: 'conflict', files: ['src/a.ts'] };

function worktree(storyNumber: number, subtaskNumber: number, repo: string): Worktree {
  return { name: repo, path: `${ROOT}/ACME-${storyNumber}/ACME-${subtaskNumber}/${repo}`, branch: { kind: 'branch', name: `ACME-${subtaskNumber}-work` } };
}

/** A Sub-task of the Story with its primary worktree and extras, as `worktreesOf` lists them. */
function subtask(storyNumber: number, subtaskNumber: number, repos: string[]): Subtask {
  const [primary, ...extras] = repos.map((repo) => worktree(storyNumber, subtaskNumber, repo));
  return {
    key: parseIssueKey(`ACME-${subtaskNumber}`) as Subtask['key'],
    folder: `${ROOT}/ACME-${storyNumber}/ACME-${subtaskNumber}`,
    issue: undefined,
    repo: repos[0] ?? '',
    prBranch: undefined,
    worktree: primary,
    extras,
    plan: [],
    blockerFiles: new Map(),
  };
}

function story(number: number, subtasks: Subtask[]): Story {
  return { key: parseIssueKey(`ACME-${number}`) as Story['key'], issue: undefined, subtasks, folder: `${ROOT}/ACME-${number}`, notes: [] };
}

/** What the window read of the worktrees, by path, with the preview each has. A worktree not given was not read. */
function readings(...states: [Worktree, WorktreeStatus, ConflictPreview | undefined][]): Map<string, WorktreeState> {
  return new Map(states.map(([tree, readStatus, preview]) => [tree.path, { status: readStatus, preview }]));
}

const NOTHING_RUNNING: RunningActions = new Map();
const NO_UNSHALLOWING: ReadonlySet<string> = new Set();

describe('updatePickerTitle', () => {
  it('names the Story by its short key and says it is updated with the default branch', () => {
    expect(updatePickerTitle('200')).toBe('Update 200 with the default branch');
  });
});

describe('updatePickerReadingFailure', () => {
  it('says Could not read the worktrees of Story 200. with Show output, and gives the channel the line of the failure to read the worktrees', () => {
    expect(updatePickerReadingFailure('200', 'fatal: unable to read the index')).toEqual({
      text: 'Could not read the worktrees of Story 200.',
      button: 'Show output',
      outputLine: 'Could not read the worktrees: fatal: unable to read the index',
    });
  });
});

describe('updatePickerPaths', () => {
  it('lists the folder of every worktree of the Story, the primary of each Sub-task before its extras, and none of another Story', () => {
    const first = subtask(100, 101, ['billing-api', 'web-app']);
    const second = subtask(100, 102, ['shared-types']);
    const none: Subtask = { ...subtask(100, 103, []), worktree: undefined };
    expect(updatePickerPaths(story(100, [first, second, none]))).toEqual([`${ROOT}/ACME-100/ACME-101/billing-api`, `${ROOT}/ACME-100/ACME-101/web-app`, `${ROOT}/ACME-100/ACME-102/shared-types`]);
  });
});

describe('the command of the Update picker', () => {
  it('is Update… with the ellipsis in the character U+2026', () => {
    expect(UPDATE_STORY).toEqual({ command: 'ticketree.updateStory', title: 'Update…' });
  });
});

describe('updatePickerOf, the items', () => {
  it('lists the worktrees behind the default, each as the row of the tree names it, with the arrow and the preview as the description', () => {
    const web = subtask(200, 201, ['web-app']);
    const shared = subtask(200, 202, ['shared-types']);
    const picker = updatePickerOf(
      story(200, [web, shared]),
      readings([web.worktree as Worktree, status({ behindDefault: 5 }), CONFLICT_IN_2], [shared.worktree as Worktree, status({ behindDefault: 2 }), CLEAN]),
      NOTHING_RUNNING,
      NO_UNSHALLOWING,
    );
    expect(picker.items.map(({ label, description }) => [label, description])).toEqual([
      ['201 web-app', '↓5 · conflict in 2 files'],
      ['202 shared-types', '↓2 · no conflicts'],
    ]);
    expect(picker.help).toBe('Pick worktrees');
  });

  it('has the help text Pick worktrees', () => {
    expect(UPDATE_PICKER_HELP).toBe('Pick worktrees');
  });

  it('marks only the item whose preview is clean, and in ascending order of number, the one with a conflict not marked', () => {
    const a = subtask(200, 203, ['web-app']);
    const b = subtask(200, 201, ['web-app']);
    // The Story hands its Sub-tasks in ascending order, as the model does.
    const picker = updatePickerOf(
      story(200, [b, a]),
      readings([a.worktree as Worktree, status(), CLEAN], [b.worktree as Worktree, status(), CONFLICT_IN_1]),
      NOTHING_RUNNING,
      NO_UNSHALLOWING,
    );
    expect(picker.items.map(({ label, picked }) => [label, picked])).toEqual([
      ['201 web-app', false],
      ['203 web-app', true],
    ]);
  });

  it('gives only the arrow, and leaves unmarked, the item whose preview was not worked out', () => {
    const web = subtask(200, 201, ['web-app']);
    const picker = updatePickerOf(story(200, [web]), readings([web.worktree as Worktree, status({ behindDefault: 5 }), undefined]), NOTHING_RUNNING, NO_UNSHALLOWING);
    expect(picker.items.map(({ description, picked }) => [description, picked])).toEqual([['↓5', false]]);
  });

  it('gives a Sub-task with two worktrees behind two items, the primary first and the extras in the order of the Sub-task', () => {
    const two = subtask(100, 101, ['billing-api', 'web-app']);
    const picker = updatePickerOf(
      story(100, [two]),
      readings([two.worktree as Worktree, status(), CLEAN], [two.extras[0] as Worktree, status({ behindDefault: 2 }), CLEAN]),
      NOTHING_RUNNING,
      NO_UNSHALLOWING,
    );
    expect(picker.items.map(({ label }) => label)).toEqual(['101 billing-api', '101 web-app']);
  });

  it('gives a target that says the worktree, the repo, the short key and whether it is an extra', () => {
    const two = subtask(100, 101, ['billing-api', 'web-app']);
    const picker = updatePickerOf(story(100, [two]), readings([two.worktree as Worktree, status(), CLEAN], [two.extras[0] as Worktree, status(), CLEAN]), NOTHING_RUNNING, NO_UNSHALLOWING);
    expect(picker.items.map(({ target }) => target)).toEqual([
      { worktree: `${ROOT}/ACME-100/ACME-101/billing-api`, repo: 'billing-api', shortKey: '101', extra: false },
      { worktree: `${ROOT}/ACME-100/ACME-101/web-app`, repo: 'web-app', shortKey: '101', extra: true },
    ]);
  });

  it('never gives a Sub-task of another Story, though the window read its worktree behind the default', () => {
    const mine = subtask(200, 201, ['web-app']);
    const other = subtask(100, 101, ['billing-api']);
    const picker = updatePickerOf(
      story(200, [mine]),
      readings([mine.worktree as Worktree, status(), CLEAN], [other.worktree as Worktree, status(), CLEAN]),
      NOTHING_RUNNING,
      NO_UNSHALLOWING,
    );
    expect(picker.items.map(({ label }) => label)).toEqual(['201 web-app']);
  });

  it('leaves out a worktree level with the default, one not read, one whose reading failed and one with no worktree, with no count and no reason', () => {
    const level = subtask(200, 201, ['web-app']);
    const notRead = subtask(200, 202, ['shared-types']);
    const failed = subtask(200, 203, ['docs-site']);
    const none: Subtask = { ...subtask(200, 204, []), worktree: undefined };
    const picker = updatePickerOf(
      story(200, [level, notRead, failed, none]),
      readings([level.worktree as Worktree, status({ behindDefault: 0 }), undefined], [failed.worktree as Worktree, { kind: 'failed', detail: 'git failed' }, undefined]),
      NOTHING_RUNNING,
      NO_UNSHALLOWING,
    );
    expect(picker).toEqual({ items: [], help: 'Nothing to update.' });
  });

  it('gives Nothing to update. for a Story with no Sub-task at all', () => {
    expect(updatePickerOf(story(300, []), new Map(), NOTHING_RUNNING, NO_UNSHALLOWING)).toEqual({ items: [], help: 'Nothing to update.' });
  });
});

describe('updatePickerOf, the worktrees left out', () => {
  /** One Sub-task with one worktree, `tree`, read as `reading`. */
  function lone(reading: WorktreeStatus, running: RunningActions = NOTHING_RUNNING, unshallowing: ReadonlySet<string> = NO_UNSHALLOWING) {
    const only = subtask(100, 101, ['billing-api']);
    return updatePickerOf(story(100, [only]), readings([only.worktree as Worktree, reading, CLEAN]), running, unshallowing);
  }

  it('leaves out and counts a worktree with local changes', () => {
    expect(lone(status({ localChanges: [{ path: 'src/a.ts', oldPath: undefined, code: 'M ' }] }))).toEqual({ items: [], help: 'Nothing to update · 1 not available (local changes)' });
  });

  it('leaves out and counts a worktree behind the default on a detached HEAD', () => {
    expect(lone(status({ branch: { kind: 'detachedHead' } })).help).toBe('Nothing to update · 1 not available (detached HEAD)');
  });

  it('counts a worktree of a shallow clone, behind the default or not', () => {
    expect(lone(status({ shallow: true, behindDefault: 0 })).help).toBe('Nothing to update · 1 not available (shallow clone)');
    expect(lone(status({ shallow: true, behindDefault: 5 })).help).toBe('Nothing to update · 1 not available (shallow clone)');
  });

  it('counts a worktree with a merge in progress as merging, though its row has no arrow', () => {
    expect(lone(status({ merging: true, behindDefault: 0 })).help).toBe('Nothing to update · 1 not available (merging)');
    expect(lone(status({ merging: true, behindDefault: 3 })).help).toBe('Nothing to update · 1 not available (merging)');
  });

  it('counts a worktree behind the default with an action running on it, or in the queue of the Updates, as busy', () => {
    const path = `${ROOT}/ACME-100/ACME-101/billing-api`;
    for (const action of ['update', 'pull', 'install', 'start', { add: 'web-app' }] as const) {
      expect(lone(status(), new Map([[path, action]])).help).toBe('Nothing to update · 1 not available (busy)');
    }
  });

  it('counts a worktree behind the default whose repo is being unshallowed as busy', () => {
    expect(lone(status(), NOTHING_RUNNING, new Set(['billing-api'])).help).toBe('Nothing to update · 1 not available (busy)');
  });

  it('does not count a worktree level with the default that is busy', () => {
    const path = `${ROOT}/ACME-100/ACME-101/billing-api`;
    expect(lone(status({ behindDefault: 0 }), new Map([[path, 'pull']])).help).toBe('Nothing to update.');
  });

  it('keeps the items and says how many are left out after Pick worktrees', () => {
    const fine = subtask(100, 101, ['billing-api']);
    const dirty = subtask(100, 102, ['web-app']);
    const picker = updatePickerOf(
      story(100, [fine, dirty]),
      readings([fine.worktree as Worktree, status(), CLEAN], [dirty.worktree as Worktree, status({ localChanges: [{ path: 'a', oldPath: undefined, code: 'M ' }] }), CLEAN]),
      NOTHING_RUNNING,
      NO_UNSHALLOWING,
    );
    expect(picker.items.map(({ label }) => label)).toEqual(['101 billing-api']);
    expect(picker.help).toBe('Pick worktrees · 1 not available (local changes)');
  });

  it('counts each reason once, in the order detached HEAD, local changes, shallow clone, merging and busy, however the worktrees come', () => {
    const subtasks = [
      subtask(100, 101, ['a']),
      subtask(100, 102, ['b']),
      subtask(100, 103, ['c']),
      subtask(100, 104, ['d']),
      subtask(100, 105, ['e']),
      subtask(100, 106, ['f']),
      subtask(100, 107, ['g']),
    ];
    const changed = [{ path: 'a', oldPath: undefined, code: 'M ' }];
    const [busy, merging, shallow, local, local2, detached, fine] = subtasks.map((one) => one.worktree as Worktree) as [Worktree, Worktree, Worktree, Worktree, Worktree, Worktree, Worktree];
    const picker = updatePickerOf(
      story(100, subtasks),
      readings(
        [busy, status(), CLEAN],
        [merging, status({ merging: true }), undefined],
        [shallow, status({ shallow: true }), undefined],
        [local, status({ localChanges: changed }), CLEAN],
        [local2, status({ localChanges: changed }), CLEAN],
        [detached, status({ branch: { kind: 'detachedHead' } }), undefined],
        [fine, status(), CLEAN],
      ),
      new Map([[busy.path, 'update']]),
      NO_UNSHALLOWING,
    );
    expect(picker.items.map(({ label }) => label)).toEqual(['107 g']);
    expect(picker.help).toBe('Pick worktrees · 6 not available (detached HEAD, local changes, shallow clone, merging, busy)');
  });

  it('counts a worktree with several reasons once, by the first of them', () => {
    // A shallow clone and a merge in progress take the arrow off the row, so the detached HEAD and the local changes only count while it shows.
    const reading = status({ branch: { kind: 'detachedHead' }, localChanges: [{ path: 'a', oldPath: undefined, code: 'M ' }], shallow: true, merging: true });
    expect(lone(reading, new Map([[`${ROOT}/ACME-100/ACME-101/billing-api`, 'update']])).help).toBe('Nothing to update · 1 not available (shallow clone)');
    const behind = status({ branch: { kind: 'detachedHead' }, localChanges: [{ path: 'a', oldPath: undefined, code: 'M ' }] });
    expect(lone(behind, new Map([[`${ROOT}/ACME-100/ACME-101/billing-api`, 'update']])).help).toBe('Nothing to update · 1 not available (detached HEAD)');
  });

  it('counts the worktrees, and not the reasons, in the number', () => {
    const subtasks = [subtask(100, 101, ['a']), subtask(100, 102, ['b']), subtask(100, 103, ['c'])];
    const changed = [{ path: 'a', oldPath: undefined, code: 'M ' }];
    const trees = subtasks.map((one) => one.worktree as Worktree);
    const picker = updatePickerOf(story(100, subtasks), readings(...trees.map((tree) => [tree, status({ localChanges: changed }), CLEAN] as [Worktree, WorktreeStatus, ConflictPreview])), NOTHING_RUNNING, NO_UNSHALLOWING);
    expect(picker.help).toBe('Nothing to update · 3 not available (local changes)');
  });
});

/** The picked items of a Story whose worktrees are read as given, with their label, for the confirmation. */
function itemsOf(...readingsOf: [string, Partial<Read>, ConflictPreview | undefined][]): UpdatePickerItem[] {
  const subtasks = readingsOf.map(([label]) => subtask(100, Number(label.split(' ')[0]), [label.split(' ')[1] as string]));
  const states = readingsOf.map(([, changes, preview], index) => [(subtasks[index] as Subtask).worktree as Worktree, status(changes), preview] as [Worktree, WorktreeStatus, ConflictPreview | undefined]);
  return updatePickerOf(story(100, subtasks), readings(...states), NOTHING_RUNNING, NO_UNSHALLOWING).items;
}

describe('updatePickerConfirmation', () => {
  it('is the confirmation of the Update of the row when one worktree is chosen', () => {
    const [item] = itemsOf(['201 web-app', { behindDefault: 5 }, CONFLICT_IN_2]);
    expect(updatePickerConfirmation([item as UpdatePickerItem])).toEqual({
      title: 'Update 201 with main?',
      detail: 'Merges 5 commits from origin/main into ACME-201-invoice-filters.\nConflicts expected in 2 files:\nsrc/a.ts\nsrc/b.ts',
      button: 'Update',
    });
  });

  it('asks Update {n} worktrees? with one line for each, in the order of the list, when several are chosen', () => {
    const items = itemsOf(['101 billing-api', { behindDefault: 3 }, CLEAN], ['102 web-app', { behindDefault: 2 }, CONFLICT_IN_1]);
    expect(updatePickerConfirmation(items)).toEqual({
      title: 'Update 2 worktrees?',
      detail: '101 billing-api: 3 commits, no conflicts\n102 web-app: 2 commits, conflict in 1 file',
      button: 'Update',
    });
  });

  it('says 1 commit with one commit, conflict in {k} files with several, and conflicts not checked with no preview', () => {
    const items = itemsOf(['101 billing-api', { behindDefault: 1 }, CLEAN], ['102 web-app', { behindDefault: 4 }, CONFLICT_IN_2], ['103 shared-types', { behindDefault: 5 }, undefined]);
    expect(updatePickerConfirmation(items)?.detail).toBe('101 billing-api: 1 commit, no conflicts\n102 web-app: 4 commits, conflict in 2 files\n103 shared-types: 5 commits, conflicts not checked');
  });

  it('has nothing to ask when nothing is chosen', () => {
    expect(updatePickerConfirmation([])).toBeUndefined();
  });
});

const BEFORE = '2b1f6c8d4e0a5b9f7c3d1e8a6b4f0c2d9e5a7b31';

/** The ports of the choice of an Update picker, writing to `log` what each does, with the reading each worktree has at its turn. */
function window(log: string[], at: { busy?: string[]; refuses?: string[]; turn?: Record<string, WorktreeStatus | undefined> } = {}): UpdateChosenPorts & { points: (UpdatePoint | undefined)[] } {
  const points: (UpdatePoint | undefined)[] = [];
  const merge = (folder: string, defaultBranch: string): Promise<MergeDefaultResult> => (log.push(`merge ${folder.split('/').slice(-2).join('/')} origin/${defaultBranch}`), Promise.resolve({ kind: 'merged' }));
  return {
    queue: createUpdateQueue({ mergeDefault: merge, abortMerge: () => Promise.resolve({ kind: 'aborted' }) }),
    busy: ({ repo }) => at.busy?.includes(repo) === true,
    start: ({ repo }) => (log.push(`start ${repo}`), at.refuses?.includes(repo) !== true),
    finish: ({ repo }) => void log.push(`finish ${repo}`),
    turn: (target) => ({
      read: () => Promise.resolve({ status: at.turn?.[target.repo] ?? status({ commit: BEFORE }), preview: CLEAN }),
      keepPoint: (point) => (points.push(point), Promise.resolve(true)),
    }),
    tell: (outcome) => void log.push(`tell ${outcome.text}`),
    points,
  };
}

describe('updateChosen', () => {
  it('puts every chosen worktree in updating… before the first merge, and merges them one at a time in the order of the list', async () => {
    const log: string[] = [];
    const items = itemsOf(['101 billing-api', {}, CLEAN], ['102 web-app', {}, CLEAN]);
    await updateChosen(window(log), items);
    expect(log.slice(0, 2)).toEqual(['start billing-api', 'start web-app']);
    expect(log.filter((line) => line.startsWith('merge'))).toEqual(['merge ACME-101/billing-api origin/main', 'merge ACME-102/web-app origin/main']);
  });

  it('takes each worktree out of updating… when its own Update is over, and not when all are', async () => {
    const log: string[] = [];
    const items = itemsOf(['101 billing-api', {}, CLEAN], ['102 web-app', {}, CLEAN]);
    await updateChosen(window(log), items);
    expect(log).toEqual(['start billing-api', 'start web-app', 'merge ACME-101/billing-api origin/main', 'finish billing-api', 'merge ACME-102/web-app origin/main', 'finish web-app']);
  });

  it('leaves out a worktree that became busy or that could not start, and goes on with the others', async () => {
    const log: string[] = [];
    const items = itemsOf(['101 billing-api', {}, CLEAN], ['102 web-app', {}, CLEAN], ['103 shared-types', {}, CLEAN]);
    await updateChosen(window(log, { busy: ['billing-api'], refuses: ['web-app'] }), items);
    expect(log.filter((line) => line.startsWith('merge'))).toEqual(['merge ACME-103/shared-types origin/main']);
    expect(log).not.toContain('finish web-app');
    expect(log).not.toContain('finish billing-api');
  });

  it('skips with the notice a worktree that got local changes before its turn, and the others go on', async () => {
    const log: string[] = [];
    const items = itemsOf(['101 billing-api', {}, CLEAN], ['102 web-app', {}, CLEAN], ['103 shared-types', {}, CLEAN]);
    const dirty = status({ commit: BEFORE, localChanges: [{ path: 'a', oldPath: undefined, code: 'M ' }] });
    await updateChosen(window(log, { turn: { 'web-app': dirty } }), items);
    expect(log.filter((line) => line.startsWith('merge') || line.startsWith('tell'))).toEqual([
      'merge ACME-101/billing-api origin/main',
      'tell Update skipped in web-app (102): local changes.',
      'merge ACME-103/shared-types origin/main',
    ]);
  });

  it('skips with no notice a worktree that is no longer behind the default at its turn', async () => {
    const log: string[] = [];
    const items = itemsOf(['101 billing-api', {}, CLEAN], ['102 web-app', {}, CLEAN]);
    await updateChosen(window(log, { turn: { 'billing-api': status({ behindDefault: 0 }) } }), items);
    expect(log.filter((line) => line.startsWith('merge') || line.startsWith('tell'))).toEqual(['merge ACME-102/web-app origin/main']);
    expect(log).toContain('finish billing-api');
  });

  it('tells the error of an Update that failed and goes on with the next one', async () => {
    const log: string[] = [];
    const items = itemsOf(['101 billing-api', {}, CLEAN], ['102 web-app', {}, CLEAN]);
    const ports = window(log);
    let asked = 0;
    ports.queue = createUpdateQueue({
      mergeDefault: (folder) => {
        log.push(`merge ${folder.split('/').slice(-2).join('/')}`);
        return Promise.resolve(asked++ === 0 ? { kind: 'failed', output: 'error: boom', merging: false, conflicted: false } : { kind: 'merged' });
      },
      abortMerge: () => Promise.resolve({ kind: 'aborted' }),
    });
    await updateChosen(ports, items);
    expect(log).toEqual(['start billing-api', 'start web-app', 'merge ACME-101/billing-api', 'tell Update failed in billing-api (101). error: boom', 'finish billing-api', 'merge ACME-102/web-app', 'finish web-app']);
  });

  it('goes on after a merge that threw, takes the worktree out of updating…, and rejects at the end with that error', async () => {
    const log: string[] = [];
    const items = itemsOf(['101 billing-api', {}, CLEAN], ['102 web-app', {}, CLEAN]);
    const ports = window(log);
    let asked = 0;
    ports.queue = createUpdateQueue({
      mergeDefault: (folder) => {
        log.push(`merge ${folder.split('/').slice(-2).join('/')}`);
        return asked++ === 0 ? Promise.reject(new Error('spawn git ENOENT')) : Promise.resolve({ kind: 'merged' });
      },
      abortMerge: () => Promise.resolve({ kind: 'aborted' }),
    });
    await expect(updateChosen(ports, items)).rejects.toThrow('spawn git ENOENT');
    expect(log).toEqual(['start billing-api', 'start web-app', 'merge ACME-101/billing-api', 'finish billing-api', 'merge ACME-102/web-app', 'finish web-app']);
  });

  it('asks for nothing when nothing is chosen', async () => {
    const log: string[] = [];
    await updateChosen(window(log), []);
    expect(log).toEqual([]);
  });
});
