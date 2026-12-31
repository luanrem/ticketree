import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { DiskPort } from './ports.ts';
import { formatTitles, parseTitles, readTitles } from './titles.ts';

const titlesOf = (entries: Record<string, string>): Map<string, string> => new Map(Object.entries(entries));

describe('parseTitles', () => {
  it('reads the typed titles of a file with version 1, by the whole key', () => {
    expect(parseTitles('{"version":1,"titles":{"ACME-400":"Late fee rules","ACME-302":"Export totals"}}')).toEqual({
      kind: 'readable',
      titles: titlesOf({ 'ACME-400': 'Late fee rules', 'ACME-302': 'Export totals' }),
    });
  });

  it('reads a title without the spaces around it', () => {
    expect(parseTitles('{"version":1,"titles":{"ACME-400":" Late fee rules "}}')).toEqual({ kind: 'readable', titles: titlesOf({ 'ACME-400': 'Late fee rules' }) });
  });

  it.each([
    ['empty', ''],
    ['only spaces', '   '],
  ])('keeps a title that is %s as an empty one, which is readable', (_what, title) => {
    expect(parseTitles(JSON.stringify({ version: 1, titles: { 'ACME-400': title } }))).toEqual({ kind: 'readable', titles: titlesOf({ 'ACME-400': '' }) });
  });

  it('keeps a key that is not the exact key of a folder, which no Story ever finds', () => {
    expect(parseTitles('{"version":1,"titles":{"acme-400":"Late fee rules"}}')).toEqual({ kind: 'readable', titles: titlesOf({ 'acme-400': 'Late fee rules' }) });
  });

  it('reads a file with no titles as readable and empty', () => {
    expect(parseTitles('{ "version": 1, "titles": {} }')).toEqual({ kind: 'readable', titles: new Map() });
  });

  it.each([
    ['invalid JSON', '{ "version": 1, '],
    ['an empty file', ''],
    ['an unknown version', '{ "version": 2, "titles": {} }'],
    ['no version', '{ "titles": {} }'],
    ['a top level that is not an object', '[1]'],
    ['a top level that is null', 'null'],
    ['no titles field', '{ "version": 1 }'],
    ['titles that are not an object', '{ "version": 1, "titles": ["Late fee rules"] }'],
    ['titles that are null', '{ "version": 1, "titles": null }'],
    ['a title that is not text', '{ "version": 1, "titles": { "ACME-400": 3 } }'],
    ['a title that is null', '{ "version": 1, "titles": { "ACME-400": null } }'],
    ['a title that is an object', '{ "version": 1, "titles": { "ACME-400": { "title": "Late fee rules" } } }'],
  ])('finds %s unreadable and says why in one line, with no partial reading', (_what, text) => {
    const reading = parseTitles(text);
    expect(reading.kind).toBe('unreadable');
    if (reading.kind === 'unreadable') expect(reading.detail).not.toContain('\n');
  });

  it('reads nothing of a file with one good title and one that is not text', () => {
    expect(parseTitles('{ "version": 1, "titles": { "ACME-400": "Late fee rules", "ACME-302": 3 } }')).toEqual({
      kind: 'unreadable',
      detail: 'the title of ACME-302 is not text',
    });
  });

  it('names the version in the detail of an unknown version', () => {
    expect(parseTitles('{ "version": 2, "titles": {} }')).toEqual({ kind: 'unreadable', detail: 'unknown version 2' });
  });
});

describe('formatTitles', () => {
  it('writes text that parseTitles reads back as the same titles', () => {
    const titles = titlesOf({ 'ACME-400': 'Late fee rules', 'ACME-302': 'Export totals', 'acme-100': '' });
    expect(parseTitles(formatTitles(titles))).toEqual({ kind: 'readable', titles });
  });

  it('writes the version and the titles by whole key, with two spaces of indent and a line break at the end', () => {
    expect(formatTitles(titlesOf({ 'ACME-400': 'Late fee rules' }))).toBe('{\n  "version": 1,\n  "titles": {\n    "ACME-400": "Late fee rules"\n  }\n}\n');
  });

  it('writes no titles as an empty object', () => {
    expect(formatTitles(new Map())).toBe('{\n  "version": 1,\n  "titles": {}\n}\n');
  });
});

const ROOT = '/workspace/z-tickets';
const FILE = `${ROOT}/.ticketree/titles.json`;

describe('readTitles', () => {
  it('reads the titles of the file in the state folder', async () => {
    const text = '{"version":1,"titles":{"ACME-400":"Late fee rules"}}';
    expect(await readTitles(createMemoryDisk({ [FILE]: text }), ROOT)).toEqual({ kind: 'readable', titles: titlesOf({ 'ACME-400': 'Late fee rules' }) });
  });

  it('takes a file that is not there as no titles, with no warning', async () => {
    expect(await readTitles(createMemoryDisk({ [`${ROOT}/ACME-100/ticket.md`]: '' }), ROOT)).toEqual({ kind: 'readable', titles: new Map() });
  });

  it('never writes the file, whatever it holds', async () => {
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: '{"version":1,"titles":{"ACME-400":" Late fee rules "}}' }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    await readTitles(disk, ROOT);
    expect(writes).toEqual([]);
  });

  describe('with a file that cannot be read', () => {
    it.each([
      ['invalid JSON', '{ nope', /^\/workspace\/z-tickets\/\.ticketree\/titles\.json: not valid JSON: /],
      ['an unknown version', '{"version":9,"titles":{}}', /^\/workspace\/z-tickets\/\.ticketree\/titles\.json: unknown version 9$/],
    ])('warns with the read notice for %s and leaves the file as it was', async (_what, text, line) => {
      const disk = createMemoryDisk({ [FILE]: text });
      const reading = await readTitles(disk, ROOT);
      expect(reading.kind).toBe('unreadable');
      if (reading.kind !== 'unreadable') return;
      expect(reading.warning).toMatchObject({ text: 'Could not read the titles.', button: 'Show output' });
      expect(reading.warning.outputLine).toMatch(line);
      expect(await disk.readText(FILE)).toBe(text);
    });

    it('puts only the first line of the error of the disk in the output line', async () => {
      const disk: DiskPort = { ...createMemoryDisk({}), tryReadText: () => Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) };
      expect(await readTitles(disk, ROOT)).toEqual({
        kind: 'unreadable',
        warning: { text: 'Could not read the titles.', button: 'Show output', outputLine: `${FILE}: EACCES: permission denied` },
      });
    });
  });
});
