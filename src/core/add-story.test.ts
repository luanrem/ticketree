import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { addStoryError, createStory, readTypedKey, storyOfSubtask, storyToAdd, type TakenNames } from './add-story.ts';
import type { DiskEntry, DiskPort } from './ports.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { loadStoriesView } from './stories-view.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;

/** Nothing taken: an empty Stories folder and a reading with no Story. */
const NOTHING: TakenNames = { entries: [], storyKeys: [], subtaskKeys: new Map() };

describe('readTypedKey, the text of the box of Add a Story', () => {
  it.each([['acme'], ['ACME-'], ['400'], ['OPS'], ['ACME 400'], ['ACME-400x'], ['-400']])('reads %j as no issue key, with the message Not an issue key. Example: ACME-400.', (text) => {
    expect(readTypedKey(text)).toEqual({ kind: 'notAKey' });
    expect(addStoryError(text, NOTHING)).toBe('Not an issue key. Example: ACME-400.');
    expect(storyToAdd(text)).toBeUndefined();
  });

  it.each([
    ['the empty text', ''],
    ['a text of only spaces', '   '],
  ])('reads %s as empty, with no message, and adds nothing', (_what, text) => {
    expect(readTypedKey(text)).toEqual({ kind: 'empty' });
    expect(addStoryError(text, NOTHING)).toBeUndefined();
    expect(storyToAdd(text)).toBeUndefined();
  });

  it.each([['ACME-400'], ['acme-400'], [' ACME-400 '], ['Acme-400'], ['\tacme-400  ']])('reads %j as ACME-400, with no message, and adds ACME-400', (text) => {
    expect(readTypedKey(text)).toEqual({ kind: 'key', key: 'ACME-400' });
    expect(addStoryError(text, NOTHING)).toBeUndefined();
    expect(storyToAdd(text)).toBe('ACME-400');
  });

  it('adds nothing when the box is closed with Esc', () => {
    expect(storyToAdd(undefined)).toBeUndefined();
  });
});

const folder = (name: string): DiskEntry => ({ name, kind: 'directory', link: false });
const file = (name: string): DiskEntry => ({ name, kind: 'file', link: false });

/** The first level of z-tickets in the example data. */
const EXAMPLE_ENTRIES = [folder('ACME-100'), folder('ACME-200'), folder('ACME-300'), folder('OPS-7'), folder('_retro'), folder('scratch'), file('GLOSSARY.md'), folder('.ticketree')];

/** What the example data has taken: the first level of z-tickets and the last reading of the tree. */
const EXAMPLE: TakenNames = {
  entries: EXAMPLE_ENTRIES,
  storyKeys: ['ACME-100', 'ACME-200', 'ACME-300'],
  subtaskKeys: new Map([
    ['ACME-100', ['ACME-101', 'ACME-102']],
    ['ACME-200', ['ACME-201', 'ACME-202']],
    ['ACME-300', ['ACME-301']],
  ]),
};

const withEntries = (...entries: DiskEntry[]): TakenNames => ({ ...EXAMPLE, entries: [...EXAMPLE_ENTRIES, ...entries] });

describe('addStoryError, what the box of Add a Story refuses as taken', () => {
  it.each([
    ['a Story', 'ACME-100', EXAMPLE, 'ACME-100 already exists.'],
    ['a Story typed in lower case', 'acme-100', EXAMPLE, 'ACME-100 already exists.'],
    ['a file with the name of the key', 'ACME-400', withEntries(file('ACME-400')), 'ACME-400 already exists.'],
    ['a file with the name of the key in other capitals', 'ACME-400', withEntries(file('Acme-400')), 'Acme-400 already exists.'],
    ['a folder of Other folders', 'OPS-7', EXAMPLE, 'OPS-7 already exists in Other folders.'],
    ['a folder with the name of the key in other capitals', 'ACME-400', withEntries(folder('acme-400')), 'acme-400 already exists in Other folders.'],
    ['a folder the last reading has not seen yet', 'ACME-400', withEntries(folder('ACME-400')), 'ACME-400 already exists in Other folders.'],
    ['a Sub-task of the Story 100', 'ACME-101', EXAMPLE, 'ACME-101 is already in Story 100.'],
    ['a Sub-task of the Story 200', 'acme-201', EXAMPLE, 'ACME-201 is already in Story 200.'],
  ])('refuses %s: %j gives %j', (_what, text, taken, message) => {
    expect(addStoryError(text, taken)).toBe(message);
  });

  it.each([
    ['a Story before a folder in other capitals', 'ACME-100', withEntries(folder('acme-100')), 'ACME-100 already exists.'],
    ['a file before a folder', 'ACME-400', withEntries(folder('acme-400'), file('ACME-400')), 'ACME-400 already exists.'],
    ['a folder before a Sub-task', 'ACME-101', withEntries(folder('ACME-101')), 'ACME-101 already exists in Other folders.'],
    ['a file before a Sub-task', 'ACME-101', withEntries(file('acme-101')), 'acme-101 already exists.'],
    ['no key before anything taken', 'ACME 100', EXAMPLE, 'Not an issue key. Example: ACME-400.'],
  ])('takes the first rule that holds, %s', (_what, text, taken, message) => {
    expect(addStoryError(text, taken)).toBe(message);
  });

  it('refuses a Sub-task of two Stories by the first of them in the order of the tree', () => {
    const taken: TakenNames = {
      ...EXAMPLE,
      subtaskKeys: new Map([
        ['ACME-100', ['ACME-101']],
        ['ACME-200', ['ACME-201', 'ACME-500']],
        ['ACME-300', ['ACME-500']],
      ]),
    };
    expect(addStoryError('ACME-500', taken)).toBe('ACME-500 is already in Story 200.');
  });

  it('takes ACME-400, which is free, and the empty text', () => {
    expect(addStoryError('ACME-400', EXAMPLE)).toBeUndefined();
    expect(addStoryError('', EXAMPLE)).toBeUndefined();
  });

  it('refuses the Stories of the last reading when the Stories folder could not be listed', () => {
    const taken: TakenNames = { ...EXAMPLE, entries: undefined };
    expect(addStoryError('acme-100', taken)).toBe('ACME-100 already exists.');
    expect(addStoryError('ACME-101', taken)).toBe('ACME-101 is already in Story 100.');
    expect(addStoryError('ACME-400', taken)).toBeUndefined();
  });
});

describe('storyOfSubtask', () => {
  it('gives the whole key of the Story the Sub-task is in, and undefined for a key that is no Sub-task', () => {
    expect(storyOfSubtask('ACME-202', EXAMPLE.subtaskKeys)).toBe('ACME-200');
    expect(storyOfSubtask('ACME-100', EXAMPLE.subtaskKeys)).toBeUndefined();
  });
});

describe('createStory', () => {
  it('creates the folder ACME-400, empty, in the Stories folder, and gives no warning', async () => {
    const disk = createExampleDisk(ROOT);
    expect(await createStory(disk, STORIES, 'ACME-400')).toBeUndefined();
    expect(await disk.isDirectory(`${STORIES}/ACME-400`)).toBe(true);
    expect(await disk.list(`${STORIES}/ACME-400`)).toEqual([]);
  });

  it('creates the Stories folder too, with no Stories folder', async () => {
    const disk = createMemoryDisk({ [`${ROOT}/readme.md`]: 'x' });
    expect(await createStory(disk, STORIES, 'ACME-400')).toBeUndefined();
    expect(await disk.list(STORIES)).toEqual([{ name: 'ACME-400', kind: 'directory', link: false }]);
  });

  it('warns Could not create the Story ACME-400. with Show output, and the path of the folder and the first line of the error for the output channel, when the folder cannot be created', async () => {
    const disk: DiskPort = { ...createExampleDisk(ROOT), createFolder: () => Promise.reject(new Error("\n EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-400' \nmore detail")) };
    expect(await createStory(disk, STORIES, 'ACME-400')).toEqual({
      text: 'Could not create the Story ACME-400.',
      button: 'Show output',
      outputLine: "/workspace/z-tickets/ACME-400: EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-400'",
    });
  });

  it('warns Could not create the Story ACME-100. when the name is taken by the time the folder is created', async () => {
    const warning = await createStory(createExampleDisk(ROOT), STORIES, 'ACME-100');
    expect(warning?.text).toBe('Could not create the Story ACME-100.');
    expect(warning?.outputLine).toMatch(/^\/workspace\/z-tickets\/ACME-100: EEXIST/);
  });
});

describe('the color of a Story added to the example data', () => {
  const colorsOf = async (disk: DiskPort): Promise<Record<string, string>> =>
    Object.fromEntries((await loadStoriesView(disk, createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS, new Map())).identity.colors);

  it('gives the Story 400 pink, after 100, 200 and 300 have their colors, and a fifth Story blue', async () => {
    const disk = createExampleDisk(ROOT);
    expect(await colorsOf(disk)).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
    await createStory(disk, STORIES, 'ACME-400');
    expect((await colorsOf(disk))['ACME-400']).toBe('pink');
    await createStory(disk, STORIES, 'ACME-500');
    expect((await colorsOf(disk))['ACME-500']).toBe('blue');
  });

  it('keeps the Story 400 pink when the state folder is read again from scratch', async () => {
    const disk = createExampleDisk(ROOT);
    await colorsOf(disk);
    await createStory(disk, STORIES, 'ACME-400');
    await colorsOf(disk);
    // A reading with nothing remembered, as at the next window, takes the colors from story-colors.json alone.
    expect(await colorsOf(disk)).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal', 'ACME-400': 'pink' });
    expect(await disk.readText(`${STORIES}/.ticketree/story-colors.json`)).toContain('"ACME-400": "pink"');
  });
});
