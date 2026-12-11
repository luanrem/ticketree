import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { addressAnswer, docLinkAddressError, docLinkBoxes, docLinkDescription, formatDocLinks, namedDocLink, parseDocLinks, readDocLinks, saveDocLink, withDocLink, type DocLink } from './doc-links.ts';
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

  it('reads the url without the spaces around it', () => {
    expect(parseDocLinks('{"version":1,"links":{"ACME-100":{"url":" https://docs.example/late-fees ","name":"Late fees design"}}}')).toEqual({
      kind: 'readable',
      links: linksOf({ 'ACME-100': LATE_FEES }),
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
    ['a url of only spaces', '{ "version": 1, "links": { "ACME-100": { "url": "   ", "name": "" } } }'],
    ['a url that does not hold without its spaces', '{ "version": 1, "links": { "ACME-100": { "url": " docs.example/late-fees ", "name": "" } } }'],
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

  it('reads an address with spaces around it without them and with no warning, and does not write the file', async () => {
    const text = '{"version":1,"links":{"ACME-100":{"url":" https://docs.example/late-fees ","name":"Late fees design"}}}';
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: text }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await readDocLinks(disk, ROOT)).toEqual({ kind: 'readable', links: linksOf({ 'ACME-100': LATE_FEES }) });
    expect(writes).toEqual([]);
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

describe('docLinkAddressError', () => {
  it.each([
    ['https://docs.example/late-fees', undefined],
    ['http://docs.example/late-fees', undefined],
    ['HTTPS://docs.example/late-fees', undefined],
    ['  https://docs.example/late-fees  ', undefined],
    ['https://docs.example', undefined],
    ['', undefined],
    ['   ', undefined],
    ['docs.example/late-fees', 'Enter an http or https address.'],
    ['ftp://docs.example/late-fees', 'Enter an http or https address.'],
    ['https://', 'Enter an http or https address.'],
    ['http://', 'Enter an http or https address.'],
    ['https:// docs.example', 'Enter an http or https address.'],
    ['https:/docs.example', 'Enter an http or https address.'],
    ['mailto:someone@docs.example', 'Enter an http or https address.'],
  ])('answers %j with %j', (value, error) => {
    expect(docLinkAddressError(value)).toBe(error);
  });
});

describe('docLinkBoxes', () => {
  it('titles both boxes with the short key and gives the first the placeholder and no value, for a Story with no link', () => {
    expect(docLinkBoxes('ACME-100', undefined)).toEqual({
      address: { title: 'Set doc link of 100', prompt: 'Enter the address of the doc.', placeHolder: 'https://docs.example/late-fees', value: '' },
      name: { title: 'Set doc link of 100', prompt: 'Enter a name for the link, or leave it blank to use the host.', value: '' },
    });
  });

  it('fills the boxes with the address and the name of the link there is, and the name in blank stays in blank', () => {
    expect(docLinkBoxes('ACME-200', LATE_FEES)).toMatchObject({ address: { title: 'Set doc link of 200', value: 'https://docs.example/late-fees' }, name: { value: 'Late fees design' } });
    expect(docLinkBoxes('ACME-200', { url: 'https://docs.example/filters', name: '' }).name.value).toBe('');
  });
});

describe('addressAnswer', () => {
  it.each([
    ['an empty address', ''],
    ['an address of only spaces', '   '],
  ])('takes %s as removing the link, with no name to ask', (_what, text) => {
    expect(addressAnswer(text)).toEqual({ kind: 'remove' });
  });

  it('asks the name for an address, kept without the spaces around it', () => {
    expect(addressAnswer('  HTTPS://docs.example/late-fees ')).toEqual({ kind: 'askName', url: 'HTTPS://docs.example/late-fees' });
  });
});

describe('namedDocLink', () => {
  it.each([
    ['a name', 'Late fees design', 'Late fees design'],
    ['a name with spaces around it', '  Late fees design ', 'Late fees design'],
    ['the name in blank', '', ''],
    ['a name of only spaces', '   ', ''],
  ])('keeps %s without the spaces around it', (_what, name, kept) => {
    expect(namedDocLink('https://docs.example/late-fees', name)).toEqual({ url: 'https://docs.example/late-fees', name: kept });
  });
});

describe('withDocLink', () => {
  const FILTERS: DocLink = { url: 'https://docs.example/filters', name: '' };

  it('adds the link of a Story and leaves the others as they were', () => {
    expect(withDocLink(linksOf({ 'ACME-200': FILTERS }), 'ACME-100', LATE_FEES)).toEqual(linksOf({ 'ACME-200': FILTERS, 'ACME-100': LATE_FEES }));
  });

  it('changes the link a Story has', () => {
    expect(withDocLink(linksOf({ 'ACME-100': FILTERS }), 'ACME-100', LATE_FEES)).toEqual(linksOf({ 'ACME-100': LATE_FEES }));
  });

  it('removes the link of a Story and keeps the one of a Story whose folder is gone', () => {
    // ACME-900 has no folder in the Stories folder: nothing but the file knows it, and it stays for when the folder comes back.
    expect(withDocLink(linksOf({ 'ACME-100': LATE_FEES, 'ACME-900': FILTERS }), 'ACME-100', undefined)).toEqual(linksOf({ 'ACME-900': FILTERS }));
  });

  it('leaves the list empty when the last link is removed', () => {
    expect(withDocLink(linksOf({ 'ACME-100': LATE_FEES }), 'ACME-100', undefined)).toEqual(new Map());
  });

  it('does not change the links it was given', () => {
    const links = linksOf({ 'ACME-100': LATE_FEES });
    withDocLink(links, 'ACME-100', undefined);
    expect(links).toEqual(linksOf({ 'ACME-100': LATE_FEES }));
  });
});

describe('saveDocLink', () => {
  const FILTERS_TEXT = '{"version":1,"links":{"ACME-900":{"url":"https://docs.example/filters","name":""}}}';

  it('creates the state folder and the file for the first link, in the format of the file', async () => {
    const disk = createMemoryDisk({ [`${ROOT}/ACME-100/ticket.md`]: '' });
    expect(await saveDocLink(disk, ROOT, 'ACME-100', LATE_FEES)).toBeUndefined();
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, links: { 'ACME-100': { url: 'https://docs.example/late-fees', name: 'Late fees design' } } });
  });

  it('creates neither the folder nor the file to remove a link when there is no file', async () => {
    const disk = createMemoryDisk({ [`${ROOT}/ACME-100/ticket.md`]: '' });
    expect(await saveDocLink(disk, ROOT, 'ACME-100', undefined)).toBeUndefined();
    expect(await disk.isDirectory(`${ROOT}/.ticketree`)).toBe(false);
  });

  it('keeps in the file the link of a Story whose folder is gone, and gives it back when the folder comes back', async () => {
    const disk = createMemoryDisk({ [FILE]: FILTERS_TEXT });
    await saveDocLink(disk, ROOT, 'ACME-100', LATE_FEES);
    expect(await readDocLinks(disk, ROOT)).toEqual({ kind: 'readable', links: linksOf({ 'ACME-900': { url: 'https://docs.example/filters', name: '' }, 'ACME-100': LATE_FEES }) });
  });

  it('leaves the file with the list empty, and does not delete it, when the last link is removed', async () => {
    const disk = createMemoryDisk({ [FILE]: FILTERS_TEXT });
    expect(await saveDocLink(disk, ROOT, 'ACME-900', undefined)).toBeUndefined();
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, links: {} });
  });

  it('writes the address of another Story without the spaces around it, read from the file as it was', async () => {
    const disk = createMemoryDisk({ [FILE]: '{"version":1,"links":{"ACME-100":{"url":" https://docs.example/late-fees ","name":"Late fees design"}}}' });
    expect(await saveDocLink(disk, ROOT, 'ACME-200', { url: 'https://docs.example/filters', name: '' })).toBeUndefined();
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({
      version: 1,
      links: { 'ACME-100': { url: 'https://docs.example/late-fees', name: 'Late fees design' }, 'ACME-200': { url: 'https://docs.example/filters', name: '' } },
    });
  });

  it('gives the read notice and does not write a file that cannot be read', async () => {
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: '{ nope' }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await saveDocLink(disk, ROOT, 'ACME-100', LATE_FEES)).toMatchObject({ text: 'Could not read the doc links.', button: 'Show output' });
    expect(writes).toEqual([]);
  });

  it('gives the save notice with the path of the file and the first line of the error when the write fails', async () => {
    const disk: DiskPort = { ...createMemoryDisk({}), writeText: () => Promise.reject(new Error('EACCES: permission denied, open\nmore detail')) };
    expect(await saveDocLink(disk, ROOT, 'ACME-100', LATE_FEES)).toEqual({
      text: 'Could not save the doc link.',
      button: 'Show output',
      outputLine: `${FILE}: EACCES: permission denied, open`,
    });
  });
});
