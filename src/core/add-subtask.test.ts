import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import {
  addExistingSubtask,
  addSubtaskBox,
  addSubtaskError,
  branchInRepo,
  branchKeyBox,
  branchRepoStep,
  prKeyBox,
  prKeyError,
  prKeyToAdd,
  prSubtaskKey,
  readSubtaskEntry,
  subtaskKeyError,
  subtaskToAdd,
  type AddSubtaskPorts,
  type SubtaskChoice,
  type SubtaskTaken,
} from './add-subtask.ts';
import type { DiskPort, GhPort, PrOfAddress, PrViewReading } from './ports.ts';
import { readPrBranches } from './pr-branches.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;
const URL_58 = 'https://github.example/acme/web-app/pull/58';
const PR_58 = { kind: 'pr', url: URL_58, repo: 'web-app', number: 58 } as const;

/** The ports of the registration over this disk and this gh, with no bar of progress. */
function portsOf(disk: DiskPort, gh: GhPort = createExampleGh()): AddSubtaskPorts {
  return { disk, gh, whileReading: (read) => read() };
}

/** What the example data has taken: the last reading of the tree, and the folders inside the Story the box was opened for, none hidden. */
const EXAMPLE: SubtaskTaken = {
  storyKeys: ['ACME-100', 'ACME-200', 'ACME-300'],
  subtaskKeys: new Map([
    ['ACME-100', ['ACME-101', 'ACME-102']],
    ['ACME-200', ['ACME-201', 'ACME-202']],
    ['ACME-300', ['ACME-301']],
  ]),
  otherFolders: ['_retro', 'OPS-7', 'scratch'],
  storyFolders: [],
};

describe('the box of Add existing Sub-task…', () => {
  it('is titled Add existing Sub-task to 300, with the prompt Sub-task key, pull request URL or branch, empty and with no placeholder, for the Story ACME-300', () => {
    expect(addSubtaskBox('ACME-300')).toEqual({ title: 'Add existing Sub-task to 300', prompt: 'Sub-task key, pull request URL or branch', value: '' });
  });
});

describe('readSubtaskEntry, the text of the box of Add existing Sub-task…', () => {
  it.each([['ACME-302'], [' acme-302 '], ['acme-302'], ['Acme-302'], ['\tACME-302  ']])('criterion 7: reads %j as the key ACME-302, with no message, and adds ACME-302', (text) => {
    expect(readSubtaskEntry(text)).toEqual({ kind: 'key', key: 'ACME-302' });
    expect(addSubtaskError(text, 'ACME-300', EXAMPLE)).toBeUndefined();
    expect(subtaskToAdd(text)).toEqual({ kind: 'key', key: 'ACME-302' });
  });

  it('criterion 8: takes OPS-302 in the Story ACME-300, a key of another project', () => {
    expect(addSubtaskError('OPS-302', 'ACME-300', EXAMPLE)).toBeUndefined();
    expect(subtaskToAdd('OPS-302')).toEqual({ kind: 'key', key: 'OPS-302' });
  });

  it.each([['ACME 302'], ['-302'], ['ACME-302 ACME-303'], ['export totals'], ['a..b'], ['x.lock'], ['a:b'], ['github.example/acme/web-app/pull/58']])(
    'criterion 9: refuses %j, a text that is no key, no address and no name of a branch, with Type an issue key, a pull request URL or a branch., and adds nothing',
    (text) => {
      expect(readSubtaskEntry(text)).toEqual({ kind: 'invalid' });
      expect(addSubtaskError(text, 'ACME-300', EXAMPLE)).toBe('Type an issue key, a pull request URL or a branch.');
      expect(subtaskToAdd(text)).toBeUndefined();
    },
  );

  it.each([
    ['the empty text', ''],
    ['a text of only spaces', '   '],
  ])('criterion 3: reads %s as nothing, with no message, and adds nothing', (_what, text) => {
    expect(readSubtaskEntry(text)).toEqual({ kind: 'empty' });
    expect(addSubtaskError(text, 'ACME-300', EXAMPLE)).toBeUndefined();
    expect(subtaskToAdd(text)).toBeUndefined();
  });

  it('criterion 4: adds nothing when the box is closed with Esc', () => {
    expect(subtaskToAdd(undefined)).toBeUndefined();
  });
});

describe('readSubtaskEntry, the address of a pull request typed in the box', () => {
  it.each([
    ['https://github.example/acme/web-app/pull/58'],
    ['https://github.example/acme/web-app/pull/58/files'],
    ['https://github.example/acme/web-app/pull/58#issuecomment-12'],
    ['https://github.example/acme/web-app/pull/58?w=1'],
    ['https://github.example/acme/web-app/pull/58/'],
    ['  https://github.example/acme/web-app/pull/58 \t'],
  ])('criterion 15: reads %j as the pull request #58 of web-app, at its address without what comes after the number', (text) => {
    expect(readSubtaskEntry(text)).toEqual(PR_58);
  });

  it.each([
    ['http://github.example/acme/web-app/pull/58', 'http://github.example/acme/web-app/pull/58'],
    ['HTTPS://github.example/acme/web-app/pull/58', 'https://github.example/acme/web-app/pull/58'],
    ['Http://github.example/acme/web-app/pull/58/files', 'http://github.example/acme/web-app/pull/58'],
  ])('criterion 15: reads %j, with http or a beginning in capitals, as the pull request at %s', (text, url) => {
    expect(readSubtaskEntry(text)).toEqual({ ...PR_58, url });
  });

  it('criterion 15: takes the address of any site, a company GitHub with a port too', () => {
    expect(readSubtaskEntry('https://git.example.com:8443/billing/payments-api/pull/7')).toEqual({
      kind: 'pr',
      url: 'https://git.example.com:8443/billing/payments-api/pull/7',
      repo: 'payments-api',
      number: 7,
    });
  });

  it.each([
    ['an address without the number of a pull request', 'https://github.example/acme/web-app/pull/'],
    ['an address without anything after pull', 'https://github.example/acme/web-app/pull'],
    ['an address of another page', 'https://github.example/acme/web-app/issues/58'],
    ['an address without http:// nor https://', 'github.example/acme/web-app/pull/58'],
    ['an address of another scheme', 'ftp://github.example/acme/web-app/pull/58'],
    ['an address without owner', 'https://github.example/web-app/pull/58'],
    ['an address with a number followed by letters', 'https://github.example/acme/web-app/pull/58abc'],
    ['an address followed by another word', 'https://github.example/acme/web-app/pull/58 ACME-201'],
  ])('criterion 15: refuses %s as the criterion 9 does', (_what, text) => {
    expect(readSubtaskEntry(text)).toEqual({ kind: 'invalid' });
    expect(addSubtaskError(text, 'ACME-200', EXAMPLE)).toBe('Type an issue key, a pull request URL or a branch.');
  });

  it('criterion 15: takes the address of a pull request with no message, and adds the pull request at its address', () => {
    expect(addSubtaskError('https://github.example/acme/web-app/pull/58/files', 'ACME-200', EXAMPLE)).toBeUndefined();
    expect(subtaskToAdd(' https://github.example/acme/web-app/pull/58/files ')).toEqual(PR_58);
  });
});

describe('readSubtaskEntry, the address of a branch typed in the box', () => {
  const ADDRESS = 'https://github.example/acme/billing-api/tree/';
  const branch = (name: string, key: string | undefined, repo = 'billing-api') => ({ kind: 'branch', repo, branch: name, key }) as const;

  it.each([
    ['a branch with no key', `${ADDRESS}export-totals`, branch('export-totals', undefined)],
    ['a branch with the key at its start', `${ADDRESS}ACME-302-export-totals`, branch('ACME-302-export-totals', 'ACME-302')],
    ['a branch with slashes, the key in lower case', `${ADDRESS}feature/acme-302-export`, branch('feature/acme-302-export', 'ACME-302')],
    ['a branch that goes on with a folder', `${ADDRESS}export-totals/src/app`, branch('export-totals/src/app', undefined)],
    ['a slash at the end', `${ADDRESS}export-totals/`, branch('export-totals', undefined)],
    ['a question mark and what follows it', `${ADDRESS}export-totals?tab=readme`, branch('export-totals', undefined)],
    ['a hash and what follows it', `${ADDRESS}export-totals#readme`, branch('export-totals', undefined)],
    ['a slash, a question mark and a hash at the end', `${ADDRESS}export-totals/?a=1#b`, branch('export-totals', undefined)],
    ['the spaces around the address', `  ${ADDRESS}export-totals\t`, branch('export-totals', undefined)],
    ['a code %XX of the branch', `${ADDRESS}relat%C3%B3rio`, branch('relatório', undefined)],
    ['a code %2F of the branch, a slash', `${ADDRESS}export%2Ftotals`, branch('export/totals', undefined)],
    ['http and a beginning in capitals', `HTTP://github.example/acme/billing-api/tree/export-totals`, branch('export-totals', undefined)],
    ['a site with a port', 'https://git.example.com:8443/billing/payments-api/tree/ACME-302-pay', branch('ACME-302-pay', 'ACME-302', 'payments-api')],
    ['a repo out of the Reference list', 'https://github.example/acme/payments-api/tree/export-totals', branch('export-totals', undefined, 'payments-api')],
    ['a key made of a word, a hyphen and a number', `${ADDRESS}fix-totals-2`, branch('fix-totals-2', 'TOTALS-2')],
    ['a dot before the first slash of the branch, which the address carries', `${ADDRESS}v1.2/fix`, branch('v1.2/fix', undefined)],
  ])('reads %s, %j, as the branch in the repo and its key', (_what, text, entry) => {
    expect(readSubtaskEntry(text)).toEqual(entry);
  });

  it.each([
    ['no branch after tree', `${ADDRESS}`],
    ['only a slash after tree', `${ADDRESS}/`],
    ['nothing after tree', 'https://github.example/acme/billing-api/tree'],
    ['only a question mark after tree', `${ADDRESS}?tab=readme`],
    ['a branch git does not take: a space as %20', `${ADDRESS}export%20totals`],
    ['a branch git does not take: two dots', `${ADDRESS}a..b`],
    ['a branch git does not take: .lock at the end', `${ADDRESS}export-totals.lock`],
    ['a branch git does not take: a colon as %3A', `${ADDRESS}a%3Ab`],
    ['a branch git does not take: two slashes', `${ADDRESS}a//b`],
    ['a branch git does not take: a hyphen at the start', `${ADDRESS}-x`],
    ['a code %XX that is not one', `${ADDRESS}export%ZZtotals`],
    ['a slash at the end of a branch that ends with a slash too: %2F', `${ADDRESS}export-totals%2F`],
    ['an address without http:// nor https://', 'github.example/acme/billing-api/tree/export-totals'],
    ['an address of another scheme', 'ftp://github.example/acme/billing-api/tree/export-totals'],
    ['an address without owner', 'https://github.example/billing-api/tree/export-totals'],
    ['an address of another page', 'https://github.example/acme/billing-api/blob/export-totals'],
    ['an address followed by another word', `${ADDRESS}export-totals ACME-302`],
  ])('refuses %s as invalid', (_what, text) => {
    expect(readSubtaskEntry(text)).toEqual({ kind: 'invalid' });
    expect(addSubtaskError(text, 'ACME-300', EXAMPLE)).toBe('Type an issue key, a pull request URL or a branch.');
    expect(subtaskToAdd(text)).toBeUndefined();
  });

  it('reads the address of a pull request as a pull request, before the address of a branch', () => {
    expect(readSubtaskEntry('https://github.example/acme/web-app/pull/58')).toEqual(PR_58);
  });

  it('reads ACME-302 as the key, and not as a branch', () => {
    expect(readSubtaskEntry('ACME-302')).toEqual({ kind: 'key', key: 'ACME-302' });
  });

  it('takes the address of a branch with a free key, or with none, with no message, and adds it', () => {
    expect(addSubtaskError(`${ADDRESS}ACME-302-export-totals`, 'ACME-300', EXAMPLE)).toBeUndefined();
    expect(addSubtaskError(`${ADDRESS}export-totals`, 'ACME-300', EXAMPLE)).toBeUndefined();
    expect(subtaskToAdd(` ${ADDRESS}ACME-302-export-totals `)).toEqual(branch('ACME-302-export-totals', 'ACME-302'));
    expect(subtaskToAdd(`${ADDRESS}export-totals`)).toEqual(branch('export-totals', undefined));
  });

  it.each([
    ['the Story itself', 'ACME-300', 'ACME-300-export', 'ACME-300 is the Story itself.'],
    ['already in this Story', 'ACME-300', 'ACME-301-export', 'ACME-301 is already in this Story.'],
    ['in another Story', 'ACME-100', 'acme-201-export', 'ACME-201 is already in Story 200.'],
    ['a Story', 'ACME-100', 'feature/ACME-200-export', 'ACME-200 is a Story.'],
    ['in Other folders', 'ACME-100', 'OPS-7-export', 'OPS-7 already exists in Other folders.'],
  ])('refuses under the box a key read from the branch that is %s, with the phrase of the key typed', (_what, storyKey, name, message) => {
    expect(addSubtaskError(`${ADDRESS}${name}`, storyKey, EXAMPLE)).toBe(message);
  });

  it('refuses a key read from the branch that already has a folder in this Story', () => {
    expect(addSubtaskError(`${ADDRESS}ACME-302-export`, 'ACME-300', { ...EXAMPLE, storyFolders: ['ACME-302'] })).toBe('ACME-302 already has a folder in this Story.');
  });

  it('refuses the address of the branch of ACME-301, which the Story 300 already has by its key, with ACME-301 is already in this Story.', () => {
    expect(addSubtaskError(`${ADDRESS}ACME-301-export-totals`, 'ACME-300', EXAMPLE)).toBe('ACME-301 is already in this Story.');
  });

  it('takes a branch with no key in its name whatever the Stories have', () => {
    expect(addSubtaskError(`${ADDRESS}export-totals`, 'ACME-300', { ...EXAMPLE, storyFolders: ['export-totals'] })).toBeUndefined();
  });
});

describe('readSubtaskEntry, the name of a branch typed in the box', () => {
  const named = (name: string, key: string | undefined) => ({ kind: 'branch', repo: undefined, branch: name, key }) as const;

  it.each([
    ['a name with no key', 'export-totals', named('export-totals', undefined)],
    ['a name with the key in capitals at its start', 'ACME-302-export', named('ACME-302-export', 'ACME-302')],
    ['a name with the key in lower case, kept as typed', 'acme-302-export', named('acme-302-export', 'ACME-302')],
    ['a name with a folder', 'feature/acme-302-export', named('feature/acme-302-export', 'ACME-302')],
    ['a name in capitals, kept as typed', 'Export-Totals', named('Export-Totals', undefined)],
    ['a name with the spaces around it', '  export-totals\t', named('export-totals', undefined)],
    ['a name that goes on after a key, ACME-302x', 'ACME-302x', named('ACME-302x', 'ACME-302')],
    ['a name of a word, a hyphen and a number', 'fix-totals-2', named('fix-totals-2', 'TOTALS-2')],
    ['a word, which is no key but is a branch', 'acme', named('acme', undefined)],
    ['a name with a dot and no slash', 'release-1.2', named('release-1.2', 'RELEASE-1')],
    ['a name with a dot after the first slash', 'feature/v1.2-fix', named('feature/v1.2-fix', undefined)],
  ])('reads %s, %j, as a branch with no repo', (_what, text, entry) => {
    expect(readSubtaskEntry(text)).toEqual(entry);
  });

  it.each([
    ['the key ACME-302', 'ACME-302', { kind: 'key', key: 'ACME-302' }],
    ['the key in lower case, acme-302', 'acme-302', { kind: 'key', key: 'ACME-302' }],
  ])('story 20: reads %s as a key, and not as a branch', (_what, text, entry) => {
    expect(readSubtaskEntry(text)).toEqual(entry);
  });

  it.each([
    ['export totals', 'a space'],
    ['a..b', 'two dots'],
    ['x.lock', '.lock at the end'],
    ['a:b', 'a colon'],
    ['a//b', 'two slashes'],
    ['/a', 'a slash at the start'],
    ['-x', 'a hyphen at the start'],
    ['a~b', 'a tilde'],
    ['HEAD', 'HEAD'],
    ['github.example/acme/web-app/pull/58', 'an address with no http:// nor https://, of a pull request'],
    ['github.example/acme/billing-api/tree/export-totals', 'an address with no http:// nor https://, of a branch'],
    ['https://github.example/acme/web-app/issues/58', 'an address of another page'],
    ['ftp://github.example/acme/billing-api/tree/export-totals', 'an address of another scheme'],
    ['github.example/acme/web-app/issues/58', 'an address with no http:// nor https://, of another page'],
    ['github.example/acme/web-app/blob/main/README.md', 'an address with no http:// nor https://, of a file'],
    ['github.example/acme/web-app', 'a site and a repo, with no http:// nor https://'],
    ['www.github.example/acme', 'a site with www and an owner, with no http:// nor https://'],
    ['v1.2/fix', 'a dot before the first slash'],
    [' github.example/acme/web-app/issues/58 ', 'an address with no http:// nor https://, with spaces around it'],
    ['acme/web-app/pull/58', 'a pull address with no site, which has no dot'],
  ])('story 21: refuses %j, with %s, with Type an issue key, a pull request URL or a branch.', (text) => {
    expect(readSubtaskEntry(text)).toEqual({ kind: 'invalid' });
    expect(addSubtaskError(text, 'ACME-300', EXAMPLE)).toBe('Type an issue key, a pull request URL or a branch.');
    expect(subtaskToAdd(text)).toBeUndefined();
  });

  it.each([['export-totals'], ['acme-302-export'], ['feature/acme-302-export'], ['release-1.2'], ['feature/v1.2-fix']])('takes %j with no message, and asks the repo', (text) => {
    expect(addSubtaskError(text, 'ACME-300', EXAMPLE)).toBeUndefined();
    expect(subtaskToAdd(text)).toMatchObject({ kind: 'pickRepo', branch: text });
  });

  it('takes a name with a free key, or with none, with no message', () => {
    expect(addSubtaskError('export-totals', 'ACME-300', EXAMPLE)).toBeUndefined();
    expect(addSubtaskError('acme-302-export', 'ACME-300', EXAMPLE)).toBeUndefined();
  });

  it('story 23: takes a name with no key whatever the Stories have', () => {
    expect(addSubtaskError('export-totals', 'ACME-300', { ...EXAMPLE, storyFolders: ['export-totals'] })).toBeUndefined();
  });

  it.each([
    ['the Story itself', 'ACME-300', 'acme-300-export', 'ACME-300 is the Story itself.'],
    ['already in this Story', 'ACME-300', 'ACME-301-export', 'ACME-301 is already in this Story.'],
    ['in another Story', 'ACME-100', 'acme-201-export', 'ACME-201 is already in Story 200.'],
    ['a Story', 'ACME-100', 'feature/ACME-200-export', 'ACME-200 is a Story.'],
    ['in Other folders', 'ACME-100', 'OPS-7-export', 'OPS-7 already exists in Other folders.'],
  ])('story 23: refuses under the box a key read from the name that is %s, before any picker of the repo', (_what, storyKey, name, message) => {
    expect(addSubtaskError(name, storyKey, EXAMPLE)).toBe(message);
  });

  it('story 23: refuses a key read from the name that already has a folder in this Story', () => {
    expect(addSubtaskError('acme-302-export', 'ACME-300', { ...EXAMPLE, storyFolders: ['ACME-302'] })).toBe('ACME-302 already has a folder in this Story.');
  });

  it('asks the repo of a name, with its key, for the name typed', () => {
    expect(subtaskToAdd(' export-totals ')).toEqual({ kind: 'pickRepo', branch: 'export-totals', key: undefined });
    expect(subtaskToAdd('acme-302-export')).toEqual({ kind: 'pickRepo', branch: 'acme-302-export', key: 'ACME-302' });
  });
});

describe('the picker of the repo of a branch typed with no address', () => {
  it('stories 15 and 16: is titled Add existing Sub-task to 300, with the help text Pick the repo of export-totals, and an item for each repo of the list in order, with no description', () => {
    expect(branchRepoStep('ACME-300', 'export-totals', ['web-app', 'billing-api', 'Admin-tools'])).toEqual({
      title: 'Add existing Sub-task to 300',
      help: 'Pick the repo of export-totals',
      options: [
        { label: 'Admin-tools', description: '' },
        { label: 'billing-api', description: '' },
        { label: 'web-app', description: '' },
      ],
    });
  });

  it('story 19: has no item for an empty list, and the same title and help text', () => {
    expect(branchRepoStep('ACME-300', 'export-totals', [])).toEqual({ title: 'Add existing Sub-task to 300', help: 'Pick the repo of export-totals', options: [] });
  });

  it('story 18: puts the repo chosen in the branch typed, as the address of the branch does, with its key', () => {
    expect(branchInRepo({ kind: 'pickRepo', branch: 'export-totals', key: undefined }, 'billing-api')).toEqual({ kind: 'branch', repo: 'billing-api', branch: 'export-totals', key: undefined });
    expect(branchInRepo({ kind: 'pickRepo', branch: 'acme-302-export', key: 'ACME-302' }, 'billing-api')).toEqual({ kind: 'branch', repo: 'billing-api', branch: 'acme-302-export', key: 'ACME-302' });
  });
});

describe('prSubtaskKey, the key of the Sub-task of a pull request', () => {
  it.each([
    ['a branch with a key', 'ACME-201-invoice-filters', 'ACME-201: filter the invoice list', 'ACME-201'],
    ['a branch in lower case', 'acme-201-invoice-filters', 'Filter the invoice list', 'ACME-201'],
    ['a branch with the key after a folder', 'feature/acme-201-invoice-filters', '', 'ACME-201'],
    ['the key of the branch before another one of the title', 'ACME-201-invoice-filters', 'ACME-999: filter the invoice list', 'ACME-201'],
    ['a branch without key and a title with one', 'invoice-filters', 'ACME-201: filter the invoice list', 'ACME-201'],
    ['a branch without key and a title in lower case', 'invoice-filters', 'acme-201 filter the invoice list', 'ACME-201'],
    ['a branch with more than one key', 'ACME-201-ACME-202-filters', 'Filters', 'ACME-201'],
    ['a title with more than one key', 'filters', 'OPS-7 and ACME-201: filters', 'OPS-7'],
    ['a branch of a word, a hyphen and a number', 'fix-totals-2', 'Fix totals', 'TOTALS-2'],
  ])('criterion 20: gives, for %s, %s and %j, the key %s', (_what, branch, title, key) => {
    expect(prSubtaskKey(branch, title)).toBe(key);
  });

  it('criterion 20: gives no key for the branch fix-totals and the title Fix totals', () => {
    expect(prSubtaskKey('fix-totals', 'Fix totals')).toBeUndefined();
  });
});

describe('subtaskKeyError, the key that is taken', () => {
  it.each([
    ['ACME-101', 'ACME-100', EXAMPLE, 'ACME-101 is already in this Story.'],
    ['ACME-201', 'ACME-100', EXAMPLE, 'ACME-201 is already in Story 200.'],
    ['ACME-100', 'ACME-100', EXAMPLE, 'ACME-100 is the Story itself.'],
    ['ACME-200', 'ACME-100', EXAMPLE, 'ACME-200 is a Story.'],
    ['OPS-7', 'ACME-100', EXAMPLE, 'OPS-7 already exists in Other folders.'],
    ['ACME-302', 'ACME-300', { ...EXAMPLE, storyFolders: ['ACME-301', 'ACME-302'] }, 'ACME-302 already has a folder in this Story.'],
  ])('criteria 10 and 11: refuses %s in the Story %s with the message', (key, storyKey, taken, message) => {
    expect(subtaskKeyError(key, storyKey, taken)).toBe(message);
  });

  it.each([
    ['acme-101', 'ACME-101 is already in this Story.'],
    ['acme-201', 'ACME-201 is already in Story 200.'],
    ['acme-100', 'ACME-100 is the Story itself.'],
    ['acme-200', 'ACME-200 is a Story.'],
    ['ops-7', 'OPS-7 already exists in Other folders.'],
  ])('refuses %s typed in lower case in the Story ACME-100 as in capitals', (text, message) => {
    expect(addSubtaskError(text, 'ACME-100', EXAMPLE)).toBe(message);
  });

  it('refuses ACME-302 when the hidden folder in the Story is acme-302, in other capitals', () => {
    expect(subtaskKeyError('ACME-302', 'ACME-300', { ...EXAMPLE, storyFolders: ['acme-302'] })).toBe('ACME-302 already has a folder in this Story.');
  });

  it('refuses a key in Other folders in other capitals, ops-7 on the disk', () => {
    expect(subtaskKeyError('OPS-7', 'ACME-100', { ...EXAMPLE, otherFolders: ['ops-7'] })).toBe('OPS-7 already exists in Other folders.');
  });

  it('says the Sub-task of this Story before its folder, which the Story folder lists too', () => {
    expect(subtaskKeyError('ACME-301', 'ACME-300', { ...EXAMPLE, storyFolders: ['ACME-301'] })).toBe('ACME-301 is already in this Story.');
  });

  it('says this Story before another one when the same key is a Sub-task of both', () => {
    const subtaskKeys = new Map([...EXAMPLE.subtaskKeys, ['ACME-300', ['ACME-201']]]);
    expect(subtaskKeyError('ACME-201', 'ACME-300', { ...EXAMPLE, subtaskKeys })).toBe('ACME-201 is already in this Story.');
  });

  it('takes ACME-302 in the Story ACME-300 when nothing has it', () => {
    expect(subtaskKeyError('ACME-302', 'ACME-300', EXAMPLE)).toBeUndefined();
  });
});

describe('addExistingSubtask by the key', () => {
  it('criterion 5: creates the folder ACME-302, empty, in the folder of ACME-300', async () => {
    const disk = createExampleDisk(ROOT);
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', { kind: 'key', key: 'ACME-302' }, EXAMPLE)).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(await disk.isDirectory(`${STORIES}/ACME-300/ACME-302`)).toBe(true);
    expect(await disk.list(`${STORIES}/ACME-300/ACME-302`)).toEqual([]);
  });

  it('criterion 27: warns Could not create the folder of ACME-302. with Show output, and the path of the folder and the first line of the error for the output channel, when the folder cannot be created', async () => {
    const disk: DiskPort = { ...createExampleDisk(ROOT), createFolder: () => Promise.reject(new Error("\n EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-300/ACME-302' \nmore detail")) };
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', { kind: 'key', key: 'ACME-302' }, EXAMPLE)).toEqual({
      kind: 'warning',
      warning: {
        text: 'Could not create the folder of ACME-302.',
        button: 'Show output',
        outputLine: "/workspace/z-tickets/ACME-300/ACME-302: EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-300/ACME-302'",
      },
    });
  });

  it('criterion 27: warns Could not create the folder of ACME-402. and creates nothing when the folder of the Story is gone', async () => {
    const disk = createExampleDisk(ROOT);
    const result = await addExistingSubtask(portsOf(disk), STORIES, 'ACME-400', { kind: 'key', key: 'ACME-402' }, EXAMPLE);
    expect(result).toMatchObject({ kind: 'warning', warning: { text: 'Could not create the folder of ACME-402.', button: 'Show output' } });
    expect(result.kind === 'warning' && result.warning.outputLine).toMatch(/^\/workspace\/z-tickets\/ACME-400\/ACME-402: ENOENT/);
    expect(await disk.isDirectory(`${STORIES}/ACME-400`)).toBe(false);
  });

  it('criterion 27: warns Could not create the folder of ACME-301. when the name is taken by the time the folder is created', async () => {
    const result = await addExistingSubtask(portsOf(createExampleDisk(ROOT)), STORIES, 'ACME-300', { kind: 'key', key: 'ACME-301' }, EXAMPLE);
    expect(result.kind === 'warning' && result.warning.outputLine).toMatch(/^\/workspace\/z-tickets\/ACME-300\/ACME-301: EEXIST/);
  });
});

describe('the second box, the key of a pull request with none', () => {
  const SAVED = { repo: 'web-app', branch: 'fix-totals' };

  it('criterion 21: is titled Add existing Sub-task to 200, with the prompt No issue key in pull request #58. Type the Sub-task key., empty', () => {
    expect(prKeyBox('ACME-200', 58)).toEqual({ title: 'Add existing Sub-task to 200', prompt: 'No issue key in pull request #58. Type the Sub-task key.', value: '' });
  });

  it('is titled Add existing Sub-task to 300, with the prompt No issue key in branch export-totals. Type the Sub-task key., empty, for the address of a branch', () => {
    expect(branchKeyBox('ACME-300', 'export-totals')).toEqual({ title: 'Add existing Sub-task to 300', prompt: 'No issue key in branch export-totals. Type the Sub-task key.', value: '' });
  });

  it.each([['acme'], ['ACME 201'], ['https://github.example/acme/web-app/pull/58']])('criterion 21: refuses %j, which is no key, with Enter an issue key, like ACME-123., and adds nothing', (text) => {
    expect(prKeyError(text, 'ACME-200', EXAMPLE)).toBe('Enter an issue key, like ACME-123.');
    expect(prKeyToAdd(text, SAVED)).toBeUndefined();
  });

  it.each([
    ['ACME-202', 'ACME-202 is already in this Story.'],
    ['ACME-101', 'ACME-101 is already in Story 100.'],
    ['ACME-200', 'ACME-200 is the Story itself.'],
    ['acme-300', 'ACME-300 is a Story.'],
    ['OPS-7', 'OPS-7 already exists in Other folders.'],
  ])('criterion 21: refuses %s, a key that is taken, as the first box does', (text, message) => {
    expect(prKeyError(text, 'ACME-200', EXAMPLE)).toBe(message);
  });

  it('criterion 21: takes acme-203 with no message, and adds ACME-203 with the repo and the branch of the pull request', () => {
    expect(prKeyError(' acme-203 ', 'ACME-200', EXAMPLE)).toBeUndefined();
    expect(prKeyToAdd(' acme-203 ', SAVED)).toEqual({ kind: 'prKey', key: 'ACME-203', saved: SAVED });
  });

  it.each([
    ['Esc', undefined],
    ['the empty box confirmed', ''],
    ['a box of only spaces confirmed', '  '],
  ])('adds nothing with %s, and shows no message for an empty box', (_what, answer) => {
    expect(prKeyToAdd(answer, SAVED)).toBeUndefined();
    if (answer !== undefined) expect(prKeyError(answer, 'ACME-200', EXAMPLE)).toBeUndefined();
  });
});

describe('addExistingSubtask by the address of a pull request', () => {
  const FILE = `${STORIES}/.ticketree/pr-branches.json`;
  const STORY_200 = '**Type:** Story\n**Summary:** Invoice list filters\n';
  /** What is taken with the Story 200 and no Sub-task 201: the example data less ACME-201. */
  const WITHOUT_201: SubtaskTaken = { ...EXAMPLE, subtaskKeys: new Map([...EXAMPLE.subtaskKeys, ['ACME-200', ['ACME-202']]]) };

  /** A gh that passes every call on to the gh it wraps, and records the name of the method and the arguments of each. */
  function recordingGh(base: GhPort): { gh: GhPort; calls: unknown[][] } {
    const calls: unknown[][] = [];
    const gh = new Proxy(base, {
      get: (target, name: string) => (...args: unknown[]) => {
        calls.push([name, ...args]);
        return (target[name as keyof GhPort] as (...all: unknown[]) => unknown)(...args);
      },
    });
    return { gh, calls };
  }

  /** A gh that reads every address as this pull request, of the repo itself unless it says it comes from a fork. */
  function ghOf(pr: Omit<PrOfAddress, 'fork'> & Partial<Pick<PrOfAddress, 'fork'>>): GhPort {
    return { ...createExampleGh(), readPr: (): Promise<PrViewReading> => Promise.resolve({ kind: 'pr', pr: { fork: false, ...pr } }) };
  }

  /** The Story 200 without the Sub-task 201, and these files more. */
  function story200(more: Record<string, string> = {}): { files: Record<string, string>; disk: DiskPort } {
    const files: Record<string, string> = { [`${STORIES}/ACME-200/ticket.md`]: STORY_200, ...more };
    return { files, disk: createMemoryDisk(files) };
  }

  it('criteria 17 and 18: creates the folder ACME-201 in the Story 200 and saves web-app and ACME-201-invoice-filters for it, from the recorded pull request #58, with no network', async () => {
    const { disk } = story200();
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-200', PR_58, WITHOUT_201)).toEqual({ kind: 'created', key: 'ACME-201' });
    expect(await disk.isDirectory(`${STORIES}/ACME-200/ACME-201`)).toBe(true);
    expect(await disk.list(`${STORIES}/ACME-200/ACME-201`)).toEqual([]);
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-201', { repo: 'web-app', branch: 'ACME-201-invoice-filters' }]]) });
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-201': { repo: 'web-app', branch: 'ACME-201-invoice-filters' } } });
  });

  it('criterion 17: keeps the repo and the branch when the state folder is read again from nothing', async () => {
    const { disk } = story200();
    await addExistingSubtask(portsOf(disk), STORIES, 'ACME-200', PR_58, WITHOUT_201);
    const again = createMemoryDisk({ [FILE]: (await disk.readText(FILE)) ?? '' });
    expect(await readPrBranches(again, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-201', { repo: 'web-app', branch: 'ACME-201-invoice-filters' }]]) });
  });

  it('criteria 18 and 26: asks gh only to read the pull request, at its address, in the Stories folder, and calls nothing that writes', async () => {
    const { gh, calls } = recordingGh(createExampleGh());
    await addExistingSubtask(portsOf(story200().disk, gh), STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(calls).toEqual([['readPr', STORIES, URL_58]]);
  });

  it('criterion 26: asks gh nothing for a key, and nothing that writes for a key typed in the second box', async () => {
    const { gh, calls } = recordingGh(createExampleGh());
    await addExistingSubtask(portsOf(story200().disk, gh), STORIES, 'ACME-200', { kind: 'key', key: 'ACME-203' }, WITHOUT_201);
    await addExistingSubtask(portsOf(story200().disk, gh), STORIES, 'ACME-200', { kind: 'prKey', key: 'ACME-204', saved: { repo: 'web-app', branch: 'fix-totals' } }, WITHOUT_201);
    expect(calls).toEqual([]);
  });

  it('criterion 19: reads the pull request inside whileReading, which ends when the reading does', async () => {
    const seen: string[] = [];
    let reading = false;
    const gh: GhPort = { ...createExampleGh(), readPr: (folder, url) => (seen.push(reading ? 'read with the bar' : 'read without the bar'), createExampleGh().readPr(folder, url)) };
    const ports: AddSubtaskPorts = {
      disk: story200().disk,
      gh,
      whileReading: async (read) => {
        reading = true;
        try {
          return await read();
        } finally {
          reading = false;
          seen.push('bar off');
        }
      },
    };
    await addExistingSubtask(ports, STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(seen).toEqual(['read with the bar', 'bar off']);
  });

  it.each([
    ['a branch with the key in lower case', { number: 58, title: 'Filter the invoice list', branch: 'acme-201-invoice-filters' }, 'ACME-201', 'acme-201-invoice-filters'],
    ['a branch without key and a title with one', { number: 58, title: 'ACME-201: filter the invoice list', branch: 'invoice-filters' }, 'ACME-201', 'invoice-filters'],
  ])('criterion 20: registers, for %s, the key %s, and saves the branch %s as gh names it', async (_what, pr, key, branch) => {
    const { disk } = story200();
    expect(await addExistingSubtask(portsOf(disk, ghOf(pr)), STORIES, 'ACME-200', PR_58, WITHOUT_201)).toEqual({ kind: 'created', key });
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([[key, { repo: 'web-app', branch }]]) });
  });

  it('criterion 21: asks the key, with the number of the pull request, for the branch fix-totals and the title Fix totals, and creates nothing and saves nothing', async () => {
    const { files, disk } = story200();
    const before = { ...files };
    expect(await addExistingSubtask(portsOf(disk, ghOf({ number: 58, title: 'Fix totals', branch: 'fix-totals' })), STORIES, 'ACME-200', PR_58, WITHOUT_201)).toEqual({
      kind: 'askKey',
      box: { title: 'Add existing Sub-task to 200', prompt: 'No issue key in pull request #58. Type the Sub-task key.', value: '' },
      saved: { repo: 'web-app', branch: 'fix-totals' },
    });
    expect(await disk.list(`${STORIES}/ACME-200`)).toEqual([{ name: 'ticket.md', kind: 'file', link: false }]);
    expect(await disk.isDirectory(`${STORIES}/.ticketree`)).toBe(false);
    expect(files).toEqual(before);
  });

  it('criterion 21: creates the folder of the key typed in the second box and saves the repo and the branch of the pull request for it', async () => {
    const { disk } = story200();
    const choice = { kind: 'prKey', key: 'ACME-203', saved: { repo: 'web-app', branch: 'fix-totals' } } as const;
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-200', choice, WITHOUT_201)).toEqual({ kind: 'created', key: 'ACME-203' });
    expect(await disk.isDirectory(`${STORIES}/ACME-200/ACME-203`)).toBe(true);
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-203', { repo: 'web-app', branch: 'fix-totals' }]]) });
  });

  it.each([
    ['in the Story 100', 'ACME-100', EXAMPLE, {}, 'ACME-201 is already in Story 200.'],
    ['in the Story 200 that has the 201', 'ACME-200', EXAMPLE, {}, 'ACME-201 is already in this Story.'],
    ['when ACME-201 is a Story', 'ACME-300', { ...WITHOUT_201, storyKeys: [...EXAMPLE.storyKeys, 'ACME-201'] }, {}, 'ACME-201 is a Story.'],
    ['when ACME-201 is in Other folders', 'ACME-200', { ...WITHOUT_201, otherFolders: ['ACME-201'] }, {}, 'ACME-201 already exists in Other folders.'],
    ['when ACME-201 has a hidden folder in the Story', 'ACME-200', { ...WITHOUT_201, storyFolders: ['ACME-201'] }, {}, 'ACME-201 already has a folder in this Story.'],
  ])('criterion 22: refuses the pull request #58 %s, with no button, creates nothing and leaves the saved file as it was', async (_what, storyKey, taken, _more, text) => {
    const saved = '{"version":1,"subtasks":{"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals"}}}';
    const { files, disk } = story200({ [FILE]: saved });
    const before = { ...files };
    expect(await addExistingSubtask(portsOf(disk), STORIES, storyKey, PR_58, taken)).toEqual({ kind: 'refused', text });
    expect(files).toEqual(before);
    expect(await disk.readText(FILE)).toBe(saved);
    expect(await disk.list(`${STORIES}/ACME-200`)).toEqual([{ name: 'ticket.md', kind: 'file', link: false }]);
  });

  it('criterion 23: registers a pull request of a repo out of the Reference list, payments-api, merged, with that repo', async () => {
    const { disk } = story200();
    const pr = { kind: 'pr', url: 'https://github.example/acme/payments-api/pull/7', repo: 'payments-api', number: 7 } as const;
    const ports = portsOf(disk, ghOf({ number: 7, title: 'ACME-201: pay the invoices', branch: 'ACME-201-pay' }));
    expect(await addExistingSubtask(ports, STORIES, 'ACME-200', pr, WITHOUT_201)).toEqual({ kind: 'created', key: 'ACME-201' });
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-201', { repo: 'payments-api', branch: 'ACME-201-pay' }]]) });
  });

  it('criterion 23: registers a pull request of a fork with the repo of its address, the branch as the pull request names it and "fork": true', async () => {
    const { disk } = story200();
    const ports = portsOf(disk, ghOf({ number: 58, title: 'Filters', branch: 'ACME-201-invoice-filters-from-fork', fork: true }));
    await addExistingSubtask(ports, STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({
      version: 1,
      subtasks: { 'ACME-201': { repo: 'web-app', branch: 'ACME-201-invoice-filters-from-fork', fork: true } },
    });
  });

  it('saves "fork": true for the key typed in the second box, for a pull request of a fork with no key', async () => {
    const { disk } = story200();
    const asked = await addExistingSubtask(portsOf(disk, ghOf({ number: 58, title: 'Fix the filters', branch: 'fix-invoice-filters', fork: true })), STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(asked).toEqual({
      kind: 'askKey',
      box: { title: 'Add existing Sub-task to 200', prompt: 'No issue key in pull request #58. Type the Sub-task key.', value: '' },
      saved: { repo: 'web-app', branch: 'fix-invoice-filters', fork: true },
    });
    if (asked.kind !== 'askKey') throw new Error('the key should be asked');
    const choice = prKeyToAdd('ACME-201', asked.saved);
    if (choice === undefined) throw new Error('ACME-201 should be added');
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-200', choice, WITHOUT_201)).toEqual({ kind: 'created', key: 'ACME-201' });
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-201': { repo: 'web-app', branch: 'fix-invoice-filters', fork: true } } });
  });

  it('saves the entry of a pull request of the repo itself with no fork', async () => {
    const { disk } = story200();
    await addExistingSubtask(portsOf(disk, ghOf({ number: 58, title: 'Filters', branch: 'ACME-201-invoice-filters' })), STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(await disk.readText(FILE)).not.toContain('fork');
  });

  it('replaces the entry of the same key and keeps the others', async () => {
    const { disk } = story200({ [FILE]: '{"version":1,"subtasks":{"ACME-201":{"repo":"old","branch":"old"},"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals"}}}' });
    await addExistingSubtask(portsOf(disk), STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(await readPrBranches(disk, STORIES)).toEqual({
      kind: 'readable',
      branches: new Map([
        ['ACME-201', { repo: 'web-app', branch: 'ACME-201-invoice-filters' }],
        ['ACME-901', { repo: 'billing-api', branch: 'ACME-901-totals' }],
      ]),
    });
  });

  it.each([
    ['a pull request that does not exist', 'HTTP 404: Not Found', `${URL_58}: HTTP 404: Not Found`],
    ['gh that is not installed', 'gh is not installed', `${URL_58}: gh is not installed`],
    ['a reading that took too long', 'timed out after 30 seconds', `${URL_58}: timed out after 30 seconds`],
    ['an answer the extension does not understand', 'unexpected answer from gh', `${URL_58}: unexpected answer from gh`],
    ['an error of many lines with a token in an address', '\nfatal: could not read https://user:t0ken@github.example/acme/web-app\nmore', `${URL_58}: fatal: could not read https://github.example/acme/web-app`],
  ])('criterion 24: warns Cannot read that pull request: no access. with Show output for %s, with the address and the first line for the output channel, and creates nothing', async (_what, detail, outputLine) => {
    const { files, disk } = story200();
    const before = { ...files };
    const gh: GhPort = { ...createExampleGh(), readPr: () => Promise.resolve({ kind: 'failed', detail }) };
    expect(await addExistingSubtask(portsOf(disk, gh), STORIES, 'ACME-200', PR_58, WITHOUT_201)).toEqual({
      kind: 'warning',
      warning: { text: 'Cannot read that pull request: no access.', button: 'Show output', outputLine },
    });
    expect(files).toEqual(before);
    expect(await disk.list(`${STORIES}/ACME-200`)).toEqual([{ name: 'ticket.md', kind: 'file', link: false }]);
  });

  it('criterion 24: takes a user and a password out of the address it writes to the output channel', async () => {
    const gh: GhPort = { ...createExampleGh(), readPr: () => Promise.resolve({ kind: 'failed', detail: 'HTTP 404: Not Found' }) };
    const pr = { ...PR_58, url: 'https://user:t0ken@github.example/acme/web-app/pull/58' };
    const result = await addExistingSubtask(portsOf(story200().disk, gh), STORIES, 'ACME-200', pr, WITHOUT_201);
    expect(result.kind === 'warning' && result.warning.outputLine).toBe(`${URL_58}: HTTP 404: Not Found`);
  });

  it('criterion 24: writes to the output channel the address pasted in capitals with its scheme in small letters and nothing after the number', async () => {
    const gh: GhPort = { ...createExampleGh(), readPr: () => Promise.resolve({ kind: 'failed', detail: 'HTTP 404: Not Found\nmore' }) };
    const pr = readSubtaskEntry('HTTPS://github.example/acme/web-app/pull/58/files');
    if (pr.kind !== 'pr') throw new Error('not read as a pull request');
    const result = await addExistingSubtask(portsOf(story200().disk, gh), STORIES, 'ACME-200', pr, WITHOUT_201);
    expect(result.kind === 'warning' && result.warning.outputLine).toBe(`${URL_58}: HTTP 404: Not Found`);
  });

  it('criterion 25: gives the read notice of the saved file when it cannot be read, asks gh nothing, creates nothing and leaves the file as it was', async () => {
    const { files, disk } = story200({ [FILE]: '{ nope' });
    const before = { ...files };
    const { gh, calls } = recordingGh(createExampleGh());
    const result = await addExistingSubtask(portsOf(disk, gh), STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(result).toMatchObject({ kind: 'warning', warning: { text: 'Could not read the saved repos and branches.', button: 'Show output' } });
    expect(result.kind === 'warning' && result.warning.outputLine).toMatch(/^\/workspace\/z-tickets\/\.ticketree\/pr-branches\.json: not valid JSON: /);
    expect(calls).toEqual([]);
    expect(files).toEqual(before);
    expect(await disk.list(`${STORIES}/ACME-200`)).toEqual([{ name: 'ticket.md', kind: 'file', link: false }]);
  });

  it('criterion 28: warns Could not save the repo and branch of ACME-201. with Show output, with the path of the file and the first line of the error, and creates no folder', async () => {
    const { disk } = story200();
    const failing: DiskPort = { ...disk, writeText: () => Promise.reject(new Error(`ENOSPC: no space left on device, open '${FILE}'\nmore`)) };
    expect(await addExistingSubtask(portsOf(failing), STORIES, 'ACME-200', PR_58, WITHOUT_201)).toEqual({
      kind: 'warning',
      warning: { text: 'Could not save the repo and branch of ACME-201.', button: 'Show output', outputLine: `${FILE}: ENOSPC: no space left on device, open '${FILE}'` },
    });
    expect(await disk.isDirectory(`${STORIES}/ACME-200/ACME-201`)).toBe(false);
  });

  it('criterion 29: warns Could not create the folder of ACME-201. when the folder is not created after the entry is saved, and takes the entry out of the file again', async () => {
    const saved = '{"version":1,"subtasks":{"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals"}}}';
    const { disk } = story200({ [FILE]: saved });
    const failing: DiskPort = { ...disk, createFolder: (path) => Promise.reject(new Error(`EACCES: permission denied, mkdir '${path}'\nmore`)) };
    expect(await addExistingSubtask(portsOf(failing), STORIES, 'ACME-200', PR_58, WITHOUT_201)).toEqual({
      kind: 'warning',
      warning: {
        text: 'Could not create the folder of ACME-201.',
        button: 'Show output',
        outputLine: `${STORIES}/ACME-200/ACME-201: EACCES: permission denied, mkdir '${STORIES}/ACME-200/ACME-201'`,
      },
    });
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-901', { repo: 'billing-api', branch: 'ACME-901-totals' }]]) });
  });

  it('criterion 29: puts back the entry of the same key the saving replaced when the folder is not created', async () => {
    const { disk } = story200({ [FILE]: '{"version":1,"subtasks":{"ACME-201":{"repo":"old","branch":"old-branch"}}}' });
    const failing: DiskPort = { ...disk, createFolder: () => Promise.reject(new Error('EACCES: permission denied')) };
    await addExistingSubtask(portsOf(failing), STORIES, 'ACME-200', PR_58, WITHOUT_201);
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-201', { repo: 'old', branch: 'old-branch' }]]) });
  });

  it('criterion 29: adds the line of the path of the file and the first line of the error when taking the entry out fails too', async () => {
    const { disk } = story200();
    let writes = 0;
    const failing: DiskPort = {
      ...disk,
      writeText: (path, text) => (++writes === 1 ? disk.writeText(path, text) : Promise.reject(new Error('EROFS: read-only file system\nmore'))),
      createFolder: () => Promise.reject(new Error('ENOSPC: no space left on device')),
    };
    expect(await addExistingSubtask(portsOf(failing), STORIES, 'ACME-200', PR_58, WITHOUT_201)).toEqual({
      kind: 'warning',
      warning: {
        text: 'Could not create the folder of ACME-201.',
        button: 'Show output',
        outputLine: `${STORIES}/ACME-200/ACME-201: ENOSPC: no space left on device`,
        moreOutputLines: [`${FILE}: EROFS: read-only file system`],
      },
    });
  });
});

describe('addExistingSubtask by the address of a branch', () => {
  const FILE = `${STORIES}/.ticketree/pr-branches.json`;
  const ADDRESS = 'https://github.example/acme/billing-api/tree/';
  const STORY_300 = '**Type:** Story\n**Summary:** Invoice export\n';
  /** What is taken in the Story 300 with no Sub-task 302: the example data less ACME-302, which it never had. */
  const TAKEN = EXAMPLE;

  /** A gh that fails whatever it is asked, which the registration by a branch must never ask. */
  const failingGh: GhPort = new Proxy(createExampleGh(), {
    get: (_target, name: string) => () => Promise.reject(new Error(`gh ${name} must not be called`)),
  });

  function story300(more: Record<string, string> = {}): { files: Record<string, string>; disk: DiskPort } {
    const files: Record<string, string> = { [`${STORIES}/ACME-300/ticket.md`]: STORY_300, ...more };
    return { files, disk: createMemoryDisk(files) };
  }

  function choiceOf(text: string): SubtaskChoice {
    const choice = subtaskToAdd(text);
    if (choice === undefined || choice.kind === 'pickRepo') throw new Error(`${text} should be added at once`);
    return choice;
  }

  it('creates the folder ACME-302 in the Story 300 and saves billing-api and ACME-302-export-totals for it, with no fork', async () => {
    const { disk } = story300();
    const result = await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', choiceOf(`${ADDRESS}ACME-302-export-totals`), TAKEN);
    expect(result).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(await disk.isDirectory(`${STORIES}/ACME-300/ACME-302`)).toBe(true);
    expect(await disk.list(`${STORIES}/ACME-300/ACME-302`)).toEqual([]);
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'ACME-302-export-totals' } } });
    expect(await disk.readText(FILE)).not.toContain('fork');
  });

  it('gives the same result with a gh that fails whatever it is asked, and does not ask the bar of progress', async () => {
    const { disk } = story300();
    let bars = 0;
    const ports: AddSubtaskPorts = { disk, gh: failingGh, whileReading: (read) => (bars++, read()) };
    expect(await addExistingSubtask(ports, STORIES, 'ACME-300', choiceOf(`${ADDRESS}ACME-302-export-totals`), TAKEN)).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(bars).toBe(0);
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-302', { repo: 'billing-api', branch: 'ACME-302-export-totals' }]]) });
  });

  it('saves the branch with its slashes, as the address names it, for the key in lower case', async () => {
    const { disk } = story300();
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', choiceOf(`${ADDRESS}feature/acme-302-export`), TAKEN)).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-302', { repo: 'billing-api', branch: 'feature/acme-302-export' }]]) });
  });

  it('asks the key, in the second box of the branch, for a branch with no key, and creates nothing and saves nothing', async () => {
    const { files, disk } = story300();
    const before = { ...files };
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', choiceOf(`${ADDRESS}export-totals`), TAKEN)).toEqual({
      kind: 'askKey',
      box: { title: 'Add existing Sub-task to 300', prompt: 'No issue key in branch export-totals. Type the Sub-task key.', value: '' },
      saved: { repo: 'billing-api', branch: 'export-totals' },
    });
    expect(files).toEqual(before);
    expect(await disk.list(`${STORIES}/ACME-300`)).toEqual([{ name: 'ticket.md', kind: 'file', link: false }]);
  });

  it('creates the folder of the key typed in the second box and saves the repo and the branch of the address for it', async () => {
    const { disk } = story300();
    const asked = await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', choiceOf(`${ADDRESS}export-totals`), TAKEN);
    if (asked.kind !== 'askKey') throw new Error('the key should be asked');
    const choice = prKeyToAdd('acme-302', asked.saved);
    if (choice === undefined) throw new Error('ACME-302 should be added');
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', choice, TAKEN)).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'export-totals' } } });
  });

  it('registers a repo out of the Reference list, payments-api, and keeps the other entries of the file', async () => {
    const { disk } = story300({ [FILE]: '{"version":1,"subtasks":{"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals"}}}' });
    const text = 'https://github.example/acme/payments-api/tree/ACME-302-pay';
    expect(await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', choiceOf(text), TAKEN)).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(await readPrBranches(disk, STORIES)).toEqual({
      kind: 'readable',
      branches: new Map([
        ['ACME-901', { repo: 'billing-api', branch: 'ACME-901-totals' }],
        ['ACME-302', { repo: 'payments-api', branch: 'ACME-302-pay' }],
      ]),
    });
  });

  it('gives the read notice of the saved file when it cannot be read, before the key is asked, and creates nothing', async () => {
    const { files, disk } = story300({ [FILE]: '{ nope' });
    const before = { ...files };
    for (const name of ['ACME-302-export-totals', 'export-totals']) {
      const result = await addExistingSubtask(portsOf(disk), STORIES, 'ACME-300', choiceOf(`${ADDRESS}${name}`), TAKEN);
      expect(result).toMatchObject({ kind: 'warning', warning: { text: 'Could not read the saved repos and branches.', button: 'Show output' } });
    }
    expect(files).toEqual(before);
  });

  it('warns Could not save the repo and branch of ACME-302. when the entry is not saved, and creates no folder', async () => {
    const { disk } = story300();
    const failing: DiskPort = { ...disk, writeText: () => Promise.reject(new Error('ENOSPC: no space left on device')) };
    expect(await addExistingSubtask(portsOf(failing), STORIES, 'ACME-300', choiceOf(`${ADDRESS}ACME-302-export-totals`), TAKEN)).toEqual({
      kind: 'warning',
      warning: { text: 'Could not save the repo and branch of ACME-302.', button: 'Show output', outputLine: `${FILE}: ENOSPC: no space left on device` },
    });
    expect(await disk.isDirectory(`${STORIES}/ACME-300/ACME-302`)).toBe(false);
  });

  it('takes the entry out of the file again when the folder is not created, as for a pull request', async () => {
    const saved = '{"version":1,"subtasks":{"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals"}}}';
    const { disk } = story300({ [FILE]: saved });
    const failing: DiskPort = { ...disk, createFolder: () => Promise.reject(new Error('EACCES: permission denied')) };
    const result = await addExistingSubtask(portsOf(failing), STORIES, 'ACME-300', choiceOf(`${ADDRESS}ACME-302-export-totals`), TAKEN);
    expect(result).toMatchObject({ kind: 'warning', warning: { text: 'Could not create the folder of ACME-302.' } });
    expect(await readPrBranches(disk, STORIES)).toEqual({ kind: 'readable', branches: new Map([['ACME-901', { repo: 'billing-api', branch: 'ACME-901-totals' }]]) });
  });
});
