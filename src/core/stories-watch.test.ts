import { describe, expect, it } from 'vitest';
import { globMatches } from '../../sim/vscode/glob.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { readStoriesFolder } from './stories.ts';
import { readsStoriesAgain, storiesWatchPattern, storyFolderNames, storyNamesFor, type WatchedChange } from './stories-watch.ts';

const ROOT = '/workspace';

const STORY_NAMES = ['ACME-100', 'ACME-200', 'ACME-300'];

const readsAgain = (path: string, change: WatchedChange = 'changed', settings = DEFAULT_STORIES_SETTINGS, storyNames?: readonly string[]): boolean =>
  readsStoriesAgain(ROOT, `${ROOT}/${path}`, change, settings, storyNames);

/** Before the first reading, with no names, and after it, with the names of the Stories of the example data. */
const BOTH = [
  ['before the first reading', undefined],
  ['with the names of the last reading', STORY_NAMES],
] as const;

describe('the pattern of the Stories folder watcher', () => {
  it('covers the Stories folder of the settings at any depth', () => {
    expect(globMatches(storiesWatchPattern(DEFAULT_STORIES_SETTINGS), 'z-tickets/ACME-100/docs/adr/0002-x.md')).toBe(true);
    expect(globMatches(storiesWatchPattern(DEFAULT_STORIES_SETTINGS), 'z-tickets-old/ACME-100')).toBe(false);
    expect(globMatches(storiesWatchPattern({ ...DEFAULT_STORIES_SETTINGS, storiesFolder: 'work/stories' }), 'work/stories/ACME-100/ticket.md')).toBe(true);
  });
});

describe('what a change in the Stories folder reads the tree again for', () => {
  it.each([
    ['a Story folder', 'z-tickets/ACME-100'],
    ['the issue file of a Story', 'z-tickets/ACME-100/ticket.md'],
    ['a Sub-task folder', 'z-tickets/ACME-100/ACME-101'],
    ['the issue file of a Sub-task', 'z-tickets/ACME-100/ACME-101/ticket.md'],
    ['the .git entry of a worktree', 'z-tickets/ACME-100/ACME-101/billing-api/.git'],
    ['the plan folder of a Sub-task', 'z-tickets/ACME-100/ACME-101/tickets'],
    ['a plan ticket of a Sub-task', 'z-tickets/ACME-100/ACME-101/tickets/01-late-fee.md'],
    ['a plan ticket of a Story', 'z-tickets/ACME-100/tickets/01-late-fee.md'],
    ['a folder that is not a Story, which Other folders lists', 'z-tickets/scratch'],
    ['a file directly in a folder that is not a Story', 'z-tickets/scratch/notes.md'],
    ['a file directly in the state folder', 'z-tickets/.ticketree/doc-links.json'],
    ['a note directly in the Story folder', 'z-tickets/ACME-100/notes-kickoff.md'],
    ['a note in a subfolder', 'z-tickets/ACME-100/docs/adr/0002-x.md'],
    ['a note deep in a Story of the example data', 'z-tickets/ACME-100/docs/adr/0001-round-late-fees-per-invoice.md'],
    ['a subfolder of the notes', 'z-tickets/ACME-100/docs/adr'],
    ['a ticket.md in a subfolder with no issue name', 'z-tickets/ACME-100/docs/ticket.md'],
    ['a folder named as an issue deeper than the first level', 'z-tickets/ACME-100/docs/ACME-150/notes.md'],
  ])('reads it again for %s', (_what, path) => {
    for (const [, names] of BOTH) for (const change of ['created', 'changed', 'deleted'] as const) expect(readsAgain(path, change, DEFAULT_STORIES_SETTINGS, names)).toBe(true);
  });

  it('reads it again when a folder inside a Sub-task goes away, as a removed worktree does, and not when one is created: the .git entry the worktree writes is', () => {
    for (const [, names] of BOTH) {
      expect(readsAgain('z-tickets/ACME-100/ACME-101/billing-api', 'deleted', DEFAULT_STORIES_SETTINGS, names)).toBe(true);
      expect(readsAgain('z-tickets/ACME-100/ACME-101/billing-api', 'created', DEFAULT_STORIES_SETTINGS, names)).toBe(false);
    }
  });

  it.each([
    ['a code file in a worktree', 'z-tickets/ACME-100/ACME-101/billing-api/src/late-fee.ts'],
    ['a file at the top of a worktree other than .git', 'z-tickets/ACME-100/ACME-101/billing-api/package.json'],
    ['the inside of the .git folder of a worktree', 'z-tickets/ACME-100/ACME-101/billing-api/.git/index'],
    ['a file saved in a folder named as an issue that is not a Sub-task of the Story', 'z-tickets/ACME-100/ACME-150/notes.md'],
    ['a file in a subfolder of a Sub-task that is not its plan folder', 'z-tickets/ACME-100/ACME-101/docs/notes.md'],
    ['a file in a hidden folder of the Story', 'z-tickets/ACME-100/.obsidian/workspace.json'],
    ['a hidden file in a subfolder of the notes', 'z-tickets/ACME-100/docs/.DS_Store'],
    ['a file deep in a folder that is not a Story, which Other folders lists', 'z-tickets/scratch/web-app/src/index.ts'],
    ['a path deep in the state folder', 'z-tickets/.ticketree/a/b'],
    ['a file next to the Stories folder', 'src/index.ts'],
    ['a folder with a name that starts like the Stories folder', 'z-tickets-old/ACME-100'],
  ])('does not read it again for %s', (_what, path) => {
    for (const [, names] of BOTH) for (const change of ['created', 'changed'] as const) expect(readsAgain(path, change, DEFAULT_STORIES_SETTINGS, names)).toBe(false);
  });

  describe('in a folder named as an issue that the last reading did not take as a Story, such as OPS-7 in Other folders', () => {
    it.each([
      ['the folder itself', 'z-tickets/OPS-7'],
      ['its issue file', 'z-tickets/OPS-7/ticket.md'],
      ['a file directly in it', 'z-tickets/OPS-7/notes.md'],
    ])('reads it again for %s', (_what, path) => {
      for (const change of ['created', 'changed', 'deleted'] as const) expect(readsAgain(path, change, DEFAULT_STORIES_SETTINGS, STORY_NAMES)).toBe(true);
    });

    it.each([
      ['a plan ticket in it', 'z-tickets/OPS-7/tickets/01-x.md'],
      ['a file deep in it', 'z-tickets/OPS-7/docs/adr/0001-x.md'],
    ])('does not read it again for %s', (_what, path) => {
      for (const change of ['created', 'changed', 'deleted'] as const) expect(readsAgain(path, change, DEFAULT_STORIES_SETTINGS, STORY_NAMES)).toBe(false);
    });

    it('still reads it again for a note deep in a Story of the last reading', () => {
      expect(readsAgain('z-tickets/ACME-100/docs/adr/0002-x.md', 'created', DEFAULT_STORIES_SETTINGS, STORY_NAMES)).toBe(true);
    });

    it('counts it as a Story before the first reading, by its name', () => {
      expect(readsAgain('z-tickets/OPS-7/docs/adr/0001-x.md', 'created')).toBe(true);
      expect(readsAgain('z-tickets/OPS-7/tickets/01-x.md', 'created')).toBe(true);
    });
  });

  it('does not read it again for a path outside the workspace root', () => {
    expect(readsStoriesAgain(ROOT, '/other/z-tickets/ACME-100', 'created', DEFAULT_STORIES_SETTINGS)).toBe(false);
  });

  it('follows the Stories folder and the plan folder of the settings', () => {
    const settings = { ...DEFAULT_STORIES_SETTINGS, storiesFolder: 'work/stories', planFolder: 'plan' };
    expect(readsAgain('work/stories/ACME-100/ACME-101/plan/01-late-fee.md', 'changed', settings)).toBe(true);
    expect(readsAgain('work/stories/ACME-100/ACME-101/tickets/01-late-fee.md', 'changed', settings)).toBe(false);
    expect(readsAgain('z-tickets/ACME-100', 'created', settings)).toBe(false);
  });

  describe('after the plan folder of the settings changed from tickets to plan', () => {
    const settings = { ...DEFAULT_STORIES_SETTINGS, planFolder: 'plan' };
    it.each([
      ['a plan ticket saved in the new plan folder of a Sub-task', 'z-tickets/ACME-200/ACME-201/plan/01-status-filter.md', true],
      ['the new plan folder of a Sub-task', 'z-tickets/ACME-200/ACME-201/plan', true],
      ['a plan ticket saved in the old plan folder of a Sub-task', 'z-tickets/ACME-200/ACME-201/tickets/01-status-filter.md', false],
    ])('%s: %s', (_what, path, expected) => {
      for (const [, names] of BOTH) expect(readsAgain(path, 'changed', settings, names)).toBe(expected);
    });
  });
});

describe('the names of the Story folders', () => {
  it('are the last part of the folder of each Story the reading took, so OPS-7 of Other folders is not one', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(storyFolderNames(model)).toEqual(STORY_NAMES);
  });
});

describe('the names of the Story folders the watcher takes', () => {
  const read = { storiesFolder: 'z-tickets', names: STORY_NAMES };

  it('are the ones of the last reading when it read the Stories folder the watcher hears', () => {
    expect(storyNamesFor(read, 'z-tickets')).toEqual(STORY_NAMES);
  });

  it('are none, as before the first reading, when the last reading read another Stories folder', () => {
    expect(storyNamesFor(read, 'work-items')).toBeUndefined();
  });

  it('are none before the first reading', () => {
    expect(storyNamesFor(undefined, 'z-tickets')).toBeUndefined();
  });
});
