import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { addExistingSubtask, addSubtaskBox, addSubtaskError, prSubtaskKey, readSubtaskEntry, subtaskKeyError, subtaskToAdd, type SubtaskTaken } from './add-subtask.ts';
import type { DiskPort } from './ports.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;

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
  it('is titled Add existing Sub-task to 300, with the prompt Sub-task key or pull request URL, empty and with no placeholder, for the Story ACME-300', () => {
    expect(addSubtaskBox('ACME-300')).toEqual({ title: 'Add existing Sub-task to 300', prompt: 'Sub-task key or pull request URL', value: '' });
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

  it.each([['acme'], ['ACME-'], ['302'], ['ACME 302'], ['ACME-302x'], ['-302'], ['ACME-302 ACME-303']])(
    'criterion 9: refuses %j, a text that is no key, with Type an issue key or a pull request URL., and adds nothing',
    (text) => {
      expect(readSubtaskEntry(text)).toEqual({ kind: 'invalid' });
      expect(addSubtaskError(text, 'ACME-300', EXAMPLE)).toBe('Type an issue key or a pull request URL.');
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
  const PR_58 = { kind: 'pr', url: 'https://github.example/acme/web-app/pull/58', repo: 'web-app', number: 58 };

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
    expect(addSubtaskError(text, 'ACME-200', EXAMPLE)).toBe('Type an issue key or a pull request URL.');
  });

  it('refuses the address of a pull request, and adds nothing for it, until the box reads pull requests', () => {
    expect(addSubtaskError('https://github.example/acme/web-app/pull/58', 'ACME-200', EXAMPLE)).toBe('Type an issue key or a pull request URL.');
    expect(subtaskToAdd('https://github.example/acme/web-app/pull/58')).toBeUndefined();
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
    expect(await addExistingSubtask(disk, STORIES, 'ACME-300', { kind: 'key', key: 'ACME-302' })).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(await disk.isDirectory(`${STORIES}/ACME-300/ACME-302`)).toBe(true);
    expect(await disk.list(`${STORIES}/ACME-300/ACME-302`)).toEqual([]);
  });

  it('criterion 27: warns Could not create the folder of ACME-302. with Show output, and the path of the folder and the first line of the error for the output channel, when the folder cannot be created', async () => {
    const disk: DiskPort = { ...createExampleDisk(ROOT), createFolder: () => Promise.reject(new Error("\n EACCES: permission denied, mkdir '/workspace/z-tickets/ACME-300/ACME-302' \nmore detail")) };
    expect(await addExistingSubtask(disk, STORIES, 'ACME-300', { kind: 'key', key: 'ACME-302' })).toEqual({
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
    const result = await addExistingSubtask(disk, STORIES, 'ACME-400', { kind: 'key', key: 'ACME-402' });
    expect(result).toMatchObject({ kind: 'warning', warning: { text: 'Could not create the folder of ACME-402.', button: 'Show output' } });
    expect(result.kind === 'warning' && result.warning.outputLine).toMatch(/^\/workspace\/z-tickets\/ACME-400\/ACME-402: ENOENT/);
    expect(await disk.isDirectory(`${STORIES}/ACME-400`)).toBe(false);
  });

  it('criterion 27: warns Could not create the folder of ACME-301. when the name is taken by the time the folder is created', async () => {
    const result = await addExistingSubtask(createExampleDisk(ROOT), STORIES, 'ACME-300', { kind: 'key', key: 'ACME-301' });
    expect(result.kind === 'warning' && result.warning.outputLine).toMatch(/^\/workspace\/z-tickets\/ACME-300\/ACME-301: EEXIST/);
  });
});
