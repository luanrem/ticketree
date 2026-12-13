import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { addStoryError, createStory, readTypedKey, storyToAdd } from './add-story.ts';
import type { DiskPort } from './ports.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { loadStoriesView } from './stories-view.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;

describe('readTypedKey, the text of the box of Add a Story', () => {
  it.each([['acme'], ['ACME-'], ['400'], ['OPS'], ['ACME 400'], ['ACME-400x'], ['-400']])('reads %j as no issue key, with the message Not an issue key. Example: ACME-400.', (text) => {
    expect(readTypedKey(text)).toEqual({ kind: 'notAKey' });
    expect(addStoryError(text)).toBe('Not an issue key. Example: ACME-400.');
    expect(storyToAdd(text)).toBeUndefined();
  });

  it.each([
    ['the empty text', ''],
    ['a text of only spaces', '   '],
  ])('reads %s as empty, with no message, and adds nothing', (_what, text) => {
    expect(readTypedKey(text)).toEqual({ kind: 'empty' });
    expect(addStoryError(text)).toBeUndefined();
    expect(storyToAdd(text)).toBeUndefined();
  });

  it.each([['ACME-400'], ['acme-400'], [' ACME-400 '], ['Acme-400'], ['\tacme-400  ']])('reads %j as ACME-400, with no message, and adds ACME-400', (text) => {
    expect(readTypedKey(text)).toEqual({ kind: 'key', key: 'ACME-400' });
    expect(addStoryError(text)).toBeUndefined();
    expect(storyToAdd(text)).toBe('ACME-400');
  });

  it('adds nothing when the box is closed with Esc', () => {
    expect(storyToAdd(undefined)).toBeUndefined();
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
