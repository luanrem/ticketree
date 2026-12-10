import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { docLinkDescription, formatDocLinks, parseDocLinks, readDocLinks, type DocLink } from './doc-links.ts';
import type { DiskPort } from './ports.ts';

const linksOf = (entries: Record<string, DocLink>): Map<string, DocLink> => new Map(Object.entries(entries));
const LATE_FEES: DocLink = { url: 'https://docs.example/late-fees', name: 'Late fees design' };

describe('parseDocLinks', () => {
  it('reads the links of a file with version 1, by the whole key of the Story', () => {
    expect(parseDocLinks('{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":"Late fees design"}}}')).toEqual({
      kind: 'readable',
      links: linksOf({ 'ACME-100': LATE_FEES }),
    });
  });

  it('reads a link with the name in blank as it is, in blank', () => {
    expect(parseDocLinks('{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":""}}}')).toEqual({
      kind: 'readable',
      links: linksOf({ 'ACME-100': { url: 'https://docs.example/late-fees', name: '' } }),
    });
  });

  it('reads a file with no links as readable and empty', () => {
    expect(parseDocLinks('{ "version": 1, "links": {} }')).toEqual({ kind: 'readable', links: new Map() });
  });

  it.each([
    ['invalid JSON', '{ "version": 1, '],
    ['an empty file', ''],
    ['an unknown version', '{ "version": 2, "links": {} }'],
    ['no version', '{ "links": {} }'],
    ['a top level that is not an object', '[1]'],
    ['no links field', '{ "version": 1 }'],
    ['links that are not an object', '{ "version": 1, "links": ["https://docs.example/late-fees"] }'],
    ['a link that is not an object', '{ "version": 1, "links": { "ACME-100": "https://docs.example/late-fees" } }'],
    ['a link with no url', '{ "version": 1, "links": { "ACME-100": { "name": "Late fees design" } } }'],
    ['a url that is not text', '{ "version": 1, "links": { "ACME-100": { "url": 3, "name": "" } } }'],
    ['a name that is not text', '{ "version": 1, "links": { "ACME-100": { "url": "https://docs.example/late-fees", "name": 3 } } }'],
    ['a url with no http or https', '{ "version": 1, "links": { "ACME-100": { "url": "docs.example/late-fees", "name": "" } } }'],
    ['a url with no host', '{ "version": 1, "links": { "ACME-100": { "url": "https://", "name": "" } } }'],
  ])('finds %s unreadable and says why in one line', (_what, text) => {
    const reading = parseDocLinks(text);
    expect(reading.kind).toBe('unreadable');
    if (reading.kind === 'unreadable') expect(reading.detail).not.toContain('\n');
  });

  it('names the version in the detail of an unknown version', () => {
    expect(parseDocLinks('{ "version": 2, "links": {} }')).toEqual({ kind: 'unreadable', detail: 'unknown version 2' });
  });

  it('names the Story in the detail of a link that does not hold', () => {
    expect(parseDocLinks('{ "version": 1, "links": { "ACME-100": { "url": "ftp://docs.example/", "name": "" } } }')).toEqual({
      kind: 'unreadable',
      detail: 'the url of ACME-100 is not an http or https address',
    });
  });
});

describe('formatDocLinks', () => {
  it('writes text that parseDocLinks reads back as the same links', () => {
    const links = linksOf({ 'ACME-100': LATE_FEES, 'ACME-200': { url: 'https://docs.example/filters', name: '' } });
    expect(parseDocLinks(formatDocLinks(links))).toEqual({ kind: 'readable', links });
  });

  it('writes the version and the links by whole key, with a line break at the end', () => {
    expect(JSON.parse(formatDocLinks(linksOf({ 'ACME-100': LATE_FEES })))).toEqual({ version: 1, links: { 'ACME-100': LATE_FEES } });
    expect(formatDocLinks(new Map()).endsWith('\n')).toBe(true);
  });
});

describe('docLinkDescription', () => {
  it.each([
    ['no link', undefined, 'not set'],
    ['a name', LATE_FEES, 'Late fees design'],
    ['the name in blank', { url: 'https://docs.example/late-fees', name: '' }, 'docs.example'],
    ['a name of only spaces', { url: 'https://docs.example/late-fees', name: '   ' }, 'docs.example'],
    ['the name in blank and an address in capitals', { url: 'HTTPS://Docs.Example/late-fees', name: '' }, 'docs.example'],
  ])('describes %s', (_what, link, description) => {
    expect(docLinkDescription(link)).toBe(description);
  });
});

const ROOT = '/workspace/z-tickets';
const FILE = `${ROOT}/.ticketree/doc-links.json`;

describe('readDocLinks', () => {
  it('reads the links of the file in the state folder', async () => {
    const text = '{"version":1,"links":{"ACME-100":{"url":"https://docs.example/late-fees","name":"Late fees design"}}}';
    expect(await readDocLinks(createMemoryDisk({ [FILE]: text }), ROOT)).toEqual({ kind: 'readable', links: linksOf({ 'ACME-100': LATE_FEES }) });
  });

  it('takes a file that is not there as no links, with no warning', async () => {
    expect(await readDocLinks(createMemoryDisk({ [`${ROOT}/ACME-100/ticket.md`]: '' }), ROOT)).toEqual({ kind: 'readable', links: new Map() });
  });

  describe('with a file that cannot be read', () => {
    it.each([
      ['invalid JSON', '{ nope', /^\/workspace\/z-tickets\/\.ticketree\/doc-links\.json: not valid JSON: /],
      ['an unknown version', '{"version":9,"links":{}}', /^\/workspace\/z-tickets\/\.ticketree\/doc-links\.json: unknown version 9$/],
    ])('warns with the read notice for %s and leaves the file as it was', async (_what, text, line) => {
      const disk = createMemoryDisk({ [FILE]: text });
      const reading = await readDocLinks(disk, ROOT);
      expect(reading.kind).toBe('unreadable');
      if (reading.kind !== 'unreadable') return;
      expect(reading.warning).toMatchObject({ text: 'Could not read the doc links.', button: 'Show output' });
      expect(reading.warning.outputLine).toMatch(line);
      expect(await disk.readText(FILE)).toBe(text);
    });

    it('puts only the first line of the error of the disk in the output line', async () => {
      const disk: DiskPort = { ...createMemoryDisk({}), tryReadText: () => Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) };
      const reading = await readDocLinks(disk, ROOT);
      expect(reading).toEqual({
        kind: 'unreadable',
        warning: { text: 'Could not read the doc links.', button: 'Show output', outputLine: `${FILE}: EACCES: permission denied` },
      });
    });
  });
});
