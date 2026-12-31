import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { createFailingGit } from '../../sim/ports/failing-git.ts';
import { createMemoryGit } from '../../sim/ports/memory-git.ts';
import { EXAMPLE_WORKTREES, EXTRA_WORKTREE_101, mergingInConflict, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { changedFiles } from '../../sim/ports/changed-files.ts';
import { unreadableDiff } from './file-diff.ts';
import type { BranchReading, ChangedFile, ConflictPreview, DiskPort, GitPort, PullRequest, WorktreeStatus } from './ports.ts';
import type { PrReading } from './pr-watch.ts';
import { contextValueOf, type Row } from './row.ts';
import { DEFAULT_STORIES_SETTINGS, type StoriesSettings } from './settings.ts';
import { buildStoriesView, loadStoriesView, storyRowOf, subtaskRowOf, type RunningAction, type StoriesView, type StoriesWorktrees } from './stories-view.ts';
import type { UpdatePoint } from './update-point.ts';
import type { WorktreeState } from './worktree-state.ts';

const ROOT = '/workspace';

/** The statuses read of some worktrees, with no preview of a conflict for any. */
function withoutPreviews(statuses: [string, WorktreeStatus][]): Map<string, WorktreeState> {
  return new Map(statuses.map(([path, status]) => [path, { status, preview: undefined }]));
}

async function viewOf(files: Record<string, string>, settings: Partial<StoriesSettings> = {}, git: GitPort = createMemoryGit({})): Promise<StoriesView> {
  return (await loadStoriesView(createMemoryDisk(files), git, ROOT, { ...DEFAULT_STORIES_SETTINGS, ...settings }, new Map())).view;
}

async function exampleView(settings: Partial<StoriesSettings> = {}, files: Record<string, string> = {}): Promise<StoriesView> {
  return (await loadStoriesView(createExampleDisk(ROOT, files), createExampleGit(ROOT), ROOT, { ...DEFAULT_STORIES_SETTINGS, ...settings }, new Map())).view;
}

describe('loadStoriesView, the identity it hands back for the badges of the files', () => {
  it('hands back the Stories read and the color given to each', async () => {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(identity.model.stories.map((story) => story.key.key)).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
    expect([...identity.colors]).toEqual([
      ['ACME-100', 'blue'],
      ['ACME-200', 'purple'],
      ['ACME-300', 'teal'],
    ]);
  });

  it('hands back no Story and no color with no folder open', async () => {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), undefined, DEFAULT_STORIES_SETTINGS, new Map());
    expect(identity.model.stories).toEqual([]);
    expect(identity.colors.size).toBe(0);
  });
});

describe('buildStoriesView, with the example data', () => {
  it('has four rows at the first level: Story 100, Story 200, Story 300 and Other folders', async () => {
    const { rows } = await exampleView();
    expect(rows.map((row) => row.kind)).toEqual(['story', 'story', 'story', 'otherFolders']);
    expect(rows.map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', 'Other folders']);
  });

  it('lists the whole keys of the Stories of the first level, in the order of the rows and without Other folders', async () => {
    expect((await exampleView()).storyKeys).toEqual(['ACME-100', 'ACME-200', 'ACME-300']);
  });

  it('lists the whole keys of the Sub-tasks of each Story, in the order of the rows', async () => {
    expect((await exampleView()).subtaskKeys).toEqual(
      new Map([
        ['ACME-100', ['ACME-101', 'ACME-102']],
        ['ACME-200', ['ACME-201', 'ACME-202']],
        ['ACME-300', ['ACME-301']],
      ]),
    );
  });

  it('gives the Story ACME-100 its label, highlight, icon and kind', async () => {
    const story = (await exampleView()).rows[0];
    expect(story).toMatchObject({
      id: 'story:ACME-100',
      kind: 'story',
      label: '100 Late fees on invoices',
      highlights: [[0, 3]],
      description: '',
      icon: 'circle-filled',
      iconColor: 'ticketree.storyBlue',
    });
  });

  it('gives each Story row its whole key for Add existing Sub-task…, and no other row of the tree', async () => {
    const all = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...all(row.children)]);
    const marked = all((await exampleView()).rows).filter((row) => row.addSubtaskStory !== undefined);
    expect(marked.map((row) => [row.kind, row.addSubtaskStory])).toEqual([
      ['story', 'ACME-100'],
      ['story', 'ACME-200'],
      ['story', 'ACME-300'],
    ]);
  });

  it('gives each Story row its whole key and short key for Update…, and no other row of the tree', async () => {
    const all = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...all(row.children)]);
    const marked = all((await exampleView()).rows).filter((row) => row.updateStory !== undefined);
    expect(marked.map((row) => [row.kind, row.updateStory])).toEqual([
      ['story', { story: 'ACME-100', shortKey: '100' }],
      ['story', { story: 'ACME-200', shortKey: '200' }],
      ['story', { story: 'ACME-300', shortKey: '300' }],
    ]);
  });

  it('gives the Story ACME-100 a tooltip with the whole key and title, then the status and the date of the fetch', async () => {
    expect((await exampleView()).rows[0]?.tooltip).toBe('ACME-100 Late fees on invoices\nIn Progress, as of 2026-11-20');
  });

  it('gives Other folders the count, a closed state and the folder names in order as children', async () => {
    const other = (await exampleView()).rows[3];
    expect(other).toMatchObject({ id: 'otherFolders', kind: 'otherFolders', label: 'Other folders', description: '(3)', icon: 'folder', initialState: 'collapsed' });
    expect(other?.children.map((row) => row.label)).toEqual(['_retro', 'OPS-7', 'scratch']);
    expect(other?.children.map((row) => row.kind)).toEqual(['otherFolder', 'otherFolder', 'otherFolder']);
    expect(other?.children.map((row) => row.icon)).toEqual(['folder', 'folder', 'folder']);
    expect(other?.children.every((row) => row.initialState === 'none' && row.description === '' && row.children.length === 0)).toBe(true);
  });

  it('has no message when there are Stories', async () => {
    expect((await exampleView()).message).toBeUndefined();
  });

  it('shows no row with the name of the state folder, at any level', async () => {
    const view = await exampleView({}, { [`${ROOT}/z-tickets/.ticketree/colors.json`]: '{}' });
    const labels = (rows: StoriesView['rows']): string[] => rows.flatMap((row) => [row.label, ...labels(row.children)]);
    expect(labels(view.rows)).not.toContain('.ticketree');
  });

  it('gives every row an id that does not change between readings', async () => {
    const first = await exampleView();
    const second = await exampleView();
    const ids = (rows: StoriesView['rows']): string[] => rows.flatMap((row) => [row.id, ...ids(row.children)]);
    expect(ids(first.rows)).toEqual(ids(second.rows));
    expect(ids(first.rows)).toEqual([
      'story:ACME-100',
      'docLink:ACME-100',
      'notes:ACME-100',
      'noteFile:ACME-100/spec.md',
      'noteFile:ACME-100/docs/adr/0001-round-late-fees-per-invoice.md',
      'noteFile:ACME-100/notes-kickoff.md',
      'subtask:ACME-100/ACME-101',
      'branch:ACME-100/ACME-101',
      'plan:ACME-100/ACME-101',
      'subtask:ACME-100/ACME-102',
      'plan:ACME-100/ACME-102',
      'story:ACME-200',
      'docLink:ACME-200',
      'notes:ACME-200',
      'noteFile:ACME-200/spec.md',
      'subtask:ACME-200/ACME-201',
      'branch:ACME-200/ACME-201',
      'plan:ACME-200/ACME-201',
      'subtask:ACME-200/ACME-202',
      'branch:ACME-200/ACME-202',
      'plan:ACME-200/ACME-202',
      'story:ACME-300',
      'docLink:ACME-300',
      'subtask:ACME-300/ACME-301',
      'otherFolders',
      'otherFolder:_retro',
      'otherFolder:OPS-7',
      'otherFolder:scratch',
    ]);
  });
});

describe('buildStoriesView, Stories', () => {
  it('gives a Story whose folder has no issue file only the short key as label, with no trailing space', async () => {
    const story = (await viewOf({ [`${ROOT}/z-tickets/ACME-400/notes.md`]: 'x' })).rows[0];
    expect(story?.label).toBe('400');
    expect(story?.highlights).toEqual([[0, 3]]);
  });

  it('gives a Story whose folder has no issue file a tooltip with only the whole key', async () => {
    expect((await viewOf({ [`${ROOT}/z-tickets/ACME-400/notes.md`]: 'x' })).rows[0]?.tooltip).toBe('ACME-400');
  });

  it('gives a Story with an issue file but no summary only the short key as label and the key as first tooltip line', async () => {
    const story = (await viewOf({ [`${ROOT}/z-tickets/ACME-400/ticket.md`]: 'Fetched from Jira on 2026-11-20\n**Type:** Story\n**Status:** To Do' })).rows[0];
    expect(story?.label).toBe('400');
    expect(story?.tooltip).toBe('ACME-400\nTo Do, as of 2026-11-20');
  });

  it('leaves the status line out of the tooltip when the issue file has a status but no date', async () => {
    const story = (await viewOf({ [`${ROOT}/z-tickets/ACME-400/ticket.md`]: '**Type:** Story\n**Status:** To Do\n**Summary:** Work' })).rows[0];
    expect(story?.tooltip).toBe('ACME-400 Work');
  });

  it('leaves the status line out of the tooltip when the issue file has a date but no status', async () => {
    const story = (await viewOf({ [`${ROOT}/z-tickets/ACME-400/ticket.md`]: 'Fetched from Jira on 2026-11-20\n**Type:** Story\n**Summary:** Work' })).rows[0];
    expect(story?.tooltip).toBe('ACME-400 Work');
  });

  it('gives each Story a color of its own, with and without an issue file, and Other folders and its folders none', async () => {
    const view = await viewOf({
      [`${ROOT}/z-tickets/ACME-400/notes.md`]: 'x',
      [`${ROOT}/z-tickets/ACME-500/ticket.md`]: '**Type:** Story\n**Summary:** Work',
      [`${ROOT}/z-tickets/scratch/todo.md`]: 'x',
    });
    const byKind = (kind: string): unknown[] => view.rows.flatMap((row) => [row, ...row.children]).filter((row) => row.kind === kind).map((row) => row.iconColor);
    expect(byKind('story')).toEqual(['ticketree.storyBlue', 'ticketree.storyPurple']);
    expect(byKind('otherFolders')).toEqual([undefined]);
    expect(byKind('otherFolder')).toEqual([undefined]);
  });


  it('highlights as many characters as the short key has', async () => {
    const story = (await viewOf({ [`${ROOT}/z-tickets/ACME-7/`]: '', [`${ROOT}/z-tickets/ACME-12345/`]: '' })).rows;
    expect(story.map((row) => row.highlights)).toEqual([[[0, 1]], [[0, 5]]]);
  });
});

describe('buildStoriesView, the empty view', () => {
  it('has no rows and says where it looked when the Stories folder does not exist', async () => {
    expect(await viewOf({ [`${ROOT}/web-app/package.json`]: '{}' })).toEqual({ rows: [], message: 'No Stories found in z-tickets.', warnings: [], diagnostics: [], storyKeys: [], subtaskKeys: new Map() });
  });

  it('has no rows and the message when the Stories folder is empty', async () => {
    expect(await viewOf({ [`${ROOT}/z-tickets/`]: '' })).toEqual({ rows: [], message: 'No Stories found in z-tickets.', warnings: [], diagnostics: [], storyKeys: [], subtaskKeys: new Map() });
  });

  it('names the configured Stories folder in the message', async () => {
    expect((await viewOf({}, { storiesFolder: 'work' })).message).toBe('No Stories found in work.');
  });

  it('shows the message and, below it, Other folders when there are folders but no Story', async () => {
    const view = await viewOf({ [`${ROOT}/z-tickets/scratch/todo.md`]: 'x' });
    expect(view.message).toBe('No Stories found in z-tickets.');
    expect(view.rows.map((row) => row.label)).toEqual(['Other folders']);
  });

  it('has no Other folders row when there is no other folder', async () => {
    expect((await viewOf({ [`${ROOT}/z-tickets/ACME-100/`]: '' })).rows.map((row) => row.kind)).toEqual(['story']);
  });
});

describe('loadStoriesView', () => {
  it('reads the Stories folder of the workspace and builds the view', async () => {
    const { view } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(view.rows.map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', 'Other folders']);
  });

  it('treats a workspace with no folder open as a Stories folder that does not exist', async () => {
    expect((await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), undefined, DEFAULT_STORIES_SETTINGS, new Map())).view).toEqual({
      rows: [],
      message: 'No Stories found in z-tickets.',
      warnings: [],
      diagnostics: [],
      storyKeys: [],
      subtaskKeys: new Map(),
    });
  });

  it('hands back the colors it gave, for the reading that comes next', async () => {
    const { remembered } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(Object.fromEntries(remembered)).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
  });

  it('gives the Stories 100, 200 and 300 of the example data blue, purple and teal, and their Sub-tasks with a worktree the color of the Story', async () => {
    const { rows } = await exampleView();
    expect(rows.slice(0, 3).map((row) => row.iconColor)).toEqual(['ticketree.storyBlue', 'ticketree.storyPurple', 'ticketree.storyTeal']);
    expect(rows.slice(0, 3).map((story) => story.children.map((row) => [row.label, row.iconColor]))).toEqual([
      [
        ['Doc', undefined],
        ['Notes', undefined],
        ['101 billing-api', 'ticketree.storyBlue'],
        ['102 web-app', 'disabledForeground'],
      ],
      [
        ['Doc', undefined],
        ['Notes', undefined],
        ['201 web-app', 'ticketree.storyPurple'],
        ['202 shared-types', 'ticketree.storyPurple'],
      ],
      [
        ['Doc', undefined],
        ['301', 'disabledForeground'],
      ],
    ]);
  });

  it('keeps a color that is saved, and gives a Story that has none the first color that is free', async () => {
    const saved = { [`${ROOT}/z-tickets/.ticketree/story-colors.json`]: '{"version":1,"colors":{"ACME-100":"pink","ACME-300":"blue"}}' };
    expect((await exampleView({}, saved)).rows.slice(0, 3).map((row) => row.iconColor)).toEqual(['ticketree.storyPink', 'ticketree.storyPurple', 'ticketree.storyBlue']);
  });

  it('puts the notice about the colors after the notices about the branches, with the line for the output channel', async () => {
    const file = `${ROOT}/z-tickets/.ticketree/story-colors.json`;
    const tree = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
    const disk = createMemoryDisk({ [`${tree}/package.json`]: '{}', [file]: '{ nope' });
    const { view } = await loadStoriesView(disk, createMemoryGit({ [tree]: { kind: 'detachedHead' } }), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(view.warnings.map((warning) => warning.text)).toEqual(['Detached HEAD in billing-api (101).', 'Could not read the Story colors.']);
    expect(view.warnings[1]?.outputLine.startsWith(`${file}: `)).toBe(true);
    expect(view.rows[0]?.iconColor).toBe('ticketree.storyBlue');
  });

  it('gives a Story the color it was given before, when the file of colors cannot be written', async () => {
    const files: Record<string, string> = { [`${ROOT}/z-tickets/ACME-1/`]: '' };
    const failing = (): DiskPort => ({ ...createMemoryDisk(files), writeText: () => Promise.reject(new Error('EIO')) });
    const first = await loadStoriesView(failing(), createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    files[`${ROOT}/z-tickets/ACME-0/`] = '';
    const second = await loadStoriesView(failing(), createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS, first.remembered);
    expect(second.view.rows.map((row) => [row.label, row.iconColor])).toEqual([
      ['0', 'ticketree.storyPurple'],
      ['1', 'ticketree.storyBlue'],
    ]);
    expect(second.view.warnings.map((warning) => warning.text)).toEqual(['Could not save the Story colors.']);
  });
});

const STORY = `${ROOT}/z-tickets/ACME-100`;
const treeOf = (subtask: string, repo: string): string => `${STORY}/${subtask}/${repo}`;
/** The rows of the Sub-tasks of a Story, by their kind: the rows of the links come before them. */
const subtaskRows = (view: StoriesView, story = 0): StoriesView['rows'] => (view.rows[story]?.children ?? []).filter((row) => row.kind.startsWith('subtask'));

describe('buildStoriesView, Sub-tasks, with the example data', () => {
  it('gives each Story what its button Sync this Story syncs, the whole key of the Story', async () => {
    expect((await exampleView()).rows.map((row) => [row.label, row.sync])).toEqual([
      ['100 Late fees on invoices', { kind: 'story', story: 'ACME-100' }],
      ['200 Invoice list filters', { kind: 'story', story: 'ACME-200' }],
      ['300 Export invoices to CSV', { kind: 'story', story: 'ACME-300' }],
      ['Other folders', undefined],
    ]);
  });

  it('gives the Sub-task with a worktree what its button Sync this repo syncs, and the one without a worktree nothing, because it has no such button', async () => {
    const rows = subtaskRows(await exampleView());
    expect(rows.map((row) => [row.label, row.sync])).toEqual([
      ['101 billing-api', { kind: 'subtask', subtask: 'ACME-101', repo: 'billing-api' }],
      ['102 web-app', undefined],
    ]);
    expect((await exampleView()).rows.slice(3).map((row) => row.sync)).toEqual([undefined]);
  });

  it('gives the Sub-task with a worktree the kind subtask and the one without a worktree the kind subtask.noWorktree, so that a button can be left out of the second', async () => {
    const kinds = subtaskRows(await exampleView()).map((row) => [row.label, row.kind]);
    expect(kinds).toEqual([
      ['101 billing-api', 'subtask'],
      ['102 web-app', 'subtask.noWorktree'],
    ]);
  });

  it('gives the Sub-task ACME-101 its label, highlight, icon, color, kind and the branch as its first child', async () => {
    const subtask = subtaskRows(await exampleView())[0];
    expect(subtask).toMatchObject({
      id: 'subtask:ACME-100/ACME-101',
      kind: 'subtask',
      label: '101 billing-api',
      highlights: [[0, 3]],
      description: '',
      icon: 'repo',
      iconColor: 'ticketree.storyBlue',
      initialState: 'expanded',
    });
    expect(subtask?.children[0]).toEqual(
      {
        id: 'branch:ACME-100/ACME-101',
        kind: 'branch',
        label: 'ACME-101-late-fee',
        highlights: [],
        description: '',
        icon: 'git-branch',
        iconColor: undefined,
        tooltip: undefined,
        initialState: 'none',
        children: [],
      },
    );
  });

  it('gives the Sub-task ACME-102, with a plan and no worktree, the repo of the plan, no worktree, a faded icon, and only the row Plan inside', async () => {
    const acme102 = subtaskRows(await exampleView())[1];
    expect(acme102).toMatchObject({
      label: '102 web-app',
      highlights: [[0, 3]],
      description: 'no worktree',
      icon: 'repo',
      iconColor: 'disabledForeground',
      initialState: 'collapsed',
    });
    expect(acme102?.children.map((row) => row.kind)).toEqual(['plan']);
  });

  it('gives the Sub-task the same tooltip rules as the Story, from its own issue file', async () => {
    expect(subtaskRows(await exampleView())[0]?.tooltip).toBe('ACME-101 [billing-api] Calculate late fees\nIn Progress, as of 2026-11-20');
  });

  it('opens the Story 100 and 200, which have worktrees, and closes the Story 300, which has none', async () => {
    const { rows } = await exampleView();
    expect(rows.slice(0, 3).map((row) => row.initialState)).toEqual(['expanded', 'expanded', 'collapsed']);
  });

  it('orders the Sub-tasks of each Story by number, and gives the Story the rows of its Sub-tasks', async () => {
    const view = await exampleView();
    expect(view.rows.slice(0, 3).map((story) => story.children.map((row) => row.label))).toEqual([
      ['Doc', 'Notes', '101 billing-api', '102 web-app'],
      ['Doc', 'Notes', '201 web-app', '202 shared-types'],
      ['Doc', '301'],
    ]);
  });

  it('has no warning with the example data', async () => {
    expect(await exampleView()).toMatchObject({ warnings: [], diagnostics: [] });
  });

  it('shows no row with the name of the state folder, in the Sub-tasks either', async () => {
    const view = await exampleView({}, { [`${STORY}/ACME-101/.ticketree/colors.json`]: '{}' });
    const labels = (rows: StoriesView['rows']): string[] => rows.flatMap((row) => [row.label, ...labels(row.children)]);
    expect(labels(view.rows)).not.toContain('.ticketree');
  });
});

describe('buildStoriesView, Sub-tasks, edge cases', () => {
  it('gives a Sub-task with no worktree and no plan the short key as label, and no worktree as description', async () => {
    const subtask = subtaskRows(await viewOf({ [`${STORY}/ACME-101/`]: '' }))[0];
    expect(subtask).toMatchObject({ label: '101', highlights: [[0, 3]], description: 'no worktree', iconColor: 'disabledForeground', initialState: 'none', children: [] });
  });

  it('gives a Sub-task with no issue file a tooltip with only the whole key', async () => {
    expect(subtaskRows(await viewOf({ [`${STORY}/ACME-101/`]: '' }))[0]?.tooltip).toBe('ACME-101');
  });

  it('orders the Sub-tasks by number', async () => {
    const view = await viewOf({ [`${STORY}/ACME-1001/`]: '', [`${STORY}/ACME-110/`]: '', [`${STORY}/ACME-102/`]: '' });
    expect(subtaskRows(view).map((row) => row.label)).toEqual(['102', '110', '1001']);
  });

  it('opens a Story that has a worktree in only one of its Sub-tasks', async () => {
    const tree = treeOf('ACME-102', 'web-app');
    const view = await viewOf({ [`${STORY}/ACME-101/`]: '', [`${tree}/package.json`]: '{}' }, {}, createMemoryGit({ [tree]: { kind: 'branch', name: 'main' } }));
    expect(view.rows[0]?.initialState).toBe('expanded');
  });

  it('closes a Story whose Sub-tasks have no worktree', async () => {
    expect((await viewOf({ [`${STORY}/ACME-101/`]: '', [`${STORY}/ACME-102/`]: '' })).rows[0]?.initialState).toBe('collapsed');
  });

  it('gives the branch row the name of the branch as it is', async () => {
    const tree = treeOf('ACME-101', 'billing-api');
    const view = await viewOf({ [`${tree}/x`]: '' }, {}, createMemoryGit({ [tree]: { kind: 'branch', name: 'feature/ACME-101_late fee' } }));
    expect(subtaskRows(view)[0]?.children.map((row) => row.label)).toEqual(['feature/ACME-101_late fee']);
  });

  it('does not show a Sub-task whose issue file has another Story as Parent', async () => {
    const view = await viewOf({ [`${STORY}/ACME-101/ticket.md`]: '**Parent:** ACME-200\n', [`${STORY}/ACME-102/ticket.md`]: '**Parent:** ACME-100\n' });
    expect(subtaskRows(view).map((row) => row.label)).toEqual(['102']);
  });

  it('gives the ids of the Sub-tasks and branches in a way that does not change between readings', async () => {
    const tree = treeOf('ACME-101', 'billing-api');
    const git = createMemoryGit({ [tree]: { kind: 'branch', name: 'main' } });
    const ids = (view: StoriesView): string[] => view.rows.flatMap((row) => [row.id, ...row.children.flatMap((child) => [child.id, ...child.children.map((leaf) => leaf.id)])]);
    const first = await viewOf({ [`${tree}/x`]: '' }, {}, git);
    expect(ids(first)).toEqual(ids(await viewOf({ [`${tree}/x`]: '' }, {}, git)));
    expect(new Set(ids(first)).size).toBe(ids(first).length);
  });
});

describe('buildStoriesView, the warnings about the branch', () => {
  const tree = treeOf('ACME-101', 'billing-api');
  const files = { [`${tree}/package.json`]: '{}' };

  async function withBranch(branch: BranchReading): Promise<StoriesView> {
    return viewOf(files, {}, createMemoryGit({ [tree]: branch }));
  }

  it('warns about detached HEAD, and puts the path of the worktree and detached HEAD in the output', async () => {
    const view = await withBranch({ kind: 'detachedHead' });
    expect(view.warnings).toEqual([{ text: 'Detached HEAD in billing-api (101).', button: 'Show output', outputLine: `${tree}: detached HEAD` }]);
  });

  it('warns that reading the branch failed, and puts the path of the worktree and the error of git in the output', async () => {
    const view = await withBranch({ kind: 'failed', detail: 'fatal: bad object HEAD' });
    expect(view.warnings).toEqual([
      { text: 'Reading the branch failed in billing-api (101).', button: 'Show output', outputLine: `${tree}: fatal: bad object HEAD` },
    ]);
  });

  it('gives a Sub-task with detached HEAD no branch row, but keeps its label, icon, color and opening as a Sub-task with a worktree', async () => {
    const subtask = subtaskRows(await withBranch({ kind: 'detachedHead' }))[0];
    expect(subtask).toMatchObject({ label: '101 billing-api', description: '', icon: 'repo', iconColor: 'ticketree.storyBlue', initialState: 'expanded', children: [] });
  });

  it('gives a Sub-task whose branch could not be read no branch row, and keeps it as a Sub-task with a worktree', async () => {
    const view = await withBranch({ kind: 'failed', detail: 'fatal: bad HEAD' });
    expect(subtaskRows(view)[0]).toMatchObject({ label: '101 billing-api', description: '', iconColor: 'ticketree.storyBlue', children: [] });
    expect(view.rows[0]?.initialState).toBe('expanded');
  });

  it('has no warning for a worktree on a branch', async () => {
    expect((await withBranch({ kind: 'branch', name: 'main' })).warnings).toEqual([]);
  });

  it('gives one warning for each worktree with a problem, in the order of the tree', async () => {
    const other = treeOf('ACME-102', 'web-app');
    const view = await viewOf(
      { ...files, [`${other}/package.json`]: '{}' },
      {},
      createMemoryGit({ [other]: { kind: 'failed', detail: 'boom' }, [tree]: { kind: 'detachedHead' } }),
    );
    expect(view.warnings.map((warning) => warning.text)).toEqual(['Detached HEAD in billing-api (101).', 'Reading the branch failed in web-app (102).']);
  });

  it('names the repo of the worktree in the warning, not the repo of the plan', async () => {
    const view = await viewOf({ ...files, [`${STORY}/ACME-101/tickets/01-first.md`]: '**Repo:** `web-app`\n' }, {}, createMemoryGit({ [tree]: { kind: 'detachedHead' } }));
    expect(view.warnings[0]?.text).toBe('Detached HEAD in billing-api (101).');
  });

  it('gives the lines about what could not be asked of git as diagnostics, and no warning', async () => {
    const git = createFailingGit('spawn git ENOENT');
    const view = await viewOf(files, {}, git);
    expect(view.warnings).toEqual([]);
    expect(view.diagnostics).toEqual([`${tree}: spawn git ENOENT`]);
    expect(subtaskRows(view)[0]).toMatchObject({ label: '101', description: 'no worktree' });
  });
});

describe('buildStoriesView, the indicators on the row of a Sub-task', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const webApp = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const sharedTypes = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;

  function read(changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>>): WorktreeStatus {
    return {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-101-late-fee' },
      defaultBranch: 'main',
      commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
      behindDefault: 0,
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

  /** The example Stories folder, built with the statuses that were read so far, by the path of the worktree. */
  async function withStatuses(statuses: [string, WorktreeStatus][]): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { statuses: withoutPreviews(statuses) });
  }

  it('gives the Sub-task the indicators as description, ↓3 ●2 for ACME-101', async () => {
    const view = await withStatuses([[billing, read({ behindDefault: 3, localChanges: changedFiles(2) })]]);
    expect(subtaskRows(view)[0]?.description).toBe('↓3 ●2');
  });

  it('gives a worktree that is level with everything an empty description, and no color', async () => {
    const row = subtaskRows(await withStatuses([[billing, read({})]]))[0];
    expect(row).toMatchObject({ description: '', labelColor: undefined });
  });

  it('colors the label of a Sub-task that is behind the default and of one that is behind its own remote branch', async () => {
    const view = await withStatuses([
      [billing, read({ behindDefault: 3, localChanges: changedFiles(2) })],
      [sharedTypes, read({ behindRemote: 4 })],
    ]);
    expect(subtaskRows(view, 0)[0]?.labelColor).toBe('list.warningForeground');
    expect(subtaskRows(view, 1)[1]?.labelColor).toBe('list.warningForeground');
  });

  it('leaves the label with no color for a Sub-task that only has ↑2 ●1', async () => {
    const view = await withStatuses([[webApp, read({ unpushed: 2, localChanges: changedFiles(1) })]]);
    expect(subtaskRows(view, 1)[0]).toMatchObject({ description: '↑2 ●1', labelColor: undefined });
  });

  it('puts the indicators, one for each line, after the line of the status in the tooltip, 3 commits behind main first and 2 files with local changes next, and the line of why the Update does not apply last', async () => {
    const view = await withStatuses([[billing, read({ behindDefault: 3, localChanges: changedFiles(2) })]]);
    expect(subtaskRows(view)[0]?.tooltip?.split('\n')).toEqual([
      'ACME-101 [billing-api] Calculate late fees',
      'In Progress, as of 2026-11-20',
      '3 commits behind main',
      '2 files with local changes',
      'Update unavailable: local changes',
    ]);
  });

  it('puts the indicators right after the key and title when the issue file has no status', async () => {
    const files = { [`${ROOT}/z-tickets/ACME-100/ticket.md`]: 'Key: ACME-100\nType: Story\n', [`${ROOT}/z-tickets/ACME-100/ACME-101/billing-api/x`]: '' };
    const git = createMemoryGit({ [billing]: { kind: 'branch', name: 'ACME-101-late-fee' } });
    const { identity } = await loadStoriesView(createMemoryDisk(files), git, ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { statuses: withoutPreviews([[billing, read({ localChanges: changedFiles(1) })]]) });
    expect(subtaskRows(view)[0]?.tooltip?.split('\n')).toEqual(['ACME-101', '1 file with local changes']);
  });

  it('gives the Sub-task with no status read yet the row as it was: empty description, no color and the tooltip of the issue file only', async () => {
    const row = subtaskRows(await withStatuses([]))[0];
    expect(row).toMatchObject({ description: '', labelColor: undefined, tooltip: 'ACME-101 [billing-api] Calculate late fees\nIn Progress, as of 2026-11-20' });
  });

  it('gives the Sub-task whose reading failed the row as it was', async () => {
    const row = subtaskRows(await withStatuses([[billing, { kind: 'failed', detail: 'fatal: broken' }]]))[0];
    expect(row).toMatchObject({ description: '', labelColor: undefined, tooltip: 'ACME-101 [billing-api] Calculate late fees\nIn Progress, as of 2026-11-20' });
  });

  it('gives a Sub-task with no worktree no indicators, whatever the statuses say', async () => {
    const view = await withStatuses([[`${ROOT}/z-tickets/ACME-100/ACME-102/web-app`, read({ behindDefault: 9 })]]);
    expect(subtaskRows(view)[1]).toMatchObject({ description: 'no worktree', labelColor: undefined });
  });
});

describe('buildStoriesView, the Sub-tasks of a repo with no access', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const webApp = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const lost = { folder: `${ROOT}/legacy-reports`, detail: "fatal: 'x' does not appear to be a git repository", output: "fatal: 'x' does not appear to be a git repository\nfatal: more" };

  function read(changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>> = {}): WorktreeStatus {
    return {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-101-late-fee' },
      defaultBranch: 'main',
      commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
      behindDefault: 0,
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

  async function withNoAccess(statuses: [string, WorktreeStatus][], noAccess: [string, typeof lost][]): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { statuses: withoutPreviews(statuses), noAccess: new Map(noAccess) });
  }

  it('puts no access last in the description of the Sub-tasks of the repo, in the color of error, and the first line of the error last in the tooltip', async () => {
    const view = await withNoAccess([[billing, read({ behindDefault: 3 })]], [['billing-api', lost]]);
    expect(subtaskRows(view)[0]).toMatchObject({ description: '↓3 no access', labelColor: 'list.errorForeground' });
    expect(subtaskRows(view)[0]?.tooltip?.split('\n')).toEqual([
      'ACME-101 [billing-api] Calculate late fees',
      'In Progress, as of 2026-11-20',
      '3 commits behind main',
      lost.detail,
    ]);
  });

  it('leaves the Sub-tasks of the other repos as they are', async () => {
    const view = await withNoAccess([[billing, read()], [webApp, read({ behindDefault: 1 })]], [['billing-api', lost]]);
    expect(subtaskRows(view, 1)[0]).toMatchObject({ description: '↓1', labelColor: 'list.warningForeground' });
  });

  it('gives the Sub-task whose reading failed no indicators, and no color, even for a repo with no access', async () => {
    const view = await withNoAccess([[billing, { kind: 'failed', detail: 'fatal: broken' }]], [['billing-api', lost]]);
    expect(subtaskRows(view)[0]).toMatchObject({ description: '', labelColor: undefined });
  });

  it('gives the Sub-task with no status read yet no indicators, even for a repo with no access', async () => {
    const view = await withNoAccess([], [['billing-api', lost]]);
    expect(subtaskRows(view)[0]).toMatchObject({ description: '', labelColor: undefined });
  });

  it('does not change a Sub-task with no worktree, even for a repo with no access', async () => {
    const view = await withNoAccess([], [['web-app', lost]]);
    expect(subtaskRows(view)[1]).toMatchObject({ description: 'no worktree', labelColor: undefined });
  });
});

describe('buildStoriesView, the changed files under a Sub-task', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;

  function read(localChanges: ChangedFile[]): WorktreeStatus {
    return {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-101-late-fee' },
      defaultBranch: 'main',
      commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
      behindDefault: 0,
      behindRemote: 0,
      unpushed: 0,
      localOnly: false,
      localChanges,
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
  }

  const file = (path: string, code = ' M', oldPath?: string): ChangedFile => ({ path, oldPath, code });

  async function viewWith(status: WorktreeStatus | undefined): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { statuses: withoutPreviews(status ? [[billing, status]] : []) });
  }

  async function subtask101(status: WorktreeStatus | undefined): Promise<Row> {
    const row = subtaskRows(await viewWith(status))[0];
    if (!row) throw new Error('no row for 101');
    return row;
  }

  const changedRows = (row: Row): Row[] => row.children.filter((child) => child.kind === 'changedFile');

  it('gives the Sub-task one row for each changed file, after the branch, with the path relative to the repo as label', async () => {
    const row = await subtask101(read([file('src/late-fee.test.ts', 'A '), file('src/late-fee.ts', 'M ')]));
    expect(row.children.map((child) => [child.kind, child.label])).toEqual([
      ['branch', 'ACME-101-late-fee'],
      ['plan', 'Plan'],
      ['changedFile', 'src/late-fee.test.ts'],
      ['changedFile', 'src/late-fee.ts'],
    ]);
  });

  it('gives a changed file the file icon, no description, no tooltip, no arrow and no color', async () => {
    const [first] = changedRows(await subtask101(read([file('src/late-fee.ts', 'M ')])));
    expect(first).toEqual({
      id: 'changedFile:ACME-100/ACME-101/src/late-fee.ts',
      kind: 'changedFile',
      label: 'src/late-fee.ts',
      highlights: [],
      description: '',
      icon: 'file',
      iconColor: undefined,
      labelColor: undefined,
      file: `${billing}/src/late-fee.ts`,
      diff: {
        worktree: billing,
        left: { kind: 'lastCommit', path: 'src/late-fee.ts' },
        path: 'src/late-fee.ts',
        right: { kind: 'disk', path: `${billing}/src/late-fee.ts` },
        title: 'late-fee.ts · 101 (last commit ↔ disk)',
        repo: 'billing-api',
        shortKey: '101',
      },
      tooltip: undefined,
      initialState: 'none',
      children: [],
    });
  });

  it('gives a new changed file a diff with nothing on the left, staged or not', async () => {
    const rows = changedRows(await subtask101(read([file('src/late-fee.test.ts', 'A '), file('src/untracked.ts', '??')])));
    expect(rows.map((row) => [row.label, row.diff?.left])).toEqual([
      ['src/late-fee.test.ts', { kind: 'empty' }],
      ['src/untracked.ts', { kind: 'empty' }],
    ]);
  });

  it('gives a deleted file a diff with the last commit on the left and nothing on the right, and a renamed one the old path on the left and the new on the right', async () => {
    const rows = changedRows(await subtask101(read([file('src/old.ts', ' D'), file('src/new-name.ts', 'R ', 'src/old-name.ts')])));
    expect(rows.map((row) => [row.label, row.diff?.left, row.diff?.right])).toEqual([
      ['src/new-name.ts', { kind: 'lastCommit', path: 'src/old-name.ts' }, { kind: 'disk', path: `${billing}/src/new-name.ts` }],
      ['src/old.ts', { kind: 'lastCommit', path: 'src/old.ts' }, { kind: 'empty' }],
    ]);
  });

  it('gives a conflicted file no diff yet', async () => {
    const rows = changedRows(await subtask101(read([file('src/late-fee.ts', 'UU')])));
    expect(rows.map((row) => row.diff)).toEqual([undefined]);
  });

  it('gives no other kind of row a diff', async () => {
    const row = await subtask101(read([file('src/late-fee.ts', 'M ')]));
    expect([row.diff, ...row.children.filter((child) => child.kind !== 'changedFile').map((child) => child.diff)]).toEqual([undefined, undefined, undefined]);
  });

  it('puts the changed files in the order of the Explorer on the whole path, README.md before src/ and alpha.ts before Zeta.ts', async () => {
    const row = await subtask101(read([file('src/late-fee.ts'), file('Zeta.ts'), file('src/late-fee.test.ts'), file('alpha.ts'), file('README.md'), file('src/a/deep.ts')]));
    expect(changedRows(row).map((child) => child.label)).toEqual(['alpha.ts', 'README.md', 'src/a/deep.ts', 'src/late-fee.test.ts', 'src/late-fee.ts', 'Zeta.ts']);
  });

  it('gives a deleted file the path it had, which points to the file in the worktree', async () => {
    const [deleted] = changedRows(await subtask101(read([file('src/old.ts', ' D')])));
    expect(deleted).toMatchObject({ label: 'src/old.ts', file: `${billing}/src/old.ts` });
  });

  it('gives a renamed file that was staged one row, with the new name', async () => {
    const rows = changedRows(await subtask101(read([file('src/new-name.ts', 'R ', 'src/old-name.ts')])));
    expect(rows.map((child) => [child.label, child.file])).toEqual([['src/new-name.ts', `${billing}/src/new-name.ts`]]);
  });

  it('gives a rename that was not staged two rows, the new file and the deleted one', async () => {
    const rows = changedRows(await subtask101(read([file('b.ts', '??'), file('a.ts', ' D')])));
    expect(rows.map((child) => child.label)).toEqual(['a.ts', 'b.ts']);
  });

  it('keeps the id of a changed file the same between readings, so that VS Code keeps what the user opened', async () => {
    const idOf = (row: Row): string | undefined => changedRows(row).find((child) => child.label === 'src/late-fee.ts')?.id;
    const before = idOf(await subtask101(read([file('src/late-fee.ts', 'M ')])));
    const after = idOf(await subtask101(read([file('README.md'), file('src/late-fee.ts', ' M')])));
    expect([before, after]).toEqual(['changedFile:ACME-100/ACME-101/src/late-fee.ts', 'changedFile:ACME-100/ACME-101/src/late-fee.ts']);
  });

  it('gives a Sub-task with no change no changed file row, only the branch and the plan', async () => {
    expect((await subtask101(read([]))).children.map((child) => child.kind)).toEqual(['branch', 'plan']);
  });

  it('gives a Sub-task with no status read yet no changed file row', async () => {
    expect((await subtask101(undefined)).children.map((child) => child.kind)).toEqual(['branch', 'plan']);
  });

  it('gives a Sub-task whose reading failed no changed file row and no ●', async () => {
    const row = await subtask101({ kind: 'failed', detail: 'fatal: broken' });
    expect([row.children.map((child) => child.kind), row.description]).toEqual([['branch', 'plan'], '']);
  });

  it('gives a Sub-task as many changed file rows as the number after ● on the same row', async () => {
    for (const count of [1, 2, 7]) {
      const row = await subtask101(read(changedFiles(count)));
      expect([changedRows(row).length, row.description]).toEqual([count, `●${count}`]);
    }
  });

  describe('during a merge in progress', () => {
    const merging = (localChanges: ChangedFile[]): WorktreeStatus => ({ ...read(localChanges), merging: true }) as WorktreeStatus;
    const brought = file('docs/CHANGELOG.md', 'A ');

    it('gives the Sub-task only the files still in conflict, and not those the merge brought', async () => {
      const row = await subtask101(merging([brought, file('src/late-fee.ts', 'UU'), file('src/invoice.ts', 'M '), file('src/a-first.ts', 'AA')]));
      expect(row.children.map((child) => [child.kind, child.label])).toEqual([
        ['branch', 'ACME-101-late-fee'],
        ['plan', 'Plan'],
        ['changedFile.conflicted', 'src/a-first.ts'],
        ['changedFile.conflicted', 'src/late-fee.ts'],
      ]);
    });

    it('gives a file in conflict a row that opens the file in the editor on a click, as a single click in the Explorer does, with no diff and so no button', async () => {
      const [conflicted] = (await subtask101(merging([brought, file('src/late-fee.ts', 'UU')]))).children.filter((child) => child.kind === 'changedFile.conflicted');
      expect(conflicted).toMatchObject({
        id: 'changedFile:ACME-100/ACME-101/src/late-fee.ts',
        label: 'src/late-fee.ts',
        description: '',
        icon: 'file',
        file: `${billing}/src/late-fee.ts`,
        diff: undefined,
        fileClick: { file: `${billing}/src/late-fee.ts`, column: 'active', preview: true },
        tooltip: undefined,
        children: [],
      });
    });

    it('gives the Sub-task no file once every file in conflict is staged', async () => {
      const row = await subtask101(merging([brought, file('src/late-fee.ts', 'M ')]));
      expect([row.children.map((child) => child.kind), row.description]).toEqual([['branch', 'plan'], 'merging · ready to finish']);
    });

    it('keeps a file saved with no markers and not staged among the files in conflict', async () => {
      const row = await subtask101(merging([brought, file('src/late-fee.ts', 'UU'), file('src/invoice.ts', 'M ')]));
      expect(row.children.filter((child) => child.kind === 'changedFile.conflicted').map((child) => child.label)).toEqual(['src/late-fee.ts']);
    });

    it('gives back the changed files as they were once the merge is over', async () => {
      const row = await subtask101(read([file('src/late-fee.ts', 'M ')]));
      expect(row.children.map((child) => child.kind)).toEqual(['branch', 'plan', 'changedFile']);
    });
  });
});

describe('buildStoriesView, the preview of a conflict', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const webApp = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const behind = (behindDefault: number, unpushed: number): WorktreeStatus => ({
    kind: 'read',
    branch: { kind: 'branch', name: 'ACME-201-invoice-filters' },
    defaultBranch: 'main',
    commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
    defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
    behindDefault,
    behindRemote: 0,
    unpushed,
    localOnly: false,
    localChanges: [],
    shallow: false,
    merging: false,
    huskyCommitted: false,
    huskyGenerated: false,
    hooksPath: undefined,
    lockfiles: [],
    dependenciesCommitted: false,
  });
  const conflict: ConflictPreview = { kind: 'conflict', files: ['src/invoices/filters.tsx', 'src/invoices/list.tsx'] };

  async function withStates(states: [string, WorktreeState][]): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { statuses: new Map(states) });
  }

  it('gives the Sub-task with a conflict ↓5 · conflict in 2 files ↑2, the color of error, and the two paths below the line of the tooltip', async () => {
    const view = await withStates([[webApp, { status: behind(5, 2), preview: conflict }]]);
    expect(subtaskRows(view, 1)[0]).toMatchObject({ description: '↓5 · conflict in 2 files ↑2', labelColor: 'list.errorForeground' });
    // The first line of the tooltip is the key and the title of the issue; the lines of the indicators come after it.
    expect(subtaskRows(view, 1)[0]?.tooltip?.split('\n').slice(1).filter((line) => !/^\d{4}-|^[A-Z][a-z]+(?: [A-Z][a-z]+)*, as of/.test(line))).toEqual([
      '5 commits behind main, conflict in 2 files:',
      'src/invoices/filters.tsx',
      'src/invoices/list.tsx',
      '2 commits not pushed',
    ]);
  });

  it('gives the Sub-task with nothing in conflict ↓3 · no conflicts, in the color of attention', async () => {
    const view = await withStates([[billing, { status: behind(3, 1), preview: { kind: 'clean' } }]]);
    expect(subtaskRows(view)[0]).toMatchObject({ description: '↓3 · no conflicts ↑1', labelColor: 'list.warningForeground' });
  });

  it('gives the Sub-task with no preview ↓5 ↑2, in the color of attention', async () => {
    const view = await withStates([[webApp, { status: behind(5, 2), preview: undefined }]]);
    expect(subtaskRows(view, 1)[0]).toMatchObject({ description: '↓5 ↑2', labelColor: 'list.warningForeground' });
  });
});

describe('buildStoriesView, the Pull on the row of a Sub-task', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const sharedTypes = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;
  const lost = { folder: `${ROOT}/shared-types`, detail: "fatal: 'x' does not appear to be a git repository", output: "fatal: 'x' does not appear to be a git repository" };

  function read(changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>> = {}): WorktreeStatus {
    return {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-202-filter-types' },
      defaultBranch: 'main',
      commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 0,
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

  async function withWorktrees(given: { statuses?: [string, WorktreeStatus][]; noAccess?: [string, typeof lost][]; pulling?: string[] }): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      ...(given.statuses && { statuses: withoutPreviews(given.statuses) }),
      ...(given.noAccess && { noAccess: new Map(given.noAccess) }),
      ...(given.pulling && { running: new Map(given.pulling.map((key) => [key, 'pull'] as const)) }),
    });
  }

  const row202 = (view: StoriesView): Row | undefined => subtaskRows(view, 1)[1];

  it('gives the Sub-task that is behind its own remote branch the kind subtask.behindRemote and what the Pull takes: the folder of the worktree, the repo and the short key', async () => {
    const row = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 4 })]] }));
    expect(row).toMatchObject({ kind: 'subtask.behindRemote', description: '⇣4 from remote' });
    expect(row?.pull).toEqual({ worktree: sharedTypes, repo: 'shared-types', shortKey: '202' });
  });

  it('gives no Pull to a Sub-task with a merge in progress, even behind its own remote branch, and keeps its no access', async () => {
    const conflicted = { path: 'src/filters.ts', oldPath: undefined, code: 'UU' };
    const row = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 4, merging: true, localChanges: [conflicted] })]], noAccess: [['shared-types', lost]] }));
    expect([row?.kind, row?.pull, row?.description]).toEqual(['subtask', undefined, 'merging · conflict in 1 file no access']);
  });

  it('keeps the button of a Sub-task that is behind and also has commits not pushed, local changes or no access', async () => {
    const diverged = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 4, unpushed: 1 })]] }));
    expect([diverged?.kind, diverged?.description]).toEqual(['subtask.behindRemote', '⇣4 from remote ↑1']);
    const changed = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 4, localChanges: changedFiles(1) })]] }));
    expect([changed?.kind, changed?.description]).toEqual(['subtask.behindRemote', '⇣4 from remote ●1']);
    const lonely = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 4 })]], noAccess: [['shared-types', lost]] }));
    expect([lonely?.kind, lonely?.description]).toEqual(['subtask.behindRemote', '⇣4 from remote no access']);
    expect(lonely?.pull?.worktree).toBe(sharedTypes);
  });

  const failed: WorktreeStatus = { kind: 'failed', detail: 'fatal: broken' };

  it.each([
    ['level with its own remote branch', read({ behindRemote: 0 })],
    ['behind the default only', read({ behindDefault: 3 })],
    ['a detached HEAD', read({ behindRemote: 4, branch: { kind: 'detachedHead' } })],
    ['a reading that failed', failed],
  ])('keeps the kind subtask and gives the Pull nothing to take for a worktree that is %s', async (_name, status) => {
    const row = row202(await withWorktrees({ statuses: [[sharedTypes, status]] }));
    expect(row).toMatchObject({ kind: 'subtask', pull: undefined });
  });

  it('gives the Pull nothing to take for a worktree of a shallow clone, which is a subtask.shallow row', async () => {
    const row = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 4, shallow: true })]] }));
    expect(row).toMatchObject({ kind: 'subtask.shallow', pull: undefined });
  });

  it('keeps the kind subtask for a worktree that was not read yet', async () => {
    expect(row202(await withWorktrees({}))).toMatchObject({ kind: 'subtask', pull: undefined });
  });

  it('keeps the kind subtask.noWorktree for a Sub-task with no worktree, whatever the statuses say', async () => {
    const view = await withWorktrees({ statuses: [[`${ROOT}/z-tickets/ACME-100/ACME-102/web-app`, read({ behindRemote: 4 })]] });
    expect(subtaskRows(view)[1]).toMatchObject({ kind: 'subtask.noWorktree', pull: undefined });
  });

  it('takes the Pull to no row but the Sub-task that has it: the Story, the branch and the changed files have none', async () => {
    const view = await withWorktrees({ statuses: [[billing, read({ behindRemote: 2, localChanges: changedFiles(1) })]] });
    const walk = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...walk(row.children)]);
    expect(walk(view.rows).filter((row) => row.pull !== undefined).map((row) => row.label)).toEqual(['101 billing-api']);
  });

  describe('while its Pull is running', () => {
    it('gives the row of ACME-202 the icon loading~spin, the description pulling… and the kind with no buttons, and keeps its label, color, tooltip and children from the reading', async () => {
      const status = read({ behindRemote: 4, localChanges: changedFiles(1) });
      const before = row202(await withWorktrees({ statuses: [[sharedTypes, status]] }));
      const running = row202(await withWorktrees({ statuses: [[sharedTypes, status]], pulling: [sharedTypes] }));
      expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'pulling…' });
      expect(running).toMatchObject({ label: before?.label, highlights: before?.highlights, labelColor: before?.labelColor, iconColor: before?.iconColor, tooltip: before?.tooltip, initialState: before?.initialState, id: before?.id });
      expect(running?.children).toEqual(before?.children);
    });

    it('takes the Pull away from the row, so that only the kind subtask.behindRemote has it', async () => {
      const running = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 4 })]], pulling: [sharedTypes] }));
      expect(running?.pull).toBeUndefined();
    });

    it('keeps the row in pulling… when the reading no longer has the ⇣, so that it leaves the state only when the Sub-task leaves the set', async () => {
      const running = row202(await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 0 })]], pulling: [sharedTypes] }));
      expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'pulling…', labelColor: undefined });
    });

    it('keeps the row in pulling… when its worktree was not read yet or its reading failed', async () => {
      expect(row202(await withWorktrees({ pulling: [sharedTypes] }))).toMatchObject({ kind: 'subtask.running', description: 'pulling…' });
      expect(row202(await withWorktrees({ statuses: [[sharedTypes, failed]], pulling: [sharedTypes] }))).toMatchObject({ kind: 'subtask.running', description: 'pulling…' });
    });

    it('goes back to the icon repo and to the reading when the Sub-task is not in the set', async () => {
      const view = await withWorktrees({ statuses: [[sharedTypes, read({ behindRemote: 0 })]] });
      expect(row202(view)).toMatchObject({ kind: 'subtask', icon: 'repo', description: '' });
    });

    it('changes no other Sub-task: only the one in the set is in pulling…', async () => {
      const view = await withWorktrees({ statuses: [[billing, read({ behindDefault: 3 })]], pulling: [sharedTypes] });
      expect(subtaskRows(view)[0]).toMatchObject({ kind: 'subtask', icon: 'repo', description: '↓3' });
      expect(subtaskRows(view, 1)[0]).toMatchObject({ kind: 'subtask', icon: 'repo' });
    });

    it('takes a Sub-task with no worktree for what it is, even with a Pull in the set for a worktree in its folder', async () => {
      const view = await withWorktrees({ pulling: [`${ROOT}/z-tickets/ACME-100/ACME-102/web-app`] });
      expect(subtaskRows(view)[1]).toMatchObject({ kind: 'subtask.noWorktree', icon: 'repo', description: 'no worktree' });
    });

    it('asks no git: loadStoriesView takes the Sub-tasks with the Pull running like the repos with no access', async () => {
      const { view } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map(), { running: new Map([[sharedTypes, 'pull']]) });
      expect(row202(view)).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'pulling…' });
    });
  });
});

describe('buildStoriesView, the Install on the row of a Sub-task', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const lost = { folder: `${ROOT}/billing-api`, detail: "fatal: 'x' does not appear to be a git repository", output: "fatal: 'x' does not appear to be a git repository" };

  /** A worktree of billing-api level with everything, whose hooks of Husky are missing: the repo has them, and the worktree has no generated folder. */
  function read(changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>> = {}): WorktreeStatus {
    return {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-101-late-fee' },
      defaultBranch: 'main',
      commit: '1a0e5b7c3d9f4a8e6b2c0d1f7a3e9b5c8d4f2a60',
      defaultCommit: '9c1d3e5f7a2b4c6d8e0f1a3b5c7d9e1f2a4b6c80',
      behindDefault: 0,
      behindRemote: 0,
      unpushed: 0,
      localOnly: false,
      localChanges: [],
      shallow: false,
      merging: false,
      huskyCommitted: true,
      huskyGenerated: false,
      hooksPath: '.husky/_',
      lockfiles: ['yarn.lock'],
      dependenciesCommitted: false,
      ...changes,
    };
  }

  async function withWorktrees(given: { status?: WorktreeStatus; noAccess?: boolean; running?: 'pull' | 'install'; installCommands?: unknown }): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      installCommands: given.installCommands,
      ...(given.status && { statuses: withoutPreviews([[billing, given.status]]) }),
      ...(given.noAccess && { noAccess: new Map([['billing-api', lost]]) }),
      ...(given.running && { running: new Map([[billing, given.running]]) }),
    });
  }

  const row101 = async (given: Parameters<typeof withWorktrees>[0]): Promise<Row | undefined> => subtaskRows(await withWorktrees(given))[0];

  it('gives the row of ACME-101 with hooks missing what the Install takes: the folder of the worktree, the repo, the short key and the command of yarn.lock', async () => {
    const row = await row101({ status: read() });
    expect(row).toMatchObject({ kind: 'subtask', description: 'hooks missing', labelColor: 'list.warningForeground' });
    expect(row?.install).toEqual({ worktree: billing, repo: 'billing-api', shortKey: '101', command: 'yarn install --frozen-lockfile' });
  });

  it.each<[string, string[], string]>([
    ['web-app, with package-lock.json', ['package-lock.json'], 'npm ci'],
    ['shared-types, with pnpm-lock.yaml', ['pnpm-lock.yaml'], 'pnpm install --frozen-lockfile'],
  ])('takes the command of the lockfile of the reading, as in %s', async (_name, lockfiles, command) => {
    expect((await row101({ status: read({ lockfiles }) }))?.install?.command).toBe(command);
  });

  it('takes the command of ticketree.installCommands for the repo, over the one of the lockfile', async () => {
    const row = await row101({ status: read(), installCommands: { 'billing-api': 'yarn install --frozen-lockfile && yarn build' } });
    expect(row?.install?.command).toBe('yarn install --frozen-lockfile && yarn build');
  });

  it('keeps the Install together with the Pull, on a row behind its remote branch, and with the Unshallow, on a row of a shallow clone', async () => {
    const behind = await row101({ status: read({ behindRemote: 4 }) });
    expect([behind?.kind, behind?.description, behind?.pull?.worktree, behind?.install?.worktree]).toEqual(['subtask.behindRemote', '⇣4 from remote hooks missing', billing, billing]);
    const shallow = await row101({ status: read({ shallow: true }) });
    expect([shallow?.kind, shallow?.description, shallow?.unshallow, shallow?.install?.worktree]).toEqual(['subtask.shallow', 'shallow hooks missing', 'billing-api', billing]);
  });

  it('keeps the Install on a row with no access to its repo', async () => {
    expect((await row101({ status: read(), noAccess: true }))?.install?.worktree).toBe(billing);
  });

  it.each<[string, WorktreeStatus]>([
    ['whose hooks are installed', read({ huskyGenerated: true })],
    ['of a repo with no hooks of Husky', read({ huskyCommitted: false })],
    ['whose reading failed', { kind: 'failed', detail: 'fatal: broken' }],
  ])('gives the Install nothing to take on the row of a worktree %s, and adds no line to its tooltip', async (_name, status) => {
    const row = await row101({ status });
    expect(row?.install).toBeUndefined();
    expect(row?.tooltip).not.toContain('Install unavailable');
  });

  it('gives the Install nothing to take on a worktree that was not read yet, nor on a Sub-task with no worktree', async () => {
    const view = await withWorktrees({});
    expect(subtaskRows(view)[0]?.install).toBeUndefined();
    expect(subtaskRows(view)[1]).toMatchObject({ kind: 'subtask.noWorktree', install: undefined });
  });

  describe('in a repo with hooks and no install command', () => {
    it('gives the Install nothing to take, and the tooltip says why, under the line of the indicator', async () => {
      const row = await row101({ status: read({ lockfiles: [] }) });
      expect(row).toMatchObject({ kind: 'subtask', description: 'hooks missing', install: undefined });
      expect(row?.tooltip?.split('\n')).toEqual([
        'ACME-101 [billing-api] Calculate late fees',
        'In Progress, as of 2026-11-20',
        'Commit hooks are not installed in this worktree',
        'Install unavailable: no install command for billing-api',
      ]);
    });

    it('says the same when the command of ticketree.installCommands for the repo is empty, with a lockfile', async () => {
      const row = await row101({ status: read(), installCommands: { 'billing-api': '  ' } });
      expect(row).toMatchObject({ kind: 'subtask', description: 'hooks missing', install: undefined });
      expect(row?.tooltip?.split('\n').slice(-2)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: no install command for billing-api']);
    });

    it('says the dependencies are committed, in a repo with node_modules in the last commit, even with a command in ticketree.installCommands', async () => {
      const row = await row101({ status: read({ dependenciesCommitted: true }), installCommands: { 'billing-api': 'make deps' } });
      expect(row).toMatchObject({ kind: 'subtask', description: 'hooks missing', install: undefined });
      expect(row?.tooltip?.split('\n').slice(-2)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: dependencies are committed']);
    });

    it('puts the line of why between the line of the indicator and the line of no access', async () => {
      const row = await row101({ status: read({ lockfiles: [] }), noAccess: true });
      expect(row?.tooltip?.split('\n').slice(-3)).toEqual(['Commit hooks are not installed in this worktree', 'Install unavailable: no install command for billing-api', lost.detail]);
    });
  });

  describe('while its install runs', () => {
    it('gives the row of ACME-101 the icon loading~spin, the description installing…, the kind with no buttons and nothing for the Install to take, and keeps its label, color, tooltip and children', async () => {
      const before = await row101({ status: read() });
      const running = await row101({ status: read(), running: 'install' });
      expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'installing…', install: undefined, pull: undefined });
      expect(running).toMatchObject({ label: before?.label, labelColor: before?.labelColor, tooltip: before?.tooltip, id: before?.id });
      expect(running?.children).toEqual(before?.children);
    });

    it('keeps the row in installing… when the reading no longer has hooks missing', async () => {
      expect(await row101({ status: read({ huskyGenerated: true }), running: 'install' })).toMatchObject({ kind: 'subtask.running', description: 'installing…' });
    });

    it('gives the Install nothing to take while the Pull runs either', async () => {
      expect(await row101({ status: read({ behindRemote: 4 }), running: 'pull' })).toMatchObject({ kind: 'subtask.running', description: 'pulling…', install: undefined });
    });
  });
});

describe('buildStoriesView, the Undo update on the row of a Sub-task', () => {
  const billingApi = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const example = EXAMPLE_WORKTREES.find(({ path }) => path.endsWith('/ACME-101/billing-api'))?.status as Extract<WorktreeStatus, { kind: 'read' }>;
  /** ACME-101 committed and updated: on the commit of the merge, level with main, with the merge not pushed. */
  const updated: Extract<WorktreeStatus, { kind: 'read' }> = { ...example, commit: '9c3e5a7b1d2f4a6c8e0b2d4f6a8c0e2b4d6f8a10', behindDefault: 0, unpushed: 2, localChanges: [] };
  const point: UpdatePoint = { branch: 'ACME-101-late-fee', before: example.commit, merge: updated.commit };

  async function row101(given: { status: WorktreeStatus; point?: UpdatePoint; running?: RunningAction }): Promise<Row | undefined> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      statuses: withoutPreviews([[billingApi, given.status]]),
      ...(given.point && { updatePoints: new Map([[billingApi, given.point]]) }),
      ...(given.running && { running: new Map([[billingApi, given.running]]) }),
    });
    return subtaskRows(view, 0)[0];
  }

  it('gives the row of ACME-101 updated what the Undo update takes: the folder of the worktree, the repo, the short key and that it is the primary', async () => {
    const row = await row101({ status: updated, point });
    expect([row?.kind, row?.description]).toEqual(['subtask', '↑2']);
    expect(row?.undoUpdate).toEqual({ worktree: billingApi, repo: 'billing-api', shortKey: '101', extra: false });
  });

  it('gives the Undo update nothing to take with no Update point, with the branch pushed, or while an action runs on the row', async () => {
    expect((await row101({ status: updated }))?.undoUpdate).toBeUndefined();
    expect((await row101({ status: { ...updated, unpushed: 0 }, point }))?.undoUpdate).toBeUndefined();
    expect(await row101({ status: updated, point, running: 'update' })).toMatchObject({ kind: 'subtask.running', undoUpdate: undefined });
  });
});

describe('buildStoriesView, the Abort update on the row of a Sub-task', () => {
  const webApp = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const example = EXAMPLE_WORKTREES.find(({ path }) => path.endsWith('/ACME-201/web-app'))?.status as Extract<WorktreeStatus, { kind: 'read' }>;
  const inConflict = mergingInConflict(example);
  const readyToFinish: WorktreeStatus = { ...inConflict, localChanges: inConflict.localChanges.map((change) => ({ ...change, code: 'M ' })) };

  async function row201(given: { status?: WorktreeStatus; running?: RunningAction; unshallowing?: boolean }): Promise<Row | undefined> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      ...(given.status && { statuses: withoutPreviews([[webApp, given.status]]) }),
      ...(given.running && { running: new Map([[webApp, given.running]]) }),
      ...(given.unshallowing && { unshallowing: new Set(['web-app']) }),
    });
    return subtaskRows(view, 1)[0];
  }

  it('gives the row of ACME-201 in conflict what the Abort update takes: the folder of the worktree, the repo, the short key and that it is the primary; and no Pull and no Finish update', async () => {
    const row = await row201({ status: inConflict });
    expect(row).toMatchObject({ kind: 'subtask', description: 'merging · conflict in 2 files ↑2', pull: undefined, finishUpdate: undefined });
    expect(row?.abortUpdate).toEqual({ worktree: webApp, repo: 'web-app', shortKey: '201', extra: false });
  });

  it('gives the Abort update and the Finish update to the row of ACME-201 ready to finish, with the same worktree', async () => {
    const row = await row201({ status: readyToFinish });
    expect([row?.description, row?.abortUpdate?.worktree]).toEqual(['merging · ready to finish ↑2', webApp]);
    expect(row?.finishUpdate).toEqual({ worktree: webApp, repo: 'web-app', shortKey: '201', extra: false });
  });

  it('gives the Finish update nothing to take with one of the two files still in conflict, or while an action runs on the row', async () => {
    const one: WorktreeStatus = { ...inConflict, localChanges: inConflict.localChanges.map((change) => (change.path.endsWith('list.tsx') ? { ...change, code: 'M ' } : change)) };
    expect(await row201({ status: one })).toMatchObject({ description: 'merging · conflict in 1 file ↑2', finishUpdate: undefined });
    expect(await row201({ status: readyToFinish, running: 'update' })).toMatchObject({ kind: 'subtask.running', finishUpdate: undefined });
    expect(await row201({ status: readyToFinish, unshallowing: true })).toMatchObject({ kind: 'subtask.running', finishUpdate: undefined });
  });

  it('gives the Abort update to a merge in progress behind its own remote branch, which has no Pull', async () => {
    const row = await row201({ status: { ...inConflict, behindRemote: 4 } });
    expect([row?.kind, row?.pull, row?.abortUpdate?.worktree]).toEqual(['subtask', undefined, webApp]);
  });

  it('keeps the Unshallow with the Abort update on a merge in progress in a shallow clone', async () => {
    const row = await row201({ status: { ...inConflict, shallow: true } });
    expect([row?.kind, row?.unshallow, row?.abortUpdate?.worktree]).toEqual(['subtask.shallow', 'web-app', webApp]);
  });

  it.each<[string, WorktreeStatus | undefined]>([
    ['with no merge in progress, 5 commits behind main', example],
    ['whose reading failed', { kind: 'failed', detail: 'fatal: broken' }],
    ['that was not read yet', undefined],
  ])('gives the Abort update nothing to take on the row of a worktree %s', async (_name, status) => {
    expect((await row201(status ? { status } : {}))?.abortUpdate).toBeUndefined();
  });

  it('gives the Abort update nothing to take while an action runs on the row, or while its repo is in unshallowing…', async () => {
    expect(await row201({ status: inConflict, running: 'pull' })).toMatchObject({ kind: 'subtask.running', abortUpdate: undefined });
    expect(await row201({ status: inConflict, unshallowing: true })).toMatchObject({ kind: 'subtask.running', abortUpdate: undefined });
  });

  it('gives the row the icon loading~spin, the description updating…, the kind with no buttons and nothing for the Abort update to take while the Abort runs, and keeps its label, color, tooltip and children', async () => {
    const before = await row201({ status: inConflict });
    const running = await row201({ status: inConflict, running: 'update' });
    expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'updating…', abortUpdate: undefined });
    expect(running).toMatchObject({ label: before?.label, labelColor: before?.labelColor, tooltip: before?.tooltip, id: before?.id });
    expect(running?.children).toEqual(before?.children);
  });

  it('keeps the row in updating… when the reading no longer has the merge', async () => {
    expect(await row201({ status: example, running: 'update' })).toMatchObject({ kind: 'subtask.running', description: 'updating…' });
  });
});

describe('buildStoriesView, the Start on the row of a Sub-task with no worktree', () => {
  const webApp = `${ROOT}/z-tickets/ACME-100/ACME-102/web-app`;
  const walk = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...walk(row.children)]);

  async function withWorktrees(given: { running?: [string, 'pull' | 'start' | 'install'][]; git?: GitPort } = {}): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), given.git ?? createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { ...(given.running && { running: new Map(given.running) }) });
  }

  it('gives the row of ACME-102 what the Start takes: the whole key, the short key, the folder of the Sub-task, the repo of the row, the title of its issue file and no PR branch', async () => {
    expect(subtaskRows(await withWorktrees())[1]?.start).toStrictEqual({
      key: 'ACME-102',
      shortKey: '102',
      folder: `${ROOT}/z-tickets/ACME-100/ACME-102`,
      repo: 'web-app',
      title: '[web-app] Show late fee',
      prBranch: undefined,
    });
  });

  it('gives the row of ACME-102 the repo and the branch saved for it from a pull request, and the saved repo as the repo of the row', async () => {
    const text = '{"version":1,"subtasks":{"ACME-102":{"repo":"web-app","branch":"fix-invoice-filters"}}}';
    const disk = createExampleDisk(ROOT, { [`${ROOT}/z-tickets/.ticketree/pr-branches.json`]: text });
    const { view } = await loadStoriesView(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(subtaskRows(view)[1]?.start).toMatchObject({ key: 'ACME-102', repo: 'web-app', prBranch: { repo: 'web-app', branch: 'fix-invoice-filters' } });
  });

  it('gives ACME-301, with no plan and no saved PR, an empty repo, so that the step of the repo marks nothing', async () => {
    const row = subtaskRows(await withWorktrees(), 2)[0];
    expect(row?.start).toMatchObject({ key: 'ACME-301', repo: '', title: '[billing-api] CSV export endpoint' });
  });

  it('takes the Start to no row but the Sub-tasks with no worktree: the ones with a worktree, the Stories and the other rows have none', async () => {
    expect(walk((await withWorktrees()).rows).filter((row) => row.start !== undefined).map((row) => [row.kind, row.label])).toEqual([
      ['subtask.noWorktree', '102 web-app'],
      ['subtask.noWorktree', '301'],
    ]);
  });

  describe('while its Start is running', () => {
    it('gives the row of ACME-102 the icon loading~spin, the description starting…, the kind with no buttons and no Start, and keeps its label, color, tooltip and children', async () => {
      const before = subtaskRows(await withWorktrees())[1];
      const running = subtaskRows(await withWorktrees({ running: [[webApp, 'start']] }))[1];
      expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'starting…', start: undefined });
      expect(running).toMatchObject({ id: before?.id, label: before?.label, iconColor: before?.iconColor, tooltip: before?.tooltip, initialState: before?.initialState, children: before?.children });
    });

    it('keeps the row in starting… once the worktree is there, so that it leaves the state only when the Sub-task leaves the set', async () => {
      const git = createExampleGit(ROOT);
      await git.addWorktreeOnNewBranch(`${ROOT}/web-app`, webApp, 'ACME-102-show-late-fee', 'main');
      const disk = createExampleDisk(ROOT, { [`${webApp}/src/index.ts`]: '' });
      const { identity } = await loadStoriesView(disk, git, ROOT, DEFAULT_STORIES_SETTINGS, new Map());
      const running = subtaskRows(buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { running: new Map([[webApp, 'start']]) }))[1];
      expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'starting…' });
      const after = subtaskRows(buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {}))[1];
      expect(after).toMatchObject({ kind: 'subtask', icon: 'repo', label: '102 web-app', start: undefined });
    });

    it('gives the row of ACME-102 starting… for the Start of a worktree of any repo in its folder, and not for one in the folder of another Sub-task', async () => {
      const other = subtaskRows(await withWorktrees({ running: [[`${ROOT}/z-tickets/ACME-100/ACME-102/billing-api`, 'start']] }))[1];
      expect(other).toMatchObject({ kind: 'subtask.running', description: 'starting…' });
      const elsewhere = subtaskRows(await withWorktrees({ running: [[`${ROOT}/z-tickets/ACME-100/ACME-1020/web-app`, 'start']] }))[1];
      expect(elsewhere).toMatchObject({ kind: 'subtask.noWorktree', description: 'no worktree' });
    });

    it('changes no other Sub-task: ACME-301 keeps its Start', async () => {
      const view = await withWorktrees({ running: [[webApp, 'start']] });
      expect(subtaskRows(view, 2)[0]).toMatchObject({ kind: 'subtask.noWorktree', description: 'no worktree', start: { key: 'ACME-301' } });
    });
  });

  describe('while the install of a worktree in its folder runs, before the worktree is read', () => {
    it('gives the row of ACME-102 the icon loading~spin, the description installing…, the kind with no buttons and no Start', async () => {
      const running = subtaskRows(await withWorktrees({ running: [[webApp, 'install']] }))[1];
      expect(running).toMatchObject({ label: '102 web-app', kind: 'subtask.running', icon: 'loading~spin', description: 'installing…', start: undefined });
    });

    it('gives the row starting… when a Start runs in its folder too', async () => {
      const both = subtaskRows(await withWorktrees({ running: [[`${ROOT}/z-tickets/ACME-100/ACME-102/billing-api`, 'install'], [webApp, 'start']] }))[1];
      expect(both).toMatchObject({ kind: 'subtask.running', description: 'starting…' });
    });

    it('leaves the row in no worktree, with its Start, for the install in the folder of another Sub-task and for a Pull in its folder', async () => {
      const elsewhere: [string, 'pull' | 'install'][] = [
        [`${ROOT}/z-tickets/ACME-100/ACME-1020/web-app`, 'install'],
        [webApp, 'pull'],
      ];
      for (const running of elsewhere) {
        const row = subtaskRows(await withWorktrees({ running: [running] }))[1];
        expect(row).toMatchObject({ kind: 'subtask.noWorktree', description: 'no worktree', start: { key: 'ACME-102' } });
      }
    });

    it('changes no other Sub-task: ACME-301 keeps its Start', async () => {
      const view = await withWorktrees({ running: [[webApp, 'install']] });
      expect(subtaskRows(view, 2)[0]).toMatchObject({ kind: 'subtask.noWorktree', description: 'no worktree', start: { key: 'ACME-301' } });
    });
  });
});

describe('buildStoriesView, the Unshallow on the row of a Sub-task', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const webApp = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const sharedTypes = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;

  function read(changes: Partial<Extract<WorktreeStatus, { kind: 'read' }>> = {}): WorktreeStatus {
    return {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-202-filter-types' },
      defaultBranch: 'main',
      commit: '3c2a7d9e5f1b6c0a8d4e2f9b7c5a1d3e0f6b8c42',
      defaultCommit: '7e3f5a1b2c4d6e8f0a9b1c3d5e7f2a4b6c8d0e02',
      behindDefault: 0,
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

  async function withWorktrees(given: { statuses?: [string, WorktreeStatus][]; pulling?: string[]; unshallowing?: string[] }): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      ...(given.statuses && { statuses: withoutPreviews(given.statuses) }),
      ...(given.pulling && { running: new Map(given.pulling.map((key) => [key, 'pull'] as const)) }),
      ...(given.unshallowing && { unshallowing: new Set(given.unshallowing) }),
    });
  }

  const row202 = (view: StoriesView): Row | undefined => subtaskRows(view, 1)[1];
  const failed: WorktreeStatus = { kind: 'failed', detail: 'fatal: broken' };

  it('gives the Sub-task whose worktree is read in a shallow clone the kind subtask.shallow, the repo of its worktree for the Unshallow, and keeps the Sync this repo of its row', async () => {
    const row = row202(await withWorktrees({ statuses: [[sharedTypes, read({ shallow: true })]] }));
    expect(row).toMatchObject({ kind: 'subtask.shallow', unshallow: 'shared-types', sync: { kind: 'subtask', subtask: 'ACME-202' }, icon: 'repo', description: 'shallow' });
  });

  it.each([
    ['a worktree in a complete clone', [[sharedTypes, read()]], [], 'subtask'],
    ['a worktree not read yet', [], [], 'subtask'],
    ['a worktree whose reading failed', [[sharedTypes, failed]], [], 'subtask'],
    ['a shallow worktree whose Pull runs', [[sharedTypes, read({ shallow: true })]], [sharedTypes], 'subtask.running'],
  ] as [string, [string, WorktreeStatus][], string[], string][])('gives no subtask.shallow and no Unshallow to %s', async (_name, statuses, pulling, kind) => {
    const row = row202(await withWorktrees({ statuses, pulling }));
    expect(row).toMatchObject({ kind, unshallow: undefined });
  });

  it('gives no subtask.shallow and no Unshallow to a Sub-task with no worktree, whatever the statuses say', async () => {
    const view = await withWorktrees({ statuses: [[`${ROOT}/z-tickets/ACME-100/ACME-102/web-app`, read({ shallow: true })]] });
    expect(subtaskRows(view)[1]).toMatchObject({ kind: 'subtask.noWorktree', unshallow: undefined });
  });

  it('takes the Unshallow to no row but the shallow Sub-task: the Story, the branch, the Plan and the changed files have none', async () => {
    const view = await withWorktrees({ statuses: [[sharedTypes, read({ shallow: true, localChanges: changedFiles(1) })]] });
    const walk = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...walk(row.children)]);
    expect(walk(view.rows).filter((row) => row.unshallow !== undefined).map((row) => row.label)).toEqual(['202 shared-types']);
  });

  describe('while the Unshallow of its repo runs or waits', () => {
    it('gives every Sub-task with a worktree of the repo the kind subtask.running, the icon loading~spin and the description unshallowing…, with no Unshallow, and keeps its label, color, tooltip and children', async () => {
      const status = read({ shallow: true, localChanges: changedFiles(1) });
      const before = row202(await withWorktrees({ statuses: [[sharedTypes, status]] }));
      const running = row202(await withWorktrees({ statuses: [[sharedTypes, status]], unshallowing: ['shared-types'] }));
      expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'unshallowing…', unshallow: undefined, pull: undefined });
      expect(running).toMatchObject({ label: before?.label, labelColor: before?.labelColor, iconColor: before?.iconColor, tooltip: before?.tooltip, jira: before?.jira, id: before?.id });
      expect(running?.children).toEqual(before?.children);
    });

    it('keeps the row in unshallowing… when the reading already says the clone is complete, or was not read yet, until the repo leaves the set', async () => {
      expect(row202(await withWorktrees({ statuses: [[sharedTypes, read()]], unshallowing: ['shared-types'] }))).toMatchObject({ kind: 'subtask.running', description: 'unshallowing…' });
      expect(row202(await withWorktrees({ unshallowing: ['shared-types'] }))).toMatchObject({ kind: 'subtask.running', description: 'unshallowing…' });
    });

    it('changes no Sub-task of another repo, and takes a Sub-task of the repo with no worktree for what it is', async () => {
      const view = await withWorktrees({ statuses: [[billing, read({ behindDefault: 3 })], [webApp, read({ shallow: true })]], unshallowing: ['web-app'] });
      expect(subtaskRows(view)[0]).toMatchObject({ kind: 'subtask', icon: 'repo', description: '↓3' });
      expect(subtaskRows(view)[1]).toMatchObject({ kind: 'subtask.noWorktree', icon: 'repo', description: 'no worktree' });
      expect(subtaskRows(view, 1)[0]).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'unshallowing…' });
      expect(row202(view)).toMatchObject({ kind: 'subtask', icon: 'repo' });
    });

    it('asks no git: loadStoriesView takes the repos with the Unshallow running like the Sub-tasks with the Pull running', async () => {
      const { view } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map(), { unshallowing: new Set(['shared-types']) });
      expect(row202(view)).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'unshallowing…' });
    });
  });
});

describe('buildStoriesView, the issue link of a Story and of its Sub-tasks', () => {
  const BASE = 'https://tracker.example/browse/';

  async function exampleWithBase(issueUrlBase: string | undefined): Promise<Row[]> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {}, issueUrlBase).rows;
  }

  it('gives the Story ACME-100, with the issue URL base, an issueLink row Jira with the whole key and the address it opens, before every Sub-task', async () => {
    const [story] = await exampleWithBase(BASE);
    expect(story?.children.map((row) => row.kind)).toEqual(['issueLink', 'docLink', 'notes', 'subtask', 'subtask.noWorktree']);
    expect(story?.children[0]).toMatchObject({
      kind: 'issueLink',
      label: 'Jira',
      highlights: [],
      description: 'ACME-100',
      icon: 'link-external',
      iconColor: undefined,
      tooltip: 'https://tracker.example/browse/ACME-100',
      link: 'https://tracker.example/browse/ACME-100',
      jira: undefined,
      initialState: 'none',
      children: [],
    });
  });

  it('gives the issueLink row an id that does not change between readings and differs from Story to Story', async () => {
    const first = (await exampleWithBase(BASE)).filter((row) => row.kind === 'story').map((story) => story.children[0]?.id);
    const second = (await exampleWithBase(BASE)).filter((row) => row.kind === 'story').map((story) => story.children[0]?.id);
    expect(second).toEqual(first);
    expect(new Set(first).size).toBe(3);
  });

  it('gives every Sub-task, with a worktree or not, the address of its own issue for Open in Jira', async () => {
    const [story] = await exampleWithBase(BASE);
    expect(story?.children.filter((row) => row.kind.startsWith('subtask')).map((row) => [row.label, row.jira])).toEqual([
      ['101 billing-api', 'https://tracker.example/browse/ACME-101'],
      ['102 web-app', 'https://tracker.example/browse/ACME-102'],
    ]);
  });

  it('gives no issueLink row and no address for Open in Jira without an issue URL base', async () => {
    const rows = await exampleWithBase(undefined);
    const all = (list: Row[]): Row[] => list.flatMap((row) => [row, ...all(row.children)]);
    expect(all(rows).filter((row) => row.kind === 'issueLink')).toEqual([]);
    expect(all(rows).filter((row) => row.link !== undefined || row.jira !== undefined)).toEqual([]);
    expect(rows[0]?.children.map((row) => row.kind)).toEqual(['docLink', 'notes', 'subtask', 'subtask.noWorktree']);
  });

  it('gives a Story with no Sub-task, with the issue URL base, the issueLink row and an arrow, closed', async () => {
    const { identity } = await loadStoriesView(createMemoryDisk({ [`${ROOT}/z-tickets/ACME-400/`]: '' }), createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const [story] = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {}, BASE).rows;
    expect(story?.initialState).toBe('collapsed');
    expect(story?.children.map((row) => [row.kind, row.description])).toEqual([
      ['issueLink', 'ACME-400'],
      ['docLink', 'not set'],
    ]);
  });
});

describe('buildStoriesView, the doc link of a Story', () => {
  const LINKS = new Map([['ACME-100', { url: 'https://docs.example/late-fees', name: 'Late fees design' }]]);

  async function exampleWithLinks(docLinks: ReadonlyMap<string, { url: string; name: string }>, issueUrlBase: string | undefined = undefined): Promise<Row[]> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {}, issueUrlBase, docLinks).rows;
  }

  it('gives every Story with no link a docLink row Doc, not set, with no tooltip and nothing to open, before every Sub-task', async () => {
    const rows = await exampleWithLinks(new Map());
    expect(rows[0]?.children.map((row) => row.kind)).toEqual(['docLink', 'notes', 'subtask', 'subtask.noWorktree']);
    expect(rows[0]?.children[0]).toMatchObject({
      id: 'docLink:ACME-100',
      kind: 'docLink',
      label: 'Doc',
      highlights: [],
      description: 'not set',
      icon: 'link-external',
      iconColor: undefined,
      tooltip: undefined,
      link: undefined,
      docLinkStory: 'ACME-100',
      addSubtaskStory: undefined,
      updateStory: undefined,
      setTitle: undefined,
      fileClick: undefined,
      initialState: 'none',
      children: [],
    });
    expect(rows.filter((row) => row.kind === 'story').map((story) => story.children[0]?.description)).toEqual(['not set', 'not set', 'not set']);
  });

  it('puts the docLink row after the issueLink row and before every Sub-task', async () => {
    const [story] = await exampleWithLinks(new Map(), 'https://tracker.example/browse/');
    expect(story?.children.map((row) => row.kind)).toEqual(['issueLink', 'docLink', 'notes', 'subtask', 'subtask.noWorktree']);
  });

  it('gives ACME-100, with its link, the name, the address in the tooltip and the address that the click opens, and ACME-200 not set', async () => {
    const rows = await exampleWithLinks(LINKS);
    expect(rows[0]?.children[0]).toMatchObject({
      kind: 'docLink',
      description: 'Late fees design',
      tooltip: 'https://docs.example/late-fees',
      link: 'https://docs.example/late-fees',
      docLinkStory: 'ACME-100',
      addSubtaskStory: undefined,
      updateStory: undefined,
      setTitle: undefined,
      fileClick: undefined,
    });
    expect(rows[1]?.children[0]).toMatchObject({ kind: 'docLink', description: 'not set', tooltip: undefined, link: undefined, docLinkStory: 'ACME-200' });
  });

  it('gives the docLink row with the name in blank the host of the address as description', async () => {
    const [story] = await exampleWithLinks(new Map([['ACME-100', { url: 'https://docs.example/late-fees', name: '' }]]));
    expect(story?.children[0]).toMatchObject({ description: 'docs.example', tooltip: 'https://docs.example/late-fees' });
  });

  it('gives the docLink row an id that does not change between readings, nor with its link, and differs from Story to Story', async () => {
    const ids = (rows: Row[]): (string | undefined)[] => rows.filter((row) => row.kind === 'story').map((story) => story.children.find((row) => row.kind === 'docLink')?.id);
    const first = ids(await exampleWithLinks(new Map()));
    expect(ids(await exampleWithLinks(LINKS))).toEqual(first);
    expect(new Set(first).size).toBe(3);
  });

  it('gives a Story with no Sub-task the docLink row and an arrow, closed', async () => {
    const { identity } = await loadStoriesView(createMemoryDisk({ [`${ROOT}/z-tickets/ACME-400/`]: '' }), createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const [story] = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {}, undefined, new Map()).rows;
    expect(story?.initialState).toBe('collapsed');
    expect(story?.children.map((row) => [row.kind, row.description])).toEqual([['docLink', 'not set']]);
  });
});

describe('loadStoriesView, the doc links', () => {
  const FILE = `${ROOT}/z-tickets/.ticketree/doc-links.json`;

  it('reads the doc links from the state folder and hands them back with the rows', async () => {
    const text = '{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":"Late fees design"}}}';
    const loaded = await loadStoriesView(createExampleDisk(ROOT, { [FILE]: text }), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(loaded.view.rows.slice(0, 3).map((story) => story.children[0]?.description)).toEqual(['Late fees design', 'not set', 'not set']);
    expect([...loaded.docLinks]).toEqual([['ACME-100', { url: 'https://docs.example/late-fees', name: 'Late fees design' }]]);
    expect(loaded.view.warnings).toEqual([]);
  });

  it('warns once with the file unreadable, shows every Story not set and leaves the file as it was', async () => {
    const disk = createExampleDisk(ROOT, { [FILE]: '{"version":2,"links":{}}' });
    const loaded = await loadStoriesView(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(loaded.view.warnings.filter((warning) => warning.text === 'Could not read the doc links.')).toEqual([
      { text: 'Could not read the doc links.', button: 'Show output', outputLine: `${FILE}: unknown version 2` },
    ]);
    expect(loaded.view.rows.slice(0, 3).map((story) => story.children[0]?.description)).toEqual(['not set', 'not set', 'not set']);
    expect(loaded.docLinks.size).toBe(0);
    expect(await disk.readText(FILE)).toBe('{"version":2,"links":{}}');
  });
});

describe('loadStoriesView, the typed titles', () => {
  const FILE = `${ROOT}/z-tickets/.ticketree/titles.json`;
  const titlesText = (titles: Record<string, string>): string => JSON.stringify({ version: 1, titles });
  const loadExample = (files: Record<string, string>): ReturnType<typeof loadStoriesView> =>
    loadStoriesView(createExampleDisk(ROOT, files), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
  const rowOfStory = (view: StoriesView, key: string): Row | undefined => view.rows.find((row) => row.id.endsWith(key));
  const walk = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...walk(row.children)]);

  it('gives the Story ACME-400, with no issue file and a typed title, the label 400 Late fee rules, with the short key highlighted, and the whole key and the title as the only tooltip line', async () => {
    const { view } = await loadExample({ [`${ROOT}/z-tickets/ACME-400/`]: '', [FILE]: titlesText({ 'ACME-400': 'Late fee rules' }) });
    const story = rowOfStory(view, 'ACME-400');
    expect(story).toMatchObject({ label: '400 Late fee rules', highlights: [[0, 3]], tooltip: 'ACME-400 Late fee rules' });
    expect(view.warnings).toEqual([]);
  });

  it('gives the Story ACME-100, with a Summary and the typed title Fees, the label 100 Fees and keeps the status and the date as the second line of the tooltip', async () => {
    const { view } = await loadExample({ [FILE]: titlesText({ 'ACME-100': 'Fees' }) });
    expect(rowOfStory(view, 'ACME-100')).toMatchObject({ label: '100 Fees', tooltip: 'ACME-100 Fees\nIn Progress, as of 2026-11-20' });
  });

  it('gives the Story ACME-100 back the label with its Summary without the typed title', async () => {
    const { view } = await loadExample({});
    expect(rowOfStory(view, 'ACME-100')).toMatchObject({ label: '100 Late fees on invoices', tooltip: 'ACME-100 Late fees on invoices\nIn Progress, as of 2026-11-20' });
  });

  it('gives the Story ACME-100 the label with its Summary when the typed title is empty or only spaces', async () => {
    const { view } = await loadExample({ [FILE]: titlesText({ 'ACME-100': '   ' }) });
    expect(rowOfStory(view, 'ACME-100')?.label).toBe('100 Late fees on invoices');
  });

  it('gives the Sub-task ACME-302, with no issue file and a typed title, the tooltip with the whole key and the title, and keeps the label 302', async () => {
    const files = { [`${ROOT}/z-tickets/ACME-300/ACME-302/`]: '', [FILE]: titlesText({ 'ACME-302': 'Export totals' }) };
    const subtask = walk((await loadExample(files)).view.rows).find((row) => row.id.endsWith('ACME-302'));
    expect(subtask).toMatchObject({ kind: 'subtask.noWorktree', label: '302', tooltip: 'ACME-302 Export totals' });
  });

  it('keeps the label of a Sub-task with its repo, whatever its title', async () => {
    const { view } = await loadExample({ [FILE]: titlesText({ 'ACME-101': 'Late fees' }) });
    const subtask = walk(view.rows).find((row) => row.id.endsWith('ACME-101'));
    expect(subtask?.label).toBe('101 billing-api');
    expect(subtask?.tooltip?.split('\n')[0]).toBe('ACME-101 Late fees');
  });

  it('gives the Start of ACME-302 the typed title as the title that the name of the branch comes from', async () => {
    const files = { [`${ROOT}/z-tickets/ACME-300/ACME-302/`]: '', [FILE]: titlesText({ 'ACME-302': 'Export totals' }) };
    const subtask = walk((await loadExample(files)).view.rows).find((row) => row.id.endsWith('ACME-302'));
    expect(subtask?.start).toMatchObject({ key: 'ACME-302', title: 'Export totals' });
  });

  it('gives the Start of ACME-102 its Summary as the title when it has no typed title', async () => {
    const subtask = walk((await loadExample({})).view.rows).find((row) => row.id.endsWith('ACME-102'));
    expect(subtask?.start).toMatchObject({ key: 'ACME-102', title: '[web-app] Show late fee' });
  });

  it('gives the Add extra repo of ACME-101 the typed title as the title that the name of the branch comes from', async () => {
    const { view } = await loadExample({ [FILE]: titlesText({ 'ACME-101': 'Late fees' }) });
    const subtask = walk(view.rows).find((row) => row.id.endsWith('ACME-101'));
    expect(subtask?.addExtraRepo).toMatchObject({ key: 'ACME-101', title: 'Late fees' });
  });

  it('does not change a folder of Other folders with a title of its key in the file', async () => {
    const before = (await loadExample({})).view.rows.at(-1);
    const after = (await loadExample({ [FILE]: titlesText({ 'OPS-7': 'Rotate logs' }) })).view.rows.at(-1);
    expect(after).toEqual(before);
    expect(after?.children.map((row) => row.label)).toContain('OPS-7');
  });

  it('shows nothing of a title under a key that is not the exact key of a folder, and no warning', async () => {
    const { view } = await loadExample({ [FILE]: titlesText({ 'acme-100': 'Fees' }) });
    expect(rowOfStory(view, 'ACME-100')?.label).toBe('100 Late fees on invoices');
    expect(view.warnings).toEqual([]);
  });

  it('gives no warning for a file that is not there', async () => {
    expect((await loadExample({})).view.warnings).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{ "version": 1, ', `${FILE}: not valid JSON: `],
    ['an unknown version', '{"version":2,"titles":{"ACME-100":"Fees"}}', `${FILE}: unknown version 2`],
    ['a title that is not text', '{"version":1,"titles":{"ACME-100":"Fees","ACME-200":3}}', `${FILE}: the title of ACME-200 is not text`],
  ])('warns once with the file with %s, keeps the Summary on every row and leaves the file as it was', async (_what, text, line) => {
    const disk = createExampleDisk(ROOT, { [FILE]: text });
    const { view } = await loadStoriesView(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const warnings = view.warnings.filter((warning) => warning.text === 'Could not read the titles.');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.button).toBe('Show output');
    expect(warnings[0]?.outputLine.startsWith(line)).toBe(true);
    expect(view.rows.slice(0, 3).map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV']);
    expect(await disk.readText(FILE)).toBe(text);
  });

  it('warns again at each reading of the tree while the file stays unreadable', async () => {
    const disk = createExampleDisk(ROOT, { [FILE]: '{ nope' });
    const warningsOf = async (): Promise<number> =>
      (await loadStoriesView(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map())).view.warnings.filter((warning) => warning.text === 'Could not read the titles.').length;
    expect([await warningsOf(), await warningsOf()]).toEqual([1, 1]);
  });
});

describe('buildStoriesView, the target of Set title… on the rows', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const walk = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...walk(row.children)]);
  const targets = (rows: Row[]): [string, string, Row['setTitle']][] => walk(rows).filter((row) => row.setTitle !== undefined).map((row) => [row.kind, row.label, row.setTitle]);

  it('gives every Story row its whole key and short key, and every Sub-task row of the example, with and without a worktree', async () => {
    expect(targets((await exampleView()).rows)).toEqual([
      ['story', '100 Late fees on invoices', { key: 'ACME-100', shortKey: '100' }],
      ['subtask', '101 billing-api', { key: 'ACME-101', shortKey: '101' }],
      ['subtask.noWorktree', '102 web-app', { key: 'ACME-102', shortKey: '102' }],
      ['story', '200 Invoice list filters', { key: 'ACME-200', shortKey: '200' }],
      ['subtask', '201 web-app', { key: 'ACME-201', shortKey: '201' }],
      ['subtask', '202 shared-types', { key: 'ACME-202', shortKey: '202' }],
      ['story', '300 Export invoices to CSV', { key: 'ACME-300', shortKey: '300' }],
      ['subtask.noWorktree', '301', { key: 'ACME-301', shortKey: '301' }],
    ]);
  });

  it('gives a Story with no issue file, and a Sub-task with none, the target too', async () => {
    const view = await exampleView({}, { [`${ROOT}/z-tickets/ACME-400/`]: '', [`${ROOT}/z-tickets/ACME-300/ACME-302/`]: '' });
    expect(targets(view.rows)).toContainEqual(['story', '400', { key: 'ACME-400', shortKey: '400' }]);
    expect(targets(view.rows)).toContainEqual(['subtask.noWorktree', '302', { key: 'ACME-302', shortKey: '302' }]);
  });

  it('gives the two rows of a Sub-task with two repos, 101 billing-api and 101 web-app, the same key', async () => {
    const disk = createExampleDisk(ROOT, { [`${ROOT}/${EXTRA_WORKTREE_101.path}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { view } = await loadStoriesView(disk, createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const rows = subtaskRows(view).filter((row) => row.label.startsWith('101'));
    expect(rows.map((row) => [row.label, row.setTitle])).toEqual([
      ['101 billing-api', { key: 'ACME-101', shortKey: '101' }],
      ['101 web-app', { key: 'ACME-101', shortKey: '101' }],
    ]);
  });

  it.each([
    ['pull', 'pulling…'],
    ['install', 'installing…'],
    ['update', 'updating…'],
    ['commit', 'committing…'],
    ['push', 'pushing…'],
    ['start', 'starting…'],
  ] as const)('keeps the target while an action runs on the row: %s, %s', async (action, description) => {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const path = action === 'start' ? `${ROOT}/z-tickets/ACME-100/ACME-102/web-app` : billing;
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { running: new Map([[path, action]]) });
    const running = subtaskRows(view).find((row) => row.description === description);
    expect(running).toMatchObject({ kind: 'subtask.running', setTitle: { key: action === 'start' ? 'ACME-102' : 'ACME-101' } });
  });

  it.each([
    ['a shallow clone', { shallow: true }, 'subtask.shallow'],
    ['a merge in progress', { merging: true }, 'subtask'],
    ['a worktree behind its remote', { behindRemote: 2 }, 'subtask.behindRemote'],
  ] as const)('keeps the target on the row of %s', async (_what, changes, kind) => {
    const example = EXAMPLE_WORKTREES.find(({ path }) => path.endsWith('/ACME-101/billing-api'))?.status as Extract<WorktreeStatus, { kind: 'read' }>;
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { statuses: withoutPreviews([[billing, { ...example, ...changes }]]) });
    expect(subtaskRows(view)[0]).toMatchObject({ kind, setTitle: { key: 'ACME-101', shortKey: '101' } });
  });

  it('gives none of the other rows the target: Jira, Doc, Notes, notes, branch, PR, Plan, files, Other folders and their folders', async () => {
    const view = await exampleView({}, { [`${ROOT}/z-tickets/OPS-7/`]: '' });
    const others = walk(view.rows).filter((row) => row.kind !== 'story' && !row.kind.startsWith('subtask'));
    expect(others.length).toBeGreaterThan(0);
    expect(others.map((row) => row.setTitle)).toEqual(others.map(() => undefined));
    expect(others.map((row) => row.kind)).toEqual(expect.arrayContaining(['docLink', 'otherFolders', 'otherFolder']));
  });
});

describe('loadStoriesView, the PR branches', () => {
  const FILE = `${ROOT}/z-tickets/.ticketree/pr-branches.json`;
  const labelOf102 = (view: StoriesView): string | undefined => view.rows[0]?.children.find((row) => row.id.endsWith('ACME-102'))?.label;

  it('shows on the row of a Sub-task with no worktree the repo saved for it, before the repo of its plan', async () => {
    const text = '{"version":1,"subtasks":{"ACME-102":{"repo":"payments-api","branch":"ACME-102-late-fee-row"}}}';
    const loaded = await loadStoriesView(createExampleDisk(ROOT, { [FILE]: text }), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(labelOf102(loaded.view)).toBe('102 payments-api');
    expect(loaded.identity.model.stories[0]?.subtasks[1]?.prBranch).toEqual({ repo: 'payments-api', branch: 'ACME-102-late-fee-row' });
    expect(loaded.view.warnings).toEqual([]);
  });

  it('gives no notice with no file', async () => {
    const loaded = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(labelOf102(loaded.view)).toBe('102 web-app');
    expect(loaded.view.warnings).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{ "version": 1, ', `${FILE}: not valid JSON: `],
    ['an unknown version', '{"version":2,"subtasks":{"ACME-102":{"repo":"payments-api","branch":"x"}}}', `${FILE}: unknown version 2`],
    ['a field of the wrong type', '{"version":1,"subtasks":{"ACME-102":{"repo":"payments-api","branch":3}}}', `${FILE}: the branch of ACME-102 is not text`],
  ])('warns once with the file with %s, shows the repo as if there were no file and leaves the file as it was', async (_what, text, line) => {
    const disk = createExampleDisk(ROOT, { [FILE]: text });
    const loaded = await loadStoriesView(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const warnings = loaded.view.warnings.filter((warning) => warning.text === 'Could not read the saved repos and branches.');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.button).toBe('Show output');
    expect(warnings[0]?.outputLine.startsWith(line)).toBe(true);
    expect(labelOf102(loaded.view)).toBe('102 web-app');
    expect(await disk.readText(FILE)).toBe(text);
  });
});

describe('buildStoriesView, the row Notes of a Story', () => {
  const STORY = `${ROOT}/z-tickets/ACME-100`;
  const storyFile = `Fetched from Jira on 2026-11-20\n\n**Type:** Story\n**Summary:** Late fees\n`;

  it('gives ACME-100 the row Notes after Doc and before the Sub-tasks, closed, with the icon note, spec.md · 2 more and no tooltip', async () => {
    const story = (await exampleView()).rows[0];
    expect(story?.children.map((row) => row.kind)).toEqual(['docLink', 'notes', 'subtask', 'subtask.noWorktree']);
    expect(story?.children[1]).toMatchObject({
      id: 'notes:ACME-100',
      kind: 'notes',
      label: 'Notes',
      highlights: [],
      description: 'spec.md · 2 more',
      icon: 'note',
      iconColor: undefined,
      file: undefined,
      link: undefined,
      tooltip: undefined,
      initialState: 'collapsed',
    });
  });

  it('gives the row Notes of ACME-100 one noteFile for each note, spec.md first and the rest in the order of the Explorer, labelled by the relative path', async () => {
    const notes = (await exampleView()).rows[0]?.children[1];
    expect(notes?.children.map((row) => row.label)).toEqual(['spec.md', 'docs/adr/0001-round-late-fees-per-invoice.md', 'notes-kickoff.md']);
    expect(notes?.children[1]).toEqual({
      id: 'noteFile:ACME-100/docs/adr/0001-round-late-fees-per-invoice.md',
      kind: 'noteFile',
      label: 'docs/adr/0001-round-late-fees-per-invoice.md',
      highlights: [],
      description: '',
      icon: 'file',
      iconColor: undefined,
      labelColor: undefined,
      file: `${STORY}/docs/adr/0001-round-late-fees-per-invoice.md`,
      diff: undefined,
      copy: undefined,
      sync: undefined,
      pull: undefined,
      start: undefined,
      unshallow: undefined,
      install: undefined,
      addExtraRepo: undefined,
      link: undefined,
      jira: undefined,
      docLinkStory: undefined,
      addSubtaskStory: undefined,
      updateStory: undefined,
      setTitle: undefined,
      fileClick: { file: `${STORY}/docs/adr/0001-round-late-fees-per-invoice.md`, column: 'active', preview: true },
      tooltip: undefined,
      initialState: 'none',
      children: [],
    });
  });

  it('gives the click that opens a file only to the noteFile rows, which open their file, and to the plan rows', async () => {
    const all = (rows: Row[]): Row[] => rows.flatMap((row) => [row, ...all(row.children)]);
    const withClick = all((await exampleView()).rows).filter((row) => row.fileClick !== undefined);
    const notes = withClick.filter((row) => row.kind === 'noteFile');
    expect(notes).toHaveLength(4);
    expect(notes.map((row) => row.fileClick?.file)).toEqual(notes.map((row) => row.file));
    expect(withClick.filter((row) => row.kind !== 'noteFile').map((row) => row.kind)).toEqual(['plan', 'plan', 'plan', 'plan']);
  });

  it('gives ACME-200, with only spec.md, the description spec.md with no · 0 more, and ACME-300, with no note, no row Notes', async () => {
    const [, acme200, acme300] = (await exampleView()).rows;
    expect(acme200?.children.find((row) => row.kind === 'notes')?.description).toBe('spec.md');
    expect(acme300?.children.map((row) => row.kind)).toEqual(['docLink', 'subtask.noWorktree']);
  });

  it('orders spec.md, meeting.md and docs/adr/0001-late-fee-cap.md as spec.md, docs/adr/0001-late-fee-cap.md, meeting.md', async () => {
    const view = await viewOf({ [`${STORY}/ticket.md`]: storyFile, [`${STORY}/meeting.md`]: '', [`${STORY}/spec.md`]: '', [`${STORY}/docs/adr/0001-late-fee-cap.md`]: '' });
    const notes = view.rows[0]?.children.find((row) => row.kind === 'notes');
    expect(notes?.description).toBe('spec.md · 2 more');
    expect(notes?.children.map((row) => row.label)).toEqual(['spec.md', 'docs/adr/0001-late-fee-cap.md', 'meeting.md']);
  });

  it('shows the path of the first note when it is in a subfolder, with no spec.md directly in the folder', async () => {
    const view = await viewOf({ [`${STORY}/ticket.md`]: storyFile, [`${STORY}/notes-kickoff.md`]: '', [`${STORY}/docs/adr/0001-round-late-fees-per-invoice.md`]: '' });
    expect(view.rows[0]?.children.find((row) => row.kind === 'notes')?.description).toBe('docs/adr/0001-round-late-fees-per-invoice.md · 1 more');
  });

  it('takes in a link to a file as a note, by the path of the link, in the usual order, and its noteFile opens the path of the link', async () => {
    const disk = createMemoryDisk(
      { [`${STORY}/ticket.md`]: storyFile, [`${STORY}/spec.md`]: '', [`${STORY}/meeting.md`]: '', [`${ROOT}/shared/design.md`]: '' },
      { [`${STORY}/design.md`]: `${ROOT}/shared/design.md` },
    );
    const view = (await loadStoriesView(disk, createMemoryGit({}), ROOT, DEFAULT_STORIES_SETTINGS, new Map())).view;
    const notes = view.rows[0]?.children.find((row) => row.kind === 'notes');
    expect(notes?.children.map((row) => row.label)).toEqual(['spec.md', 'design.md', 'meeting.md']);
    expect(notes?.children[1]?.file).toBe(`${STORY}/design.md`);
    expect(notes?.children[1]?.fileClick?.file).toBe(`${STORY}/design.md`);
  });

  it('gives the rows Notes and noteFile ids that do not change between readings', async () => {
    const files = { [`${STORY}/ticket.md`]: storyFile, [`${STORY}/spec.md`]: '' };
    const ids = (view: StoriesView): string[] => view.rows[0]?.children.flatMap((row) => [row.id, ...row.children.map((child) => child.id)]) ?? [];
    expect(ids(await viewOf(files))).toEqual(ids(await viewOf(files)));
    expect(ids(await viewOf(files))).toEqual(['docLink:ACME-100', 'notes:ACME-100', 'noteFile:ACME-100/spec.md']);
  });
});

describe('buildStoriesView, the row Plan of a Sub-task', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const plan = (subtask: string): string => `${STORY}/${subtask}/tickets`;
  const planRow = (subtask: Row | undefined): Row | undefined => subtask?.children.find((row) => row.kind === 'plan');

  it('gives ACME-101 the row Plan, checklist, 0 of 4 done · next 01, after the branch and before every changed file, which opens 01 and shows its title, with no file, children or button', async () => {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const status: WorktreeStatus = {
      kind: 'read',
      branch: { kind: 'branch', name: 'ACME-101-late-fee' },
      defaultBranch: 'main',
      commit: '5e1a9c3b7d2f4a6c8e0b1d3f5a7c9e2b4d6f8a01',
      defaultCommit: '6f2b0d4c8e3a5b7d9f1c2e4a6b8d0f3c5e7a9b12',
      behindDefault: 0,
      behindRemote: 0,
      unpushed: 0,
      localOnly: false,
      localChanges: [{ path: 'src/late-fee.ts', oldPath: undefined, code: ' M' }],
      shallow: false,
      merging: false,
      huskyCommitted: false,
      huskyGenerated: false,
      hooksPath: undefined,
      lockfiles: [],
      dependenciesCommitted: false,
    };
    const subtask = subtaskRows(buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { statuses: withoutPreviews([[billing, status]]) }))[0];
    expect(subtask?.children.map((row) => row.kind)).toEqual(['branch', 'plan', 'changedFile']);
    expect(planRow(subtask)).toEqual({
      id: 'plan:ACME-100/ACME-101',
      kind: 'plan',
      label: 'Plan',
      highlights: [],
      description: '0 of 4 done · next 01',
      icon: 'checklist',
      iconColor: undefined,
      labelColor: undefined,
      file: undefined,
      diff: undefined,
      copy: undefined,
      sync: undefined,
      pull: undefined,
      start: undefined,
      unshallow: undefined,
      install: undefined,
      addExtraRepo: undefined,
      link: undefined,
      jira: undefined,
      docLinkStory: undefined,
      addSubtaskStory: undefined,
      updateStory: undefined,
      setTitle: undefined,
      fileClick: { file: `${plan('ACME-101')}/01-calculate-late-fee.md`, column: 'active', preview: true },
      tooltip: '01: Calculate the late fee of an overdue invoice',
      initialState: 'none',
      children: [],
    });
  });

  it('shows 1 of 3 done · next 02 in ACME-201 and 0 of 1 done · next 01 in ACME-202', async () => {
    expect(subtaskRows(await exampleView(), 1).map((row) => planRow(row)?.description)).toEqual(['1 of 3 done · next 02', '0 of 1 done · next 01']);
  });

  it('gives ACME-102, with no worktree, the row Plan 0 of 2 done · next 01, and an arrow that starts closed', async () => {
    const acme102 = subtaskRows(await exampleView())[1];
    expect(acme102).toMatchObject({ kind: 'subtask.noWorktree', initialState: 'collapsed' });
    expect(acme102?.children.map((row) => [row.kind, row.description])).toEqual([['plan', '0 of 2 done · next 01']]);
  });

  it('gives ACME-301, with no plan, no row Plan and no arrow', async () => {
    const acme301 = subtaskRows(await exampleView(), 2)[0];
    expect(acme301).toMatchObject({ label: '301', initialState: 'none', children: [] });
  });

  it('gives no row Plan to a Sub-task whose plan folder has only a README.md', async () => {
    const subtask = subtaskRows(await viewOf({ [`${plan('ACME-101')}/README.md`]: '# Plan' }))[0];
    expect(subtask).toMatchObject({ initialState: 'none', children: [] });
  });

  it('says 3 of 3 done, with no next, in a plan of three with the three done', async () => {
    const done = '# x\n\n**Done:** 2026-11-21\n';
    const view = await viewOf({ [`${plan('ACME-101')}/01-a.md`]: done, [`${plan('ACME-101')}/02-b.md`]: done, [`${plan('ACME-101')}/03-c.md`]: done });
    expect(planRow(subtaskRows(view)[0])?.description).toBe('3 of 3 done');
  });

  it('keeps the id of the row Plan the same between readings, as the plan moves on', async () => {
    const before = planRow(subtaskRows(await viewOf({ [`${plan('ACME-101')}/01-a.md`]: '# 01\n' }))[0])?.id;
    const after = planRow(subtaskRows(await viewOf({ [`${plan('ACME-101')}/01-a.md`]: '# 01\n**Done:** 2026-11-21\n' }))[0])?.id;
    expect([before, after]).toEqual(['plan:ACME-100/ACME-101', 'plan:ACME-100/ACME-101']);
  });
});

describe('buildStoriesView, the row of the pull request of a Sub-task', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const webApp = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const sharedTypes = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;

  /** A pull request of the branch of ACME-101, as gh lists it, open with no checks unless the fields say otherwise. */
  function pr(fields: Partial<PullRequest> = {}): PullRequest {
    return { number: 220, title: 'ACME-101: add late fee calculation', state: 'OPEN', isDraft: false, url: 'https://github.example/acme/billing-api/pull/220', isCrossRepository: false, checks: [], ...fields };
  }

  const listed = (branch: string, ...prs: PullRequest[]): PrReading => ({ branch, reading: { kind: 'list', prs } });

  /** The example Stories folder, built with what gh said so far of each worktree, by the path of the worktree; `worktrees` adds anything else known of them. */
  async function withPrs(prs: [string, PrReading][], worktrees: StoriesWorktrees = {}): Promise<StoriesView> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    return buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { ...worktrees, prs: new Map(prs) });
  }

  const prRowOf = (subtask: Row | undefined): Row | undefined => subtask?.children.find((row) => row.kind.startsWith('pr'));

  it('gives ACME-101, with its pull request open and two checks passing, the row PR #220 open · CI passing, with the title as tooltip and the address as link', async () => {
    const view = await withPrs([[billing, listed('ACME-101-late-fee', pr({ checks: ['passing', 'passing'] }))]]);
    expect(prRowOf(subtaskRows(view)[0])).toEqual({
      id: 'pr:ACME-100/ACME-101',
      kind: 'pr',
      label: 'PR #220',
      highlights: [],
      description: 'open · CI passing',
      icon: 'git-pull-request',
      iconColor: 'testing.iconPassed',
      labelColor: undefined,
      file: undefined,
      diff: undefined,
      copy: undefined,
      sync: undefined,
      pull: undefined,
      start: undefined,
      unshallow: undefined,
      install: undefined,
      addExtraRepo: undefined,
      link: 'https://github.example/acme/billing-api/pull/220',
      jira: undefined,
      docLinkStory: undefined,
      addSubtaskStory: undefined,
      updateStory: undefined,
      setTitle: undefined,
      fileClick: undefined,
      tooltip: 'ACME-101: add late fee calculation',
      initialState: 'none',
      children: [],
    });
  });

  it('gives a draft with a check failing the draft icon with no color and the description draft · CI failing', async () => {
    const view = await withPrs([[webApp, listed('ACME-201-invoice-filters', pr({ number: 58, isDraft: true, checks: ['passing', 'failing'] }))]]);
    expect(prRowOf(subtaskRows(view, 1)[0])).toMatchObject({ kind: 'pr', label: 'PR #58', description: 'draft · CI failing', icon: 'git-pull-request-draft', iconColor: undefined });
  });

  it('gives a merged pull request the merge icon in the color of merged, a description that starts with merged, and the link', async () => {
    const row = prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee', pr({ state: 'MERGED', checks: ['running'] }))]]))[0]);
    expect(row).toMatchObject({ kind: 'pr', description: 'merged · CI running', icon: 'git-merge', iconColor: 'charts.purple', link: 'https://github.example/acme/billing-api/pull/220' });
  });

  it('gives a closed pull request with no checks the closed icon in the color of error, the description closed alone, and the link', async () => {
    const row = prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee', pr({ state: 'CLOSED' }))]]))[0]);
    expect(row).toMatchObject({ kind: 'pr', description: 'closed', icon: 'git-pull-request-closed', iconColor: 'list.errorForeground', link: 'https://github.example/acme/billing-api/pull/220' });
  });

  it('gives an open pull request with no checks the description open alone', async () => {
    expect(prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee', pr())]]))[0])?.description).toBe('open');
  });

  it('gives ACME-202, whose branch has no pull request, the row no PR, faded, with no description, tooltip or link', async () => {
    const row = prRowOf(subtaskRows(await withPrs([[sharedTypes, listed('ACME-202-filter-types')]]), 1)[1]);
    expect(row).toMatchObject({ id: 'pr:ACME-200/ACME-202', kind: 'pr.none', label: 'no PR', description: '', icon: 'git-pull-request', iconColor: 'disabledForeground', tooltip: undefined, link: undefined });
  });

  it('gives the row no PR of ACME-202 what the Create PR takes: the folder of the worktree, the repo of the row and the short key', async () => {
    const row = prRowOf(subtaskRows(await withPrs([[sharedTypes, listed('ACME-202-filter-types')]]), 1)[1]);
    expect(row?.createPr).toEqual({ worktree: sharedTypes, repo: 'shared-types', shortKey: '202' });
  });

  it('gives the Create PR nothing to take to the row of a pull request, which has the button Open, and to the row no access', async () => {
    expect(prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee', pr())]]))[0])).toMatchObject({ kind: 'pr', createPr: undefined });
    const view = await withPrs([[billing, { branch: 'ACME-101-late-fee', reading: { kind: 'failed', detail: 'HTTP 404: Not Found' } }]]);
    expect(prRowOf(subtaskRows(view)[0])).toMatchObject({ kind: 'pr.noAccess', createPr: undefined });
  });

  it('gives no PR to a branch whose only pull request comes from a fork', async () => {
    const row = prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee', pr({ isCrossRepository: true }))]]))[0]);
    expect(row?.kind).toBe('pr.none');
  });

  it('puts the row after the branch and before the row Plan and every changed file', async () => {
    const files = { [`${ROOT}/z-tickets/ACME-100/ACME-101/tickets/01-a.md`]: '# 01\n' };
    const { identity } = await loadStoriesView(createExampleDisk(ROOT, files), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const status = EXAMPLE_WORKTREES[0]?.status as WorktreeStatus;
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      statuses: withoutPreviews([[billing, status]]),
      prs: new Map([[billing, listed('ACME-101-late-fee', pr())]]),
    });
    expect(subtaskRows(view)[0]?.children.map((row) => row.kind)).toEqual(['branch', 'pr', 'plan', 'changedFile', 'changedFile']);
  });

  it('gives no row to a Sub-task with no worktree', async () => {
    const view = await withPrs([[billing, listed('ACME-101-late-fee', pr())]]);
    expect(prRowOf(subtaskRows(view)[1])).toBeUndefined();
  });

  it('gives no row to a worktree in detached HEAD, nor to one whose branch could not be read, whatever gh said', async () => {
    for (const branch of [{ kind: 'detachedHead' }, { kind: 'failed', detail: 'fatal: bad object HEAD' }] as BranchReading[]) {
      const worktrees = Object.fromEntries(EXAMPLE_WORKTREES.map((worktree) => [`${ROOT}/${worktree.path}`, worktree.path.endsWith('billing-api') ? branch : worktree.branch]));
      const { identity } = await loadStoriesView(createExampleDisk(ROOT), createMemoryGit(worktrees), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
      const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], { prs: new Map([[billing, listed('ACME-101-late-fee', pr())]]) });
      expect(prRowOf(subtaskRows(view)[0])).toBeUndefined();
    }
  });

  it('gives no row, and nothing that says loading, before the first answer of gh for the branch of the worktree', async () => {
    const subtask = subtaskRows(await withPrs([]))[0];
    expect(subtask?.children.map((row) => row.kind)).toEqual(['branch', 'plan']);
    expect(subtask?.description).toBe('');
  });

  it('gives no row when what gh said was for another branch than the one the worktree is on', async () => {
    const view = await withPrs([[billing, listed('ACME-101-old-branch', pr())]]);
    expect(prRowOf(subtaskRows(view)[0])).toBeUndefined();
  });

  const failedFor = (branch: string, detail: string): PrReading => ({ branch, reading: { kind: 'failed', detail } });

  it('gives the Sub-task whose question to gh failed the row PR no access, with the pull request icon in the color of error, the error as tooltip and no link', async () => {
    const row = prRowOf(subtaskRows(await withPrs([[billing, failedFor('ACME-101-late-fee', 'HTTP 404: Not Found')]]))[0]);
    expect(row).toMatchObject({
      id: 'pr:ACME-100/ACME-101',
      kind: 'pr.noAccess',
      label: 'PR',
      description: 'no access',
      icon: 'git-pull-request',
      iconColor: 'list.errorForeground',
      tooltip: 'HTTP 404: Not Found',
      link: undefined,
      children: [],
    });
  });

  it('puts in the tooltip of no access only the first line of the error with text, with no space at its ends and no user and password in an address', async () => {
    const detail = '\n  could not read https://user:secret@github.example/acme/web-app  \nsecond line';
    const row = prRowOf(subtaskRows(await withPrs([[billing, failedFor('ACME-101-late-fee', detail)]]))[0]);
    expect(row?.tooltip).toBe('could not read https://github.example/acme/web-app');
  });

  it.each(['gh is not installed', 'timed out after 30 seconds', 'unexpected answer from gh'])('gives every Sub-task with a worktree no access with the tooltip %s as it is', async (detail) => {
    const view = await withPrs([
      [billing, failedFor('ACME-101-late-fee', detail)],
      [webApp, failedFor('ACME-201-invoice-filters', detail)],
      [sharedTypes, failedFor('ACME-202-filter-types', detail)],
    ]);
    const rows = [subtaskRows(view)[0], ...subtaskRows(view, 1)].map(prRowOf);
    expect(rows.map((row) => [row?.kind, row?.tooltip])).toEqual([
      ['pr.noAccess', detail],
      ['pr.noAccess', detail],
      ['pr.noAccess', detail],
    ]);
  });

  it('keeps the id of the row the same between readings and between a pull request, no PR and no access', async () => {
    const open = prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee', pr())]]))[0])?.id;
    const merged = prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee', pr({ state: 'MERGED' }))]]))[0])?.id;
    const none = prRowOf(subtaskRows(await withPrs([[billing, listed('ACME-101-late-fee')]]))[0])?.id;
    const noAccess = prRowOf(subtaskRows(await withPrs([[billing, failedFor('ACME-101-late-fee', 'HTTP 404: Not Found')]]))[0])?.id;
    expect([open, merged, none, noAccess]).toEqual(['pr:ACME-100/ACME-101', 'pr:ACME-100/ACME-101', 'pr:ACME-100/ACME-101', 'pr:ACME-100/ACME-101']);
  });
});

describe('storyRowOf', () => {
  it('finds the row of a Story of the first level by its whole key, and none for a key with no Story', async () => {
    const view = await exampleView({}, { [`${ROOT}/z-tickets/ACME-400/`]: '' });
    expect(storyRowOf(view.rows, 'ACME-400')).toMatchObject({ kind: 'story', label: '400' });
    expect(storyRowOf(view.rows, 'ACME-200')?.label).toBe('200 Invoice list filters');
    expect(storyRowOf(view.rows, 'ACME-101')).toBeUndefined();
    expect(storyRowOf(view.rows, 'OPS-7')).toBeUndefined();
  });
});

describe('subtaskRowOf', () => {
  it('finds the row of a Sub-task inside the row of its Story by the two whole keys, and none for a key the Story does not have', async () => {
    const view = await exampleView({}, { [`${ROOT}/z-tickets/ACME-300/ACME-302/`]: '' });
    expect(subtaskRowOf(view.rows, 'ACME-300', 'ACME-302')).toMatchObject({ kind: 'subtask.noWorktree', label: '302', description: 'no worktree' });
    expect(subtaskRowOf(view.rows, 'ACME-200', 'ACME-201')?.label).toBe('201 web-app');
    expect(subtaskRowOf(view.rows, 'ACME-100', 'ACME-201')).toBeUndefined();
    expect(subtaskRowOf(view.rows, 'ACME-400', 'ACME-401')).toBeUndefined();
  });
});

describe('subtaskRowOf, in a Sub-task with an extra worktree', () => {
  it('finds the row of the primary, 101 billing-api, and not the one of the extra, 101 web-app', async () => {
    const disk = createExampleDisk(ROOT, { [`${ROOT}/${EXTRA_WORKTREE_101.path}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { view } = await loadStoriesView(disk, createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(subtaskRows(view).map((row) => row.label)).toContain('101 web-app');
    expect(subtaskRowOf(view.rows, 'ACME-100', 'ACME-101')).toMatchObject({ label: '101 billing-api', id: 'subtask:ACME-100/ACME-101' });
  });
});

describe('loadStoriesView, a Sub-task with an extra worktree', () => {
  const billing = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const extra = `${ROOT}/${EXTRA_WORKTREE_101.path}`;
  const PRIMARY_FILE = `${ROOT}/z-tickets/.ticketree/primary-repos.json`;
  const ADMIN_TOOLS: ExampleWorktree = { ...EXTRA_WORKTREE_101, path: 'z-tickets/ACME-100/ACME-101/admin-tools', branch: { kind: 'branch', name: 'ACME-101-admin' }, file: 'src/admin.ts' };

  /** The example Stories folder with the extra worktrees mounted in ACME-101, the files given, and what is known of the worktrees. */
  async function withExtras(files: Record<string, string> = {}, worktrees: StoriesWorktrees = {}, extras: ExampleWorktree[] = [EXTRA_WORKTREE_101]): Promise<StoriesView> {
    const disk = createExampleDisk(ROOT, { ...Object.fromEntries(extras.map(({ path, file }) => [`${ROOT}/${path}/${file}`, ''])), ...files });
    return (await loadStoriesView(disk, createExampleGit(ROOT, [...EXAMPLE_WORKTREES, ...extras]), ROOT, DEFAULT_STORIES_SETTINGS, new Map(), worktrees)).view;
  }

  const labelsAndIds = (view: StoriesView): [string, string][] => subtaskRows(view).map((row) => [row.label, row.id]);

  it('shows one row for each worktree, the primary first with the id it had, the extra with its repo in the id, then the next Sub-task', async () => {
    expect(labelsAndIds(await withExtras())).toEqual([
      ['101 billing-api', 'subtask:ACME-100/ACME-101'],
      ['101 web-app', 'subtask:ACME-100/ACME-101:web-app'],
      ['102 web-app', 'subtask:ACME-100/ACME-102'],
    ]);
  });

  it('gives the row of the extra the same look as the one of the primary: the icon repo in the color of the Story, the short key highlighted and open at first', async () => {
    const [primary, row] = subtaskRows(await withExtras());
    for (const each of [primary, row]) {
      expect(each).toMatchObject({ kind: 'subtask', icon: 'repo', iconColor: 'ticketree.storyBlue', highlights: [[0, 3]], initialState: 'expanded' });
    }
  });

  it('puts the extras after the primary in alphabetical order', async () => {
    const view = await withExtras({ [PRIMARY_FILE]: '{"version": 1, "subtasks": {"ACME-101": "billing-api"}}' }, {}, [EXTRA_WORKTREE_101, ADMIN_TOOLS]);
    expect(subtaskRows(view).map((row) => row.label)).toEqual(['101 billing-api', '101 admin-tools', '101 web-app', '102 web-app']);
  });

  it('puts first the primary repo the state folder saves, even when it is not the first in alphabetical order', async () => {
    const view = await withExtras({ [PRIMARY_FILE]: '{"version": 1, "subtasks": {"ACME-101": "web-app"}}' });
    expect(labelsAndIds(view)).toEqual([
      ['101 web-app', 'subtask:ACME-100/ACME-101'],
      ['101 billing-api', 'subtask:ACME-100/ACME-101:billing-api'],
      ['102 web-app', 'subtask:ACME-100/ACME-102'],
    ]);
  });

  it('gives each row its own branch, and the row Plan only to the primary', async () => {
    const [primary, row] = subtaskRows(await withExtras());
    expect(primary?.children.map((child) => [child.id, child.kind, child.label])).toEqual([
      ['branch:ACME-100/ACME-101', 'branch', 'ACME-101-late-fee'],
      ['plan:ACME-100/ACME-101', 'plan', 'Plan'],
    ]);
    expect(row?.children.map((child) => [child.id, child.kind, child.label])).toEqual([['branch:ACME-100/ACME-101:web-app', 'branch', 'ACME-101-invoice-late-fee']]);
  });

  it('gives each row the pull request of its own branch and its own changed files, in the order branch, PR, Plan, changed files', async () => {
    const listed = (branch: string, number: number): PrReading => ({
      branch,
      reading: { kind: 'list', prs: [{ number, title: `PR ${number}`, state: 'OPEN', isDraft: false, url: `https://github.example/acme/pull/${number}`, isCrossRepository: false, checks: [] }] },
    });
    const statuses = withoutPreviews([
      [billing, EXAMPLE_WORKTREES[0]?.status ?? { kind: 'failed', detail: '' }],
      [extra, { ...EXTRA_WORKTREE_101.status, localChanges: [{ path: 'src/invoice.tsx', oldPath: undefined, code: ' M' }] } as WorktreeStatus],
    ]);
    const prs = new Map([
      [billing, listed('ACME-101-late-fee', 220)],
      [extra, listed('ACME-101-invoice-late-fee', 230)],
    ]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses, prs }));
    expect(primary?.children.map((child) => [child.kind, child.label])).toEqual([
      ['branch', 'ACME-101-late-fee'],
      ['pr', 'PR #220'],
      ['plan', 'Plan'],
      ['changedFile', 'src/late-fee.test.ts'],
      ['changedFile', 'src/late-fee.ts'],
    ]);
    expect(row?.children.map((child) => [child.id, child.kind, child.label, child.file])).toEqual([
      ['branch:ACME-100/ACME-101:web-app', 'branch', 'ACME-101-invoice-late-fee', undefined],
      ['pr:ACME-100/ACME-101:web-app', 'pr', 'PR #230', undefined],
      ['changedFile:ACME-100/ACME-101:web-app/src/invoice.tsx', 'changedFile', 'src/invoice.tsx', `${extra}/src/invoice.tsx`],
    ]);
  });

  it('gives only the row of the primary the description and the color of attention when only the primary has ↓3 ●2, and each row the lines of its own copy in the tooltip', async () => {
    const statuses = withoutPreviews([
      [billing, EXAMPLE_WORKTREES[0]?.status ?? { kind: 'failed', detail: '' }],
      [extra, EXTRA_WORKTREE_101.status],
    ]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses }));
    expect(primary).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground' });
    expect(primary?.tooltip?.split('\n')).toEqual(['ACME-101 [billing-api] Calculate late fees', 'In Progress, as of 2026-11-20', '3 commits behind main', '2 files with local changes', 'Update unavailable: local changes']);
    expect(row).toMatchObject({ description: '', labelColor: undefined });
    expect(row?.tooltip?.split('\n')).toEqual(['ACME-101 [billing-api] Calculate late fees', 'In Progress, as of 2026-11-20']);
  });

  it('gives the row of the extra a tooltip with the indicators of the extra only', async () => {
    const statuses = withoutPreviews([[extra, { ...EXTRA_WORKTREE_101.status, behindDefault: 2 } as WorktreeStatus]]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses }));
    expect(primary).toMatchObject({ description: '' });
    expect(row).toMatchObject({ description: '↓2', labelColor: 'list.warningForeground' });
    expect(row?.tooltip?.split('\n').slice(2)).toEqual(['2 commits behind main']);
  });

  it('gives each row what its button Sync this repo syncs: the Sub-task and the repo of the row', async () => {
    expect(subtaskRows(await withExtras()).map((row) => [row.label, row.sync])).toEqual([
      ['101 billing-api', { kind: 'subtask', subtask: 'ACME-101', repo: 'billing-api' }],
      ['101 web-app', { kind: 'subtask', subtask: 'ACME-101', repo: 'web-app' }],
      ['102 web-app', undefined],
    ]);
  });

  it('gives the Pull of the row of the extra its own worktree and repo, and the row of the primary none, when only the extra is behind its remote branch', async () => {
    const statuses = withoutPreviews([
      [billing, EXAMPLE_WORKTREES[0]?.status ?? { kind: 'failed', detail: '' }],
      [extra, { ...EXTRA_WORKTREE_101.status, behindRemote: 2 } as WorktreeStatus],
    ]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses }));
    expect(primary).toMatchObject({ kind: 'subtask', pull: undefined });
    expect(row).toMatchObject({ kind: 'subtask.behindRemote', description: '⇣2 from remote', pull: { worktree: extra, repo: 'web-app', shortKey: '101' } });
  });

  it('puts only the row of the extra in pulling… while its worktree is pulled, and keeps the row of the primary with its indicators and its buttons', async () => {
    const statuses = withoutPreviews([
      [billing, { ...(EXAMPLE_WORKTREES[0]?.status as Extract<WorktreeStatus, { kind: 'read' }>), behindRemote: 1 }],
      [extra, { ...EXTRA_WORKTREE_101.status, behindRemote: 2 } as WorktreeStatus],
    ]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses, running: new Map([[extra, 'pull']]) }));
    expect(row).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'pulling…', pull: undefined, sync: { repo: 'web-app' } });
    expect(primary).toMatchObject({ kind: 'subtask.behindRemote', icon: 'repo', description: '↓3 ⇣1 from remote ●2', pull: { worktree: billing, repo: 'billing-api' }, sync: { repo: 'billing-api' } });
  });

  it('gives the Abort update of the row of the extra its own worktree and repo, marked as an extra, and the row of the primary none, when only the extra has a merge in progress', async () => {
    const statuses = withoutPreviews([
      [billing, EXAMPLE_WORKTREES[0]?.status ?? { kind: 'failed', detail: '' }],
      [extra, { ...EXTRA_WORKTREE_101.status, merging: true } as WorktreeStatus],
    ]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses }));
    expect(primary?.abortUpdate).toBeUndefined();
    expect(row).toMatchObject({ description: 'merging · ready to finish', abortUpdate: { worktree: extra, repo: 'web-app', shortKey: '101', extra: true } });
  });

  it('puts only the row of the extra in updating… while its Abort update runs, and keeps the row of the primary as it was', async () => {
    const statuses = withoutPreviews([
      [billing, EXAMPLE_WORKTREES[0]?.status ?? { kind: 'failed', detail: '' }],
      [extra, { ...EXTRA_WORKTREE_101.status, merging: true } as WorktreeStatus],
    ]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses, running: new Map([[extra, 'update']]) }));
    expect(row).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'updating…' });
    expect(primary).toMatchObject({ kind: 'subtask', icon: 'repo', description: '↓3 ●2' });
  });

  it('puts only the row of the primary in pulling… while its worktree is pulled, and keeps the row of the extra as it was', async () => {
    const statuses = withoutPreviews([[extra, { ...EXTRA_WORKTREE_101.status, behindRemote: 2 } as WorktreeStatus]]);
    const [primary, row] = subtaskRows(await withExtras({}, { statuses, running: new Map([[billing, 'pull']]) }));
    expect(primary).toMatchObject({ kind: 'subtask.running', description: 'pulling…' });
    expect(row).toMatchObject({ kind: 'subtask.behindRemote', icon: 'repo', description: '⇣2 from remote', pull: { worktree: extra } });
  });

  /** The rows of 101 with src/late-fee.ts changed in the primary and src/invoice.tsx in the extra. */
  async function withChangedFiles(): Promise<(Row | undefined)[]> {
    const statuses = withoutPreviews([
      [billing, EXAMPLE_WORKTREES[0]?.status ?? { kind: 'failed', detail: '' }],
      [extra, { ...EXTRA_WORKTREE_101.status, localChanges: [{ path: 'src/invoice.tsx', oldPath: undefined, code: ' M' }] } as WorktreeStatus],
    ]);
    return subtaskRows(await withExtras({}, { statuses }));
  }
  const changedFile = (row: Row | undefined, label: string): Row | undefined => row?.children.find((child) => child.kind === 'changedFile' && child.label === label);

  it('titles the diff of a changed file of the extra invoice.tsx · 101/web-app (last commit ↔ disk), and keeps late-fee.ts · 101 (last commit ↔ disk) for the primary', async () => {
    const [primary, row] = await withChangedFiles();
    expect(changedFile(row, 'src/invoice.tsx')?.diff?.title).toBe('invoice.tsx · 101/web-app (last commit ↔ disk)');
    expect(changedFile(primary, 'src/late-fee.ts')?.diff?.title).toBe('late-fee.ts · 101 (last commit ↔ disk)');
  });

  it('names the repo of the copy, web-app, and not the one of the primary, in the notice of a diff of the extra that does not open', async () => {
    const diff = changedFile((await withChangedFiles())[1], 'src/invoice.tsx')?.diff;
    expect(diff && unreadableDiff(diff, 'fatal: bad object HEAD')).toEqual({
      text: 'Could not open the diff of src/invoice.tsx in web-app (101).',
      button: 'Show output',
      outputLine: `${extra}: fatal: bad object HEAD`,
    });
  });

  it('warns about a detached HEAD in the extra, naming its repo, as it does for the primary', async () => {
    const git = createExampleGit(ROOT, [...EXAMPLE_WORKTREES, { ...EXTRA_WORKTREE_101, branch: { kind: 'detachedHead' } }]);
    const disk = createExampleDisk(ROOT, { [`${extra}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { view } = await loadStoriesView(disk, git, ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(view.warnings).toEqual([{ text: 'Detached HEAD in web-app (101).', button: 'Show output', outputLine: `${extra}: detached HEAD` }]);
  });

  it('warns that reading the branch failed in the extra, naming its repo', async () => {
    const git = createExampleGit(ROOT, [...EXAMPLE_WORKTREES, { ...EXTRA_WORKTREE_101, branch: { kind: 'failed', detail: 'fatal: bad HEAD' } }]);
    const disk = createExampleDisk(ROOT, { [`${extra}/${EXTRA_WORKTREE_101.file}`]: '' });
    const { view } = await loadStoriesView(disk, git, ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(view.warnings).toEqual([{ text: 'Reading the branch failed in web-app (101).', button: 'Show output', outputLine: `${extra}: fatal: bad HEAD` }]);
  });

  it('gives no notice with no file of the primary repos', async () => {
    expect((await withExtras()).warnings).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{ "version": 1, ', `${PRIMARY_FILE}: not valid JSON: `],
    ['an unknown version', '{"version": 2, "subtasks": {"ACME-101": "web-app"}}', `${PRIMARY_FILE}: unknown version 2`],
    ['a field of the wrong type', '{"version": 1, "subtasks": {"ACME-101": 3}}', `${PRIMARY_FILE}: the repo of ACME-101 is not text`],
  ])('warns once with the file with %s, shows the rows as if there were no file and leaves the file as it was', async (_what, text, line) => {
    const disk = createExampleDisk(ROOT, { [`${extra}/${EXTRA_WORKTREE_101.file}`]: '', [PRIMARY_FILE]: text });
    const { view } = await loadStoriesView(disk, createExampleGit(ROOT, [...EXAMPLE_WORKTREES, EXTRA_WORKTREE_101]), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(view.warnings.map((warning) => [warning.text, warning.button])).toEqual([['Could not read the primary repos.', 'Show output']]);
    expect(view.warnings[0]?.outputLine.startsWith(line)).toBe(true);
    expect(subtaskRows(view).map((row) => row.label)).toEqual(['101 billing-api', '101 web-app', '102 web-app']);
    expect(await disk.readText(PRIMARY_FILE)).toBe(text);
  });

  it('gives each row of 101 what the item Add extra repo… needs: the Sub-task, the worktree of the row, the repos of 101, primary first, and the repos the plan names', async () => {
    const [primary, row] = subtaskRows(await withExtras());
    const subtask = { key: 'ACME-101', shortKey: '101', folder: `${ROOT}/z-tickets/ACME-100/ACME-101`, title: '[billing-api] Calculate late fees', prBranch: undefined, used: ['billing-api', 'web-app'] };
    expect(primary?.addExtraRepo).toEqual({ ...subtask, repo: 'billing-api', worktree: billing, planRepos: ['billing-api', 'billing-api', 'billing-api', 'billing-api'] });
    expect(row?.addExtraRepo).toEqual({ ...subtask, repo: 'web-app', worktree: extra, planRepos: ['billing-api', 'billing-api', 'billing-api', 'billing-api'] });
  });

  it('gives nothing for the item Add extra repo… to the row of 102, which has no worktree', async () => {
    expect(subtaskRows(await withExtras())[2]).toMatchObject({ label: '102 web-app', addExtraRepo: undefined });
  });

  it('puts only the row clicked in adding admin-tools… while the Add of admin-tools runs, with nothing for its buttons and its menu, and keeps the other row of 101 as it was', async () => {
    const [primary, row] = subtaskRows(await withExtras({}, { running: new Map([[extra, { add: 'admin-tools' }]]) }));
    expect(row).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'adding admin-tools…', addExtraRepo: undefined, pull: undefined, install: undefined });
    expect(primary).toMatchObject({ kind: 'subtask', icon: 'repo', addExtraRepo: { worktree: billing } });
  });

  it('shows the one worktree left as the primary when the saved one is gone, and the saved one first again when it comes back', async () => {
    const saved = { [PRIMARY_FILE]: '{"version": 1, "subtasks": {"ACME-101": "billing-api"}}' };
    const rest = EXAMPLE_WORKTREES.filter(({ path }) => !path.endsWith('ACME-101/billing-api'));
    const disk = createExampleDisk(ROOT, { ...saved, [`${extra}/${EXTRA_WORKTREE_101.file}`]: '' }, ['z-tickets/ACME-100/ACME-101/billing-api']);
    const { view } = await loadStoriesView(disk, createExampleGit(ROOT, [...rest, EXTRA_WORKTREE_101]), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    expect(labelsAndIds(view).slice(0, 1)).toEqual([['101 web-app', 'subtask:ACME-100/ACME-101']]);
    expect(subtaskRows(await withExtras(saved)).map((row) => row.label)).toEqual(['101 billing-api', '101 web-app', '102 web-app']);
  });
});

describe('buildStoriesView, the Update on the row of a Sub-task', () => {
  const acme101 = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const acme201 = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const exampleOf = (path: string): Extract<WorktreeStatus, { kind: 'read' }> => EXAMPLE_WORKTREES.find((worktree) => path.endsWith(worktree.path))?.status as Extract<WorktreeStatus, { kind: 'read' }>;

  async function rowsWith(statuses: [string, WorktreeStatus][], given: { running?: RunningAction; unshallowing?: boolean } = {}): Promise<Row[]> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      statuses: withoutPreviews(statuses),
      ...(given.running && { running: new Map(statuses.map(([path]) => [path, given.running as RunningAction])) }),
      ...(given.unshallowing && { unshallowing: new Set(['web-app', 'billing-api']) }),
    });
    return [...subtaskRows(view, 0), ...subtaskRows(view, 1)];
  }
  const rowOf = (rows: Row[], label: string): Row | undefined => rows.find((row) => row.label === label);

  it('gives the row of ACME-201, clean and ↓5, what the Update takes, and the tooltip no line of why', async () => {
    const rows = await rowsWith([[acme201, exampleOf(acme201)]]);
    expect(rowOf(rows, '201 web-app')?.update).toEqual({ worktree: acme201, repo: 'web-app', shortKey: '201', extra: false });
    expect(rowOf(rows, '201 web-app')?.tooltip).not.toContain('Update unavailable');
  });

  it('gives the row of ACME-101, with two files staged, no Update, and the line Update unavailable: local changes at the end of its tooltip', async () => {
    const row = rowOf(await rowsWith([[acme101, exampleOf(acme101)]]), '101 billing-api');
    expect(row).toMatchObject({ description: '↓3 ●2', update: undefined });
    expect(row?.tooltip?.split('\n').at(-1)).toBe('Update unavailable: local changes');
  });

  it('puts the line of why the Update does not apply before the line of no access, which stays the last of the tooltip', async () => {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      statuses: withoutPreviews([[acme101, exampleOf(acme101)]]),
      noAccess: new Map([['billing-api', { detail: 'fatal: Authentication failed', folder: '/workspace/billing-api', output: 'fatal: Authentication failed' }]]),
    });
    expect(subtaskRows(view, 0)[0]?.tooltip?.split('\n').slice(-2)).toEqual(['Update unavailable: local changes', 'fatal: Authentication failed']);
  });

  it('gives the row of ACME-201, clean and ↓5, the Update when its repo has no access, which counts with what the last fetch left, and the tooltip no line of why', async () => {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      statuses: withoutPreviews([[acme201, exampleOf(acme201)]]),
      noAccess: new Map([['web-app', { detail: 'fatal: Authentication failed', folder: '/workspace/web-app', output: 'fatal: Authentication failed' }]]),
    });
    const row = rowOf(subtaskRows(view, 1), '201 web-app');
    expect(row?.update).toEqual({ worktree: acme201, repo: 'web-app', shortKey: '201', extra: false });
    expect(row && contextValueOf(row)).toMatch(/\.update/);
    expect(row?.tooltip?.split('\n').at(-1)).toBe('fatal: Authentication failed');
    expect(row?.tooltip).not.toContain('Update unavailable');
  });

  it('gives the Update nothing to take while an action runs on the row or its repo is in unshallowing…, and keeps the tooltip of the reading', async () => {
    for (const given of [{ running: 'pull' as const }, { unshallowing: true }]) {
      const row = rowOf(await rowsWith([[acme201, exampleOf(acme201)]], given), '201 web-app');
      expect(row).toMatchObject({ kind: 'subtask.running', update: undefined });
    }
  });
});

describe('buildStoriesView, the Commit on the row of a Sub-task', () => {
  const acme101 = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const acme201 = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  const acme202 = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;
  type Read = Extract<WorktreeStatus, { kind: 'read' }>;
  const exampleOf = (path: string): Read => EXAMPLE_WORKTREES.find((worktree) => path.endsWith(worktree.path))?.status as Read;

  async function rowsWith(statuses: [string, WorktreeStatus][], given: { running?: RunningAction; unshallowing?: boolean; noAccess?: boolean } = {}): Promise<Row[]> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      statuses: withoutPreviews(statuses),
      ...(given.running && { running: new Map(statuses.map(([path]) => [path, given.running as RunningAction])) }),
      ...(given.unshallowing && { unshallowing: new Set(['web-app', 'billing-api', 'shared-types']) }),
      ...(given.noAccess && { noAccess: new Map([['billing-api', { detail: 'fatal: Authentication failed', folder: '/workspace/billing-api', output: 'fatal: Authentication failed' }]]) }),
    });
    return [...subtaskRows(view, 0), ...subtaskRows(view, 1)];
  }
  const rowOf = (rows: Row[], label: string): Row | undefined => rows.find((row) => row.label === label);

  it('gives the row of ACME-101, with two files staged, what the Commit takes, with no done line, and the mark .commit', async () => {
    const row = rowOf(await rowsWith([[acme101, exampleOf(acme101)]]), '101 billing-api');
    expect(row?.commit).toEqual({ worktree: acme101, repo: 'billing-api', shortKey: '101', subtaskKey: 'ACME-101', doneLines: [] });
    expect(row && contextValueOf(row)).toBe('subtask.commit');
  });

  it('gives the row of ACME-202, with nothing staged, no Commit, and nothing in its tooltip about it', async () => {
    const row = rowOf(await rowsWith([[acme202, exampleOf(acme202)]]), '202 shared-types');
    expect(row?.commit).toBeUndefined();
    expect(row?.tooltip).not.toContain('Commit unavailable');
    expect(row && contextValueOf(row)).not.toContain('.commit');
  });

  it('gives the Commit the done lines of the plan tickets that are done, with the repo each names', async () => {
    const staged = { ...exampleOf(acme201), localChanges: [{ path: 'src/invoices/filters.tsx', oldPath: undefined, code: 'M ' }] };
    const row = rowOf(await rowsWith([[acme201, staged]]), '201 web-app');
    expect(row?.commit).toEqual({ worktree: acme201, repo: 'web-app', shortKey: '201', subtaskKey: 'ACME-201', doneLines: [{ number: '01', repo: 'web-app', text: '2026-11-21, ACME-201: add status filter to the invoice list' }] });
  });

  it('gives the Commit nothing to take with only changes out of the stage, a merge in progress or a detached HEAD', async () => {
    const base = exampleOf(acme101);
    for (const changes of [{ localChanges: [{ path: 'src/late-fee.ts', oldPath: undefined, code: ' M' }] }, { merging: true }, { branch: { kind: 'detachedHead' as const } }]) {
      expect(rowOf(await rowsWith([[acme101, { ...base, ...changes }]]), '101 billing-api')?.commit).toBeUndefined();
    }
  });

  it('gives the Commit nothing to take while an action runs on the row or its repo is in unshallowing…', async () => {
    for (const given of [{ running: 'pull' as const }, { unshallowing: true }]) {
      expect(rowOf(await rowsWith([[acme101, exampleOf(acme101)]], given), '101 billing-api')).toMatchObject({ kind: 'subtask.running', commit: undefined });
    }
  });

  it('gives the row of ACME-101 the icon loading~spin, the description committing…, the kind with no buttons and nothing for the Commit to take while its Commit runs, and keeps its label, color, tooltip and children', async () => {
    const before = rowOf(await rowsWith([[acme101, exampleOf(acme101)]]), '101 billing-api');
    const running = rowOf(await rowsWith([[acme101, exampleOf(acme101)]], { running: 'commit' }), '101 billing-api');
    expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'committing…', commit: undefined, pull: undefined, update: undefined });
    expect(running).toMatchObject({ label: before?.label, labelColor: before?.labelColor, tooltip: before?.tooltip, id: before?.id });
    expect(running?.children).toEqual(before?.children);
  });

  it('keeps the row in committing… when the reading no longer has a file staged, so that it leaves only when the Commit is over', async () => {
    const committed = { ...exampleOf(acme101), localChanges: [] };
    expect(rowOf(await rowsWith([[acme101, committed]], { running: 'commit' }), '101 billing-api')).toMatchObject({ kind: 'subtask.running', description: 'committing…' });
  });

  it('keeps the Commit on the row when the hooks are missing and when the repo has no access', async () => {
    const hooksMissing = { ...exampleOf(acme101), huskyCommitted: true, huskyGenerated: false };
    expect(rowOf(await rowsWith([[acme101, hooksMissing]]), '101 billing-api')?.commit).toBeDefined();
    expect(rowOf(await rowsWith([[acme101, exampleOf(acme101)]], { noAccess: true }), '101 billing-api')?.commit).toBeDefined();
  });

  it('puts the line Commit unavailable: detached HEAD after the lines of the Update and before the line of no access, on a detached HEAD with a file staged', async () => {
    const detached = { ...exampleOf(acme101), branch: { kind: 'detachedHead' as const } };
    const row = rowOf(await rowsWith([[acme101, detached]], { noAccess: true }), '101 billing-api');
    expect(row?.tooltip?.split('\n').slice(-4)).toEqual(['Update unavailable: detached HEAD', 'Update unavailable: local changes', 'Commit unavailable: detached HEAD', 'fatal: Authentication failed']);
    expect(row?.commit).toBeUndefined();
  });
});

describe('buildStoriesView, the Push on the row of a Sub-task', () => {
  const acme101 = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
  const acme201 = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
  type Read = Extract<WorktreeStatus, { kind: 'read' }>;
  const exampleOf = (path: string): Read => EXAMPLE_WORKTREES.find((worktree) => path.endsWith(worktree.path))?.status as Read;

  async function rowsWith(statuses: [string, WorktreeStatus][], given: { running?: RunningAction; unshallowing?: boolean; noAccess?: boolean } = {}): Promise<Row[]> {
    const { identity } = await loadStoriesView(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map());
    const view = buildStoriesView(identity.model, DEFAULT_STORIES_SETTINGS, identity.colors, [], {
      statuses: withoutPreviews(statuses),
      ...(given.running && { running: new Map(statuses.map(([path]) => [path, given.running as RunningAction])) }),
      ...(given.unshallowing && { unshallowing: new Set(['web-app', 'billing-api']) }),
      ...(given.noAccess && { noAccess: new Map([['web-app', { detail: 'fatal: Authentication failed', folder: '/workspace/web-app', output: 'fatal: Authentication failed' }]]) }),
    });
    return [...subtaskRows(view, 0), ...subtaskRows(view, 1)];
  }
  const rowOf = (rows: Row[], label: string): Row | undefined => rows.find((row) => row.label === label);

  it('gives the row of ACME-201, with ↑2, what the Push takes, and the mark .push last', async () => {
    const row = rowOf(await rowsWith([[acme201, exampleOf(acme201)]]), '201 web-app');
    expect(row?.push).toEqual({ worktree: acme201, repo: 'web-app', shortKey: '201', extra: false });
    expect(row && contextValueOf(row)).toBe('subtask.update.push');
  });

  it('gives the row of ACME-101, with nothing to send, no Push', async () => {
    const row = rowOf(await rowsWith([[acme101, exampleOf(acme101)]]), '101 billing-api');
    expect(row?.push).toBeUndefined();
    expect(row && contextValueOf(row)).not.toContain('.push');
  });

  it('gives the Push to a branch that is not on the remote, with no commit of its own', async () => {
    const localOnly = { ...exampleOf(acme201), unpushed: 0, localOnly: true };
    expect(rowOf(await rowsWith([[acme201, localOnly]]), '201 web-app')).toMatchObject({ description: expect.stringContaining('local only') as string, push: { worktree: acme201 } });
  });

  it('keeps the Push on the row of a repo with no access, which says no access in the description and keeps the commits it counted', async () => {
    expect(rowOf(await rowsWith([[acme201, exampleOf(acme201)]], { noAccess: true }), '201 web-app')?.push).toBeDefined();
  });

  it('gives the Push nothing to take with a merge in progress, with a shallow clone or with a detached HEAD', async () => {
    const base = exampleOf(acme201);
    for (const changes of [{ merging: true }, { shallow: true }, { branch: { kind: 'detachedHead' as const } }]) {
      expect(rowOf(await rowsWith([[acme201, { ...base, ...changes }]]), '201 web-app')?.push).toBeUndefined();
    }
  });

  it('keeps the piece ↑2 in the description of the row during a merge, with no button', async () => {
    expect(rowOf(await rowsWith([[acme201, { ...exampleOf(acme201), merging: true }]]), '201 web-app')).toMatchObject({ description: expect.stringContaining('↑2') as string, push: undefined });
  });

  it('gives the Push nothing to take while an action runs on the row or its repo is in unshallowing…', async () => {
    for (const given of [{ running: 'pull' as const }, { unshallowing: true }]) {
      expect(rowOf(await rowsWith([[acme201, exampleOf(acme201)]], given), '201 web-app')).toMatchObject({ kind: 'subtask.running', push: undefined });
    }
  });

  it('gives the row of ACME-201 the icon loading~spin, the description pushing…, the kind with no buttons and nothing for the Push to take while its Push runs, and keeps its label, color, tooltip and children', async () => {
    const before = rowOf(await rowsWith([[acme201, exampleOf(acme201)]]), '201 web-app');
    const running = rowOf(await rowsWith([[acme201, exampleOf(acme201)]], { running: 'push' }), '201 web-app');
    expect(running).toMatchObject({ kind: 'subtask.running', icon: 'loading~spin', description: 'pushing…', push: undefined, pull: undefined, update: undefined, commit: undefined });
    expect(running).toMatchObject({ label: before?.label, labelColor: before?.labelColor, tooltip: before?.tooltip, id: before?.id });
    expect(running?.children).toEqual(before?.children);
  });

  it('keeps the row in pushing… when the reading no longer has a commit to send, so that it leaves only when the Push is over', async () => {
    const pushed = { ...exampleOf(acme201), unpushed: 0 };
    expect(rowOf(await rowsWith([[acme201, pushed]], { running: 'push' }), '201 web-app')).toMatchObject({ kind: 'subtask.running', description: 'pushing…' });
  });
});
