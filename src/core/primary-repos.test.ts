import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { DiskPort } from './ports.ts';
import { parsePrimaryRepos, primaryRepoOf, readPrimaryRepos, savePrimaryRepo, takeBackPrimaryRepo } from './primary-repos.ts';

const ROOT = '/workspace/z-tickets';
const FILE = `${ROOT}/.ticketree/primary-repos.json`;

describe('primaryRepoOf', () => {
  it.each([
    ['the registered repo, when its worktree is there', ['billing-api', 'web-app'], 'billing-api', 'billing-api'],
    ['the registered repo, even when it is not the first in alphabetical order', ['billing-api', 'web-app'], 'web-app', 'web-app'],
    ['the first in alphabetical order, with no entry', ['web-app', 'billing-api'], undefined, 'billing-api'],
    ['the one left, when the registered repo has no worktree any more', ['web-app'], 'billing-api', 'web-app'],
    ['the first in alphabetical order, when the registered repo has no worktree any more and two are left', ['web-app', 'admin-tools'], 'billing-api', 'admin-tools'],
    ['the only worktree, with no entry', ['web-app'], undefined, 'web-app'],
  ])('gives %s', (_what, names, registered, primary) => {
    expect(primaryRepoOf(names, registered)).toBe(primary);
  });

  it('gives nothing with no worktree', () => {
    expect(primaryRepoOf([], 'billing-api')).toBeUndefined();
  });

  it('takes the registered repo again when its worktree comes back', () => {
    expect(primaryRepoOf(['web-app'], 'billing-api')).toBe('web-app');
    expect(primaryRepoOf(['billing-api', 'web-app'], 'billing-api')).toBe('billing-api');
  });
});

describe('parsePrimaryRepos', () => {
  it('reads the repo of each Sub-task of a file with version 1, by its whole key', () => {
    expect(parsePrimaryRepos('{"version": 1, "subtasks": {"ACME-101": "web-app", "ACME-201": "billing-api"}}')).toEqual({
      kind: 'readable',
      repos: new Map([
        ['ACME-101', 'web-app'],
        ['ACME-201', 'billing-api'],
      ]),
    });
  });

  it('reads a file with no Sub-tasks as readable and empty', () => {
    expect(parsePrimaryRepos('{ "version": 1, "subtasks": {} }')).toEqual({ kind: 'readable', repos: new Map() });
  });

  it.each([
    ['invalid JSON', '{ "version": 1, ', 'not valid JSON: Expected double-quoted property name in JSON at position 16 (line 1 column 17)'],
    ['an empty file', '', 'not valid JSON: Unexpected end of JSON input'],
    ['a top level that is not an object', '[1]', 'not a JSON object'],
    ['an unknown version', '{ "version": 2, "subtasks": {} }', 'unknown version 2'],
    ['no version', '{ "subtasks": {} }', 'unknown version missing'],
    ['no subtasks field', '{ "version": 1 }', '"subtasks" is not an object'],
    ['subtasks that are not an object', '{ "version": 1, "subtasks": ["web-app"] }', '"subtasks" is not an object'],
    ['a repo that is not text', '{ "version": 1, "subtasks": { "ACME-101": { "repo": "web-app" } } }', 'the repo of ACME-101 is not text'],
    ['a repo that is a number', '{ "version": 1, "subtasks": { "ACME-101": 7 } }', 'the repo of ACME-101 is not text'],
    ['an empty repo', '{ "version": 1, "subtasks": { "ACME-101": "" } }', 'the repo of ACME-101 is empty'],
    ['a repo of spaces', '{ "version": 1, "subtasks": { "ACME-101": "  " } }', 'the repo of ACME-101 is empty'],
  ])('finds %s unreadable and says why in one line', (_what, text, detail) => {
    expect(parsePrimaryRepos(text)).toEqual({ kind: 'unreadable', detail });
  });

  it('never reads a file in part: one entry that does not hold makes the whole file unreadable', () => {
    expect(parsePrimaryRepos('{ "version": 1, "subtasks": { "ACME-101": "web-app", "ACME-201": 3 } }').kind).toBe('unreadable');
  });
});

describe('readPrimaryRepos', () => {
  it('reads the entries of the file in the state folder', async () => {
    const disk = createMemoryDisk({ [FILE]: '{"version": 1, "subtasks": {"ACME-101": "web-app"}}' });
    expect(await readPrimaryRepos(disk, ROOT)).toEqual({ kind: 'readable', repos: new Map([['ACME-101', 'web-app']]) });
  });

  it('gives no entry and no notice when the file is not there', async () => {
    expect(await readPrimaryRepos(createMemoryDisk({}), ROOT)).toEqual({ kind: 'readable', repos: new Map() });
  });

  it('gives the read notice, with the path of the file and the first line of the error for the output channel, for a file that cannot be understood', async () => {
    const disk = createMemoryDisk({ [FILE]: '{ "version": 2, "subtasks": {} }' });
    expect(await readPrimaryRepos(disk, ROOT)).toEqual({
      kind: 'unreadable',
      warning: { text: 'Could not read the primary repos.', button: 'Show output', outputLine: `${FILE}: unknown version 2` },
    });
  });

  it('gives the read notice for a file the disk cannot read', async () => {
    const disk: DiskPort = { ...createMemoryDisk({}), tryReadText: () => Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) };
    expect(await readPrimaryRepos(disk, ROOT)).toEqual({
      kind: 'unreadable',
      warning: { text: 'Could not read the primary repos.', button: 'Show output', outputLine: `${FILE}: EACCES: permission denied` },
    });
  });

  it('never writes, whatever the file says', async () => {
    const written: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: 'nope' }), writeText: (path) => (written.push(path), Promise.resolve()) };
    await readPrimaryRepos(disk, ROOT);
    expect(written).toEqual([]);
  });
});

describe('savePrimaryRepo', () => {
  it('creates the state folder and the file for the first entry, and the entry is there when the file is read again from scratch', async () => {
    const disk = createMemoryDisk({ [`${ROOT}/ACME-100/ticket.md`]: '' });
    expect(await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api')).toEqual({ kind: 'saved' });
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-101': 'billing-api' } });
    expect(await readPrimaryRepos(createMemoryDisk({ [FILE]: (await disk.readText(FILE)) ?? '' }), ROOT)).toEqual({ kind: 'readable', repos: new Map([['ACME-101', 'billing-api']]) });
  });

  it('keeps the entries of the other Sub-tasks, those whose folder is gone too', async () => {
    const disk = createMemoryDisk({ [FILE]: '{"version": 1, "subtasks": {"ACME-901": "web-app"}}' });
    await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api');
    expect(await readPrimaryRepos(disk, ROOT)).toEqual({ kind: 'readable', repos: new Map([['ACME-901', 'web-app'], ['ACME-101', 'billing-api']]) });
  });

  it('leaves an entry the Sub-task already has as it is, and does not write', async () => {
    const text = '{"version": 1, "subtasks": {"ACME-101": "web-app"}}';
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: text }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api')).toEqual({ kind: 'kept' });
    expect(writes).toEqual([]);
    expect(await disk.readText(FILE)).toBe(text);
  });

  it('gives the read notice and does not write a file that cannot be read', async () => {
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: '{ nope' }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api')).toMatchObject({ kind: 'failed', warning: { text: 'Could not read the primary repos.', button: 'Show output' } });
    expect(writes).toEqual([]);
  });

  it('gives the save notice, with the path of the file and the first line of the error for the output channel, when the write fails', async () => {
    const disk: DiskPort = { ...createMemoryDisk({}), writeText: () => Promise.reject(new Error('EACCES: permission denied, open\nmore detail')) };
    expect(await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api')).toEqual({
      kind: 'failed',
      warning: { text: 'Could not save the primary repo of ACME-101.', button: 'Show output', outputLine: `${FILE}: EACCES: permission denied, open` },
    });
  });
});

describe('takeBackPrimaryRepo', () => {
  it('takes out the entry it just put, and leaves the entries the file had', async () => {
    const disk = createMemoryDisk({ [FILE]: '{"version": 1, "subtasks": {"ACME-901": "web-app"}}' });
    await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api');
    expect(await takeBackPrimaryRepo(disk, ROOT, 'ACME-101')).toBeUndefined();
    expect(await readPrimaryRepos(disk, ROOT)).toEqual({ kind: 'readable', repos: new Map([['ACME-901', 'web-app']]) });
  });

  it('leaves the file it created with no entries', async () => {
    const disk = createMemoryDisk({});
    await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api');
    expect(await takeBackPrimaryRepo(disk, ROOT, 'ACME-101')).toBeUndefined();
    expect(await readPrimaryRepos(disk, ROOT)).toEqual({ kind: 'readable', repos: new Map() });
  });

  it('gives the line of the output channel with the path of the file and the first line of the error when the write fails', async () => {
    const disk = createMemoryDisk({});
    await savePrimaryRepo(disk, ROOT, 'ACME-101', 'billing-api');
    const failing: DiskPort = { ...disk, writeText: () => Promise.reject(new Error('EACCES: permission denied, open\nmore detail')) };
    expect(await takeBackPrimaryRepo(failing, ROOT, 'ACME-101')).toBe(`${FILE}: EACCES: permission denied, open`);
  });

  it('gives the line of the output channel and does not write when the file cannot be read any more', async () => {
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: '{ nope' }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await takeBackPrimaryRepo(disk, ROOT, 'ACME-101')).toMatch(new RegExp(`^${FILE}: not valid JSON: `));
    expect(writes).toEqual([]);
  });
});
