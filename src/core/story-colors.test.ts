import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { DiskPort } from './ports.ts';
import { formatStoryColors, giveStoryColors, parseStoryColors, resolveStoryColors, storyColorId, type StoryColor } from './story-colors.ts';

const colorsOf = (entries: Record<string, StoryColor>): Map<string, StoryColor> => new Map(Object.entries(entries));
const given = (storyKeys: string[], known: Record<string, StoryColor> = {}): Record<string, StoryColor> =>
  Object.fromEntries(giveStoryColors(storyKeys, colorsOf(known)));

describe('giveStoryColors', () => {
  it('gives the Stories 100, 200 and 300, with nothing saved, blue, purple and teal in that order', () => {
    expect(given(['ACME-100', 'ACME-200', 'ACME-300'])).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
  });

  it('gives a fourth Story pink and a fifth Story blue again', () => {
    expect(given(['ACME-100', 'ACME-200', 'ACME-300', 'ACME-400', 'ACME-500'])).toEqual({
      'ACME-100': 'blue',
      'ACME-200': 'purple',
      'ACME-300': 'teal',
      'ACME-400': 'pink',
      'ACME-500': 'blue',
    });
  });

  it('keeps the saved color of a Story even when a Story with a lower number shows up later', () => {
    expect(given(['ACME-50', 'ACME-100'], { 'ACME-100': 'blue' })).toEqual({ 'ACME-50': 'purple', 'ACME-100': 'blue' });
  });

  it('keeps the saved color of a Story even when another open Story has the same color', () => {
    expect(given(['ACME-100', 'ACME-200'], { 'ACME-100': 'teal', 'ACME-200': 'teal' })).toEqual({ 'ACME-100': 'teal', 'ACME-200': 'teal' });
  });

  it('gives the first free color when a Story whose folder is gone leaves its color free', () => {
    const colors = given(['ACME-100', 'ACME-300', 'ACME-400', 'ACME-500'], { 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
    expect(colors['ACME-400']).toBe('purple');
    expect(colors['ACME-500']).toBe('pink');
  });

  it('gives a new Story the least used color when the four colors are in use', () => {
    const known: Record<string, StoryColor> = { 'ACME-1': 'blue', 'ACME-2': 'blue', 'ACME-3': 'purple', 'ACME-4': 'teal', 'ACME-5': 'teal', 'ACME-6': 'pink' };
    expect(given(['ACME-1', 'ACME-2', 'ACME-3', 'ACME-4', 'ACME-5', 'ACME-6', 'ACME-7'], known)['ACME-7']).toBe('purple');
  });

  it('gives a new Story the first color of the table among the least used when they tie', () => {
    const known: Record<string, StoryColor> = { 'ACME-1': 'blue', 'ACME-2': 'purple', 'ACME-3': 'teal', 'ACME-4': 'pink' };
    expect(given(['ACME-1', 'ACME-2', 'ACME-3', 'ACME-4', 'ACME-5'], known)['ACME-5']).toBe('blue');
    expect(given(['ACME-1', 'ACME-2', 'ACME-3', 'ACME-4', 'ACME-5', 'ACME-6'], known)['ACME-6']).toBe('purple');
  });

  it('does not count the color of a Story whose folder is gone as in use when the four colors are taken', () => {
    const known: Record<string, StoryColor> = { 'ACME-1': 'blue', 'ACME-2': 'purple', 'ACME-3': 'teal', 'ACME-4': 'pink', 'ACME-9': 'pink' };
    expect(given(['ACME-1', 'ACME-2', 'ACME-3', 'ACME-4', 'ACME-5'], known)['ACME-5']).toBe('blue');
  });

  it('gives back only the Stories of the reading, so the color of a Story that is gone stays out', () => {
    expect(given(['ACME-100'], { 'ACME-100': 'blue', 'ACME-200': 'purple' })).toEqual({ 'ACME-100': 'blue' });
  });

  it('gives the Story that comes back with its folder the color it had', () => {
    const known: Record<string, StoryColor> = { 'ACME-100': 'blue', 'ACME-200': 'purple' };
    expect(given(['ACME-100', 'ACME-200'], known)).toEqual(known);
  });
});

describe('storyColorId', () => {
  it('names the color of the manifest for each Story color', () => {
    expect((['blue', 'purple', 'teal', 'pink'] as const).map(storyColorId)).toEqual([
      'ticketree.storyBlue',
      'ticketree.storyPurple',
      'ticketree.storyTeal',
      'ticketree.storyPink',
    ]);
  });
});

describe('parseStoryColors', () => {
  it('reads the colors of a file with version 1', () => {
    expect(parseStoryColors('{ "version": 1, "colors": { "ACME-100": "blue", "ACME-200": "pink" } }')).toEqual({
      kind: 'readable',
      colors: colorsOf({ 'ACME-100': 'blue', 'ACME-200': 'pink' }),
    });
  });

  it('reads a file with no colors as readable and empty', () => {
    expect(parseStoryColors('{ "version": 1, "colors": {} }')).toEqual({ kind: 'readable', colors: new Map() });
  });

  it.each([
    ['invalid JSON', '{ "version": 1, '],
    ['an empty file', ''],
    ['an unknown version', '{ "version": 2, "colors": {} }'],
    ['no version', '{ "colors": {} }'],
    ['a version that is not a number', '{ "version": "1", "colors": {} }'],
    ['a top level that is not an object', '[1]'],
    ['no colors field', '{ "version": 1 }'],
    ['colors that are a list', '{ "version": 1, "colors": ["blue"] }'],
    ['a color that is not text', '{ "version": 1, "colors": { "ACME-100": 3 } }'],
    ['a color that is not one of the four', '{ "version": 1, "colors": { "ACME-100": "red" } }'],
  ])('finds %s unreadable and says why in one line', (_what, text) => {
    const reading = parseStoryColors(text);
    expect(reading.kind).toBe('unreadable');
    if (reading.kind === 'unreadable') expect(reading.detail).not.toContain('\n');
  });

  it('names the version in the detail of an unknown version', () => {
    expect(parseStoryColors('{ "version": 2, "colors": {} }')).toEqual({ kind: 'unreadable', detail: 'unknown version 2' });
  });
});

describe('formatStoryColors', () => {
  it('writes text that parseStoryColors reads back as the same colors', () => {
    const colors = colorsOf({ 'ACME-100': 'blue', 'ACME-200': 'purple' });
    expect(parseStoryColors(formatStoryColors(colors))).toEqual({ kind: 'readable', colors });
  });

  it('writes the version and the colors by whole key, with a line break at the end', () => {
    expect(JSON.parse(formatStoryColors(colorsOf({ 'ACME-100': 'blue' })))).toEqual({ version: 1, colors: { 'ACME-100': 'blue' } });
    expect(formatStoryColors(new Map()).endsWith('\n')).toBe(true);
  });
});

const ROOT = '/workspace/z-tickets';
const FILE = `${ROOT}/.ticketree/story-colors.json`;
const KEYS = ['ACME-100', 'ACME-200', 'ACME-300'];

/** The disk of the examples below, with the text of the file as it is after each call. */
function resolving(files: Record<string, string> = {}): { disk: DiskPort; saved: () => Promise<string | undefined> } {
  const disk = createMemoryDisk(files);
  return { disk, saved: () => disk.readText(FILE) };
}

describe('resolveStoryColors', () => {
  it('gives the Stories their colors and saves them in the state folder, which did not exist', async () => {
    const { disk, saved } = resolving();
    const { colors, warnings } = await resolveStoryColors(disk, ROOT, KEYS, new Map());
    expect(Object.fromEntries(colors)).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
    expect(warnings).toEqual([]);
    expect(JSON.parse((await saved()) ?? '')).toEqual({ version: 1, colors: { 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' } });
  });

  it('gives the same colors on the next reading, from the file alone', async () => {
    const { disk } = resolving();
    const first = await resolveStoryColors(disk, ROOT, KEYS, new Map());
    const second = await resolveStoryColors(disk, ROOT, KEYS, new Map());
    expect(second.colors).toEqual(first.colors);
  });

  it('does not create the state folder in a workspace with no Story', async () => {
    const { disk, saved } = resolving({ [`${ROOT}/scratch/todo.md`]: 'x' });
    const { colors, warnings } = await resolveStoryColors(disk, ROOT, [], new Map());
    expect(colors.size).toBe(0);
    expect(warnings).toEqual([]);
    expect(await saved()).toBeUndefined();
    expect((await disk.list(ROOT)).map((entry) => entry.name)).toEqual(['scratch']);
  });

  it('does not write the file again when every Story already has its color saved', async () => {
    const text = '{"version":1,"colors":{"ACME-100":"blue","ACME-200":"purple","ACME-300":"teal"}}';
    const writes: string[] = [];
    const disk: DiskPort = { ...resolving({ [FILE]: text }).disk, writeText: (path) => (writes.push(path), Promise.resolve()) };
    await resolveStoryColors(disk, ROOT, KEYS, new Map());
    expect(writes).toEqual([]);
  });

  it('keeps in the file the color of a Story whose folder is gone, and gives it back when the folder comes back', async () => {
    const { disk, saved } = resolving({ [FILE]: '{"version":1,"colors":{"ACME-100":"blue","ACME-200":"purple","ACME-300":"teal"}}' });
    const gone = await resolveStoryColors(disk, ROOT, ['ACME-100', 'ACME-300', 'ACME-400', 'ACME-500'], new Map());
    expect(Object.fromEntries(gone.colors)).toEqual({ 'ACME-100': 'blue', 'ACME-300': 'teal', 'ACME-400': 'purple', 'ACME-500': 'pink' });
    expect((JSON.parse((await saved()) ?? '') as { colors: unknown }).colors).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal', 'ACME-400': 'purple', 'ACME-500': 'pink' });

    const back = await resolveStoryColors(disk, ROOT, ['ACME-100', 'ACME-200', 'ACME-300'], new Map());
    expect(Object.fromEntries(back.colors)).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
  });

  it('gives a Story with no saved color the first color left, and leaves the saved ones alone', async () => {
    const { disk } = resolving({ [FILE]: '{"version":1,"colors":{"ACME-100":"blue"}}' });
    const { colors } = await resolveStoryColors(disk, ROOT, ['ACME-50', 'ACME-100'], new Map());
    expect(Object.fromEntries(colors)).toEqual({ 'ACME-50': 'purple', 'ACME-100': 'blue' });
  });

  it('gives no warning for a file that is not there', async () => {
    expect((await resolveStoryColors(resolving().disk, ROOT, KEYS, new Map())).warnings).toEqual([]);
  });

  describe('with a file that cannot be read', () => {
    it.each([
      ['invalid JSON', '{ nope', /^\/workspace\/z-tickets\/\.ticketree\/story-colors\.json: /],
      ['an unknown version', '{"version":9,"colors":{"ACME-100":"pink"}}', /story-colors\.json: unknown version 9$/],
    ])('warns with the read notice for %s, gives the Stories their colors in memory and leaves the file as it was', async (_what, text, line) => {
      const { disk, saved } = resolving({ [FILE]: text });
      const { colors, warnings } = await resolveStoryColors(disk, ROOT, KEYS, new Map());
      expect(Object.fromEntries(colors)).toEqual({ 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toMatchObject({ text: 'Could not read the Story colors.', button: 'Show output' });
      expect(warnings[0]?.outputLine).toMatch(line);
      expect(await saved()).toBe(text);
    });

    it('puts only the first line with text of the JSON error in the output line, when the file holds invalid JSON of two lines', async () => {
      const { disk } = resolving({ [FILE]: 'x \r\nmore' });
      const { warnings } = await resolveStoryColors(disk, ROOT, KEYS, new Map());
      expect(warnings.map((warning) => warning.outputLine)).toEqual([`${FILE}: not valid JSON: Unexpected token 'x', "x`]);
    });

    it('keeps the colors it gave, in memory, for the next reading', async () => {
      const { disk } = resolving({ [FILE]: '{ nope' });
      const first = await resolveStoryColors(disk, ROOT, KEYS, new Map());
      const second = await resolveStoryColors(disk, ROOT, ['ACME-050', ...KEYS], first.remembered);
      expect(Object.fromEntries(second.colors)).toEqual({ 'ACME-050': 'pink', 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
    });

    it('warns when the file is there but the disk cannot read it', async () => {
      const disk: DiskPort = { ...resolving().disk, tryReadText: () => Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) };
      const { colors, warnings } = await resolveStoryColors(disk, ROOT, KEYS, new Map());
      expect(colors.size).toBe(3);
      expect(warnings.map((warning) => [warning.text, warning.outputLine])).toEqual([['Could not read the Story colors.', `${FILE}: EACCES: permission denied`]]);
    });
  });

  describe('with a save that fails', () => {
    const failing = (files: Record<string, string> = {}): DiskPort => ({
      ...resolving(files).disk,
      writeText: () => Promise.reject(new Error('EACCES: permission denied, open\nmore detail')),
    });

    it('warns with the save notice and writes the path and the first line of the error for the output channel', async () => {
      const { colors, warnings } = await resolveStoryColors(failing(), ROOT, KEYS, new Map());
      expect(colors.size).toBe(3);
      expect(warnings).toEqual([{ text: 'Could not save the Story colors.', button: 'Show output', outputLine: `${FILE}: EACCES: permission denied, open` }]);
    });

    it('writes the first line with text of the error, with no space at its ends', async () => {
      const blank: DiskPort = { ...failing(), writeText: () => Promise.reject(new Error('\n  EACCES: permission denied  \r\nmore detail')) };
      const { warnings } = await resolveStoryColors(blank, ROOT, KEYS, new Map());
      expect(warnings.map((warning) => warning.outputLine)).toEqual([`${FILE}: EACCES: permission denied`]);
    });

    it('gives the same colors on the next reading, with the file still missing', async () => {
      const disk = failing();
      const first = await resolveStoryColors(disk, ROOT, KEYS, new Map());
      const second = await resolveStoryColors(disk, ROOT, ['ACME-050', ...KEYS], first.remembered);
      expect(Object.fromEntries(second.colors)).toEqual({ 'ACME-050': 'pink', 'ACME-100': 'blue', 'ACME-200': 'purple', 'ACME-300': 'teal' });
      expect(second.warnings).toHaveLength(1);
    });

    it('tries to save again at the next reading, and the file then has the colors from memory', async () => {
      const { disk, saved } = resolving();
      let broken = true;
      const flaky: DiskPort = { ...disk, writeText: (path, text) => (broken ? Promise.reject(new Error('EIO')) : disk.writeText(path, text)) };
      const first = await resolveStoryColors(flaky, ROOT, KEYS, new Map());
      broken = false;
      const second = await resolveStoryColors(flaky, ROOT, KEYS, first.remembered);
      expect(second.warnings).toEqual([]);
      expect((JSON.parse((await saved()) ?? '') as { colors: unknown }).colors).toEqual(Object.fromEntries(first.colors));
    });
  });
});
