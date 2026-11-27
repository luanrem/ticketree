import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { DEFAULT_STORIES_SETTINGS, type StoriesSettings } from './settings.ts';
import { readStoriesFolder } from './stories.ts';
import { buildStoriesView, loadStoriesView, type StoriesView } from './stories-view.ts';

const ROOT = '/workspace';

async function viewOf(files: Record<string, string>, settings: Partial<StoriesSettings> = {}): Promise<StoriesView> {
  const merged = { ...DEFAULT_STORIES_SETTINGS, ...settings };
  return buildStoriesView(await readStoriesFolder(createMemoryDisk(files), ROOT, merged), merged);
}

async function exampleView(settings: Partial<StoriesSettings> = {}): Promise<StoriesView> {
  const merged = { ...DEFAULT_STORIES_SETTINGS, ...settings };
  return buildStoriesView(await readStoriesFolder(createExampleDisk(ROOT), ROOT, merged), merged);
}

describe('buildStoriesView, with the example data', () => {
  it('has four rows at the first level: Story 100, Story 200, Story 300 and Other folders', async () => {
    const { rows } = await exampleView();
    expect(rows.map((row) => row.kind)).toEqual(['story', 'story', 'story', 'otherFolders']);
    expect(rows.map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', 'Other folders']);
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
      iconColor: 'charts.blue',
    });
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
    const disk = createExampleDisk(ROOT, { [`${ROOT}/z-tickets/.ticketree/colors.json`]: '{}' });
    const view = buildStoriesView(await readStoriesFolder(disk, ROOT, DEFAULT_STORIES_SETTINGS), DEFAULT_STORIES_SETTINGS);
    const labels = (rows: StoriesView['rows']): string[] => rows.flatMap((row) => [row.label, ...labels(row.children)]);
    expect(labels(view.rows)).not.toContain('.ticketree');
  });

  it('gives every row an id that does not change between readings', async () => {
    const first = await exampleView();
    const second = await exampleView();
    const ids = (rows: StoriesView['rows']): string[] => rows.flatMap((row) => [row.id, ...ids(row.children)]);
    expect(ids(first.rows)).toEqual(ids(second.rows));
    expect(ids(first.rows)).toEqual(['story:ACME-100', 'story:ACME-200', 'story:ACME-300', 'otherFolders', 'otherFolder:_retro', 'otherFolder:OPS-7', 'otherFolder:scratch']);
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

  it('gives every Story the color charts.blue, with and without an issue file, and Other folders and its folders none', async () => {
    const view = await viewOf({
      [`${ROOT}/z-tickets/ACME-400/notes.md`]: 'x',
      [`${ROOT}/z-tickets/ACME-500/ticket.md`]: '**Type:** Story\n**Summary:** Work',
      [`${ROOT}/z-tickets/scratch/todo.md`]: 'x',
    });
    const byKind = (kind: string): unknown[] => view.rows.flatMap((row) => [row, ...row.children]).filter((row) => row.kind === kind).map((row) => row.iconColor);
    expect(byKind('story')).toEqual(['charts.blue', 'charts.blue']);
    expect(byKind('otherFolders')).toEqual([undefined]);
    expect(byKind('otherFolder')).toEqual([undefined]);
  });

  it('gives a Story no arrow while Stories have no children', async () => {
    expect((await viewOf({ [`${ROOT}/z-tickets/ACME-400/`]: '' })).rows[0]).toMatchObject({ initialState: 'none', children: [] });
  });

  it('highlights as many characters as the short key has', async () => {
    const story = (await viewOf({ [`${ROOT}/z-tickets/ACME-7/`]: '', [`${ROOT}/z-tickets/ACME-12345/`]: '' })).rows;
    expect(story.map((row) => row.highlights)).toEqual([[[0, 1]], [[0, 5]]]);
  });
});

describe('buildStoriesView, the empty view', () => {
  it('has no rows and says where it looked when the Stories folder does not exist', async () => {
    expect(await viewOf({ [`${ROOT}/web-app/package.json`]: '{}' })).toEqual({ rows: [], message: 'No Stories found in z-tickets.' });
  });

  it('has no rows and the message when the Stories folder is empty', async () => {
    expect(await viewOf({ [`${ROOT}/z-tickets/`]: '' })).toEqual({ rows: [], message: 'No Stories found in z-tickets.' });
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
    const view = await loadStoriesView(createExampleDisk(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(view.rows.map((row) => row.label)).toEqual(['100 Late fees on invoices', '200 Invoice list filters', '300 Export invoices to CSV', 'Other folders']);
  });

  it('treats a workspace with no folder open as a Stories folder that does not exist', async () => {
    expect(await loadStoriesView(createExampleDisk(ROOT), undefined, DEFAULT_STORIES_SETTINGS)).toEqual({
      rows: [],
      message: 'No Stories found in z-tickets.',
    });
  });
});
