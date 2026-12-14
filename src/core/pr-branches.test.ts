import { describe, expect, it } from 'vitest';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import type { DiskPort } from './ports.ts';
import { formatPrBranches, parsePrBranches, readPrBranches, savePrBranch, takeBackPrBranch, type PrBranch } from './pr-branches.ts';

const branchesOf = (entries: Record<string, PrBranch>): Map<string, PrBranch> => new Map(Object.entries(entries));
const INVOICE_FILTERS: PrBranch = { repo: 'web-app', branch: 'ACME-201-invoice-filters' };
const FORK: PrBranch = { repo: 'web-app', branch: 'fix-invoice-filters', fork: true };
const TOTALS: PrBranch = { repo: 'billing-api', branch: 'ACME-901-totals' };
const ROOT = '/workspace/z-tickets';
const FILE = `${ROOT}/.ticketree/pr-branches.json`;
const TOTALS_TEXT = '{"version":1,"subtasks":{"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals"}}}';

describe('parsePrBranches', () => {
  it('reads the repo and the branch of a file with version 1, by the whole key of the Sub-task', () => {
    expect(parsePrBranches('{"version":1,"subtasks":{"ACME-201":{"repo":"web-app","branch":"ACME-201-invoice-filters"}}}')).toEqual({
      kind: 'readable',
      branches: branchesOf({ 'ACME-201': INVOICE_FILTERS }),
    });
  });

  it('reads a file with no Sub-tasks as readable and empty', () => {
    expect(parsePrBranches('{ "version": 1, "subtasks": {} }')).toEqual({ kind: 'readable', branches: new Map() });
  });

  it.each([
    ['invalid JSON', '{ "version": 1, '],
    ['an empty file', ''],
    ['an unknown version', '{ "version": 2, "subtasks": {} }'],
    ['no version', '{ "subtasks": {} }'],
    ['a top level that is not an object', '[1]'],
    ['no subtasks field', '{ "version": 1 }'],
    ['subtasks that are not an object', '{ "version": 1, "subtasks": ["web-app"] }'],
    ['an entry that is not an object', '{ "version": 1, "subtasks": { "ACME-201": "web-app" } }'],
    ['an entry with no repo', '{ "version": 1, "subtasks": { "ACME-201": { "branch": "ACME-201-invoice-filters" } } }'],
    ['a repo that is not text', '{ "version": 1, "subtasks": { "ACME-201": { "repo": 3, "branch": "ACME-201-invoice-filters" } } }'],
    ['a branch that is not text', '{ "version": 1, "subtasks": { "ACME-201": { "repo": "web-app", "branch": null } } }'],
    ['a fork that is not true or false', '{ "version": 1, "subtasks": { "ACME-201": { "repo": "web-app", "branch": "fix-invoice-filters", "fork": "yes" } } }'],
  ])('finds %s unreadable and says why in one line', (_what, text) => {
    const reading = parsePrBranches(text);
    expect(reading.kind).toBe('unreadable');
    if (reading.kind === 'unreadable') expect(reading.detail).not.toContain('\n');
  });

  it('names the version in the detail of an unknown version', () => {
    expect(parsePrBranches('{ "version": 2, "subtasks": {} }')).toEqual({ kind: 'unreadable', detail: 'unknown version 2' });
  });

  it('names the Sub-task in the detail of an entry that does not hold', () => {
    expect(parsePrBranches('{ "version": 1, "subtasks": { "ACME-201": { "repo": "web-app", "branch": 7 } } }')).toEqual({
      kind: 'unreadable',
      detail: 'the branch of ACME-201 is not text',
    });
  });

  it.each([
    ['an empty repo', '{ "repo": "", "branch": "ACME-201-invoice-filters" }', 'the repo of ACME-201 is empty'],
    ['a repo of spaces', '{ "repo": "  ", "branch": "ACME-201-invoice-filters" }', 'the repo of ACME-201 is empty'],
    ['a repo of a tab', '{ "repo": "\\t", "branch": "ACME-201-invoice-filters" }', 'the repo of ACME-201 is empty'],
    ['a repo of a line break', '{ "repo": "\\n", "branch": "ACME-201-invoice-filters" }', 'the repo of ACME-201 is empty'],
    ['an empty branch', '{ "repo": "web-app", "branch": "" }', 'the branch of ACME-201 is empty'],
    ['a branch of spaces', '{ "repo": "web-app", "branch": "  " }', 'the branch of ACME-201 is empty'],
    ['a blank repo and a branch that is not text', '{ "repo": " ", "branch": 7 }', 'the repo of ACME-201 is empty'],
  ])('finds %s unreadable, naming the whole key of the Sub-task', (_what, entry, detail) => {
    expect(parsePrBranches(`{ "version": 1, "subtasks": { "ACME-201": ${entry} } }`)).toEqual({ kind: 'unreadable', detail });
  });

  it.each([
    ['no fork', '{ "repo": "web-app", "branch": "fix-invoice-filters" }', { repo: 'web-app', branch: 'fix-invoice-filters' }],
    ['the fork false', '{ "repo": "web-app", "branch": "fix-invoice-filters", "fork": false }', { repo: 'web-app', branch: 'fix-invoice-filters' }],
    ['the fork true', '{ "repo": "web-app", "branch": "fix-invoice-filters", "fork": true }', FORK],
  ])('reads an entry with %s', (_what, entry, read) => {
    expect(parsePrBranches(`{ "version": 1, "subtasks": { "ACME-201": ${entry} } }`)).toEqual({ kind: 'readable', branches: branchesOf({ 'ACME-201': read }) });
  });

  it.each([
    ['the fork "yes"', '{ "repo": "web-app", "branch": "fix-invoice-filters", "fork": "yes" }', 'the fork of ACME-201 is not true or false'],
    ['the fork 1', '{ "repo": "web-app", "branch": "fix-invoice-filters", "fork": 1 }', 'the fork of ACME-201 is not true or false'],
    ['the fork null', '{ "repo": "web-app", "branch": "fix-invoice-filters", "fork": null }', 'the fork of ACME-201 is not true or false'],
    ['a branch that is not text and a wrong fork', '{ "repo": "web-app", "branch": 7, "fork": "yes" }', 'the branch of ACME-201 is not text'],
    ['a blank branch and a wrong fork', '{ "repo": "web-app", "branch": " ", "fork": 1 }', 'the branch of ACME-201 is empty'],
  ])('finds an entry with %s unreadable, naming the whole key of the Sub-task', (_what, entry, detail) => {
    expect(parsePrBranches(`{ "version": 1, "subtasks": { "ACME-201": ${entry} } }`)).toEqual({ kind: 'unreadable', detail });
  });

  it('reads a file of version 1 with no fork in any entry as before', () => {
    expect(parsePrBranches(`{ "version": 1, "subtasks": { "ACME-201": ${JSON.stringify(INVOICE_FILTERS)}, "ACME-901": ${JSON.stringify(TOTALS)} } }`)).toEqual({
      kind: 'readable',
      branches: branchesOf({ 'ACME-201': INVOICE_FILTERS, 'ACME-901': TOTALS }),
    });
  });

  it('reads a repo with spaces around a name as it is', () => {
    expect(parsePrBranches('{ "version": 1, "subtasks": { "ACME-201": { "repo": " web-app ", "branch": "ACME-201-invoice-filters" } } }')).toEqual({
      kind: 'readable',
      branches: branchesOf({ 'ACME-201': { repo: ' web-app ', branch: 'ACME-201-invoice-filters' } }),
    });
  });
});

describe('formatPrBranches', () => {
  it('writes text that parsePrBranches reads back as the same entries', () => {
    const branches = branchesOf({ 'ACME-201': INVOICE_FILTERS, 'ACME-901': TOTALS });
    expect(parsePrBranches(formatPrBranches(branches))).toEqual({ kind: 'readable', branches });
  });

  it('writes the version and the entries by whole key, with a line break at the end', () => {
    expect(JSON.parse(formatPrBranches(branchesOf({ 'ACME-201': INVOICE_FILTERS })))).toEqual({ version: 1, subtasks: { 'ACME-201': INVOICE_FILTERS } });
    expect(formatPrBranches(new Map()).endsWith('\n')).toBe(true);
  });

  it('writes "fork": true only in the entry of a fork, and the entry of the repo itself with no fork', () => {
    expect(JSON.parse(formatPrBranches(branchesOf({ 'ACME-201': FORK, 'ACME-901': TOTALS })))).toEqual({
      version: 1,
      subtasks: { 'ACME-201': { repo: 'web-app', branch: 'fix-invoice-filters', fork: true }, 'ACME-901': { repo: 'billing-api', branch: 'ACME-901-totals' } },
    });
  });

  it('writes again with no fork an entry read with the fork false', () => {
    const reading = parsePrBranches('{ "version": 1, "subtasks": { "ACME-201": { "repo": "web-app", "branch": "fix-invoice-filters", "fork": false } } }');
    if (reading.kind !== 'readable') throw new Error('the file should be readable');
    expect(JSON.parse(formatPrBranches(reading.branches))).toEqual({ version: 1, subtasks: { 'ACME-201': { repo: 'web-app', branch: 'fix-invoice-filters' } } });
  });
});

describe('readPrBranches', () => {
  it('reads a missing file as no entries, with no notice', async () => {
    expect(await readPrBranches(createMemoryDisk({}), ROOT)).toEqual({ kind: 'readable', branches: new Map() });
  });

  it('reads the entries of the file in the state folder', async () => {
    expect(await readPrBranches(createMemoryDisk({ [FILE]: TOTALS_TEXT }), ROOT)).toEqual({ kind: 'readable', branches: branchesOf({ 'ACME-901': TOTALS }) });
  });

  it.each([
    ['invalid JSON', '{ nope', `${FILE}: not valid JSON: `],
    ['an unknown version', '{ "version": 2, "subtasks": {} }', `${FILE}: unknown version 2`],
    ['a field of the wrong type', '{ "version": 1, "subtasks": { "ACME-201": { "repo": "web-app", "branch": 7 } } }', `${FILE}: the branch of ACME-201 is not text`],
    ['a blank repo', '{ "version": 1, "subtasks": { "ACME-102": { "repo": "", "branch": "ACME-102-late-fee-row" } } }', `${FILE}: the repo of ACME-102 is empty`],
  ])('gives the read notice for a file with %s, with the path of the file and the first line of the error', async (_what, text, line) => {
    const reading = await readPrBranches(createMemoryDisk({ [FILE]: text }), ROOT);
    expect(reading).toMatchObject({ kind: 'unreadable', warning: { text: 'Could not read the saved repos and branches.', button: 'Show output' } });
    if (reading.kind === 'unreadable') expect(reading.warning.outputLine.startsWith(line)).toBe(true);
  });

  it('gives the read notice for a file that is there and cannot be read', async () => {
    const disk: DiskPort = { ...createMemoryDisk({}), tryReadText: () => Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied, open' }) };
    expect(await readPrBranches(disk, ROOT)).toEqual({
      kind: 'unreadable',
      warning: { text: 'Could not read the saved repos and branches.', button: 'Show output', outputLine: `${FILE}: EACCES: permission denied, open` },
    });
  });
});

describe('savePrBranch', () => {
  it('creates the state folder and the file for the first entry, and the entry is there when the file is read again from scratch', async () => {
    const disk = createMemoryDisk({ [`${ROOT}/ACME-200/ticket.md`]: '' });
    expect(await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS)).toEqual({ kind: 'saved', previous: undefined });
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({ version: 1, subtasks: { 'ACME-201': { repo: 'web-app', branch: 'ACME-201-invoice-filters' } } });
    expect(await readPrBranches(disk, ROOT)).toEqual({ kind: 'readable', branches: branchesOf({ 'ACME-201': INVOICE_FILTERS }) });
  });

  it('keeps the entries of the other Sub-tasks, those whose folder is gone too', async () => {
    // ACME-901 has no folder in the Stories folder: nothing but the file knows it, and it stays for when the folder comes back.
    const disk = createMemoryDisk({ [FILE]: TOTALS_TEXT });
    await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS);
    expect(await readPrBranches(disk, ROOT)).toEqual({ kind: 'readable', branches: branchesOf({ 'ACME-901': TOTALS, 'ACME-201': INVOICE_FILTERS }) });
  });

  it('writes again with no fork the entry of another Sub-task read with the fork false, and keeps "fork": true', async () => {
    const disk = createMemoryDisk({
      [FILE]: '{"version":1,"subtasks":{"ACME-901":{"repo":"billing-api","branch":"ACME-901-totals","fork":false},"ACME-102":{"repo":"web-app","branch":"fix-late-fee","fork":true}}}',
    });
    await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS);
    expect(JSON.parse((await disk.readText(FILE)) ?? '')).toEqual({
      version: 1,
      subtasks: {
        'ACME-901': { repo: 'billing-api', branch: 'ACME-901-totals' },
        'ACME-102': { repo: 'web-app', branch: 'fix-late-fee', fork: true },
        'ACME-201': INVOICE_FILTERS,
      },
    });
  });

  it('replaces the entry of the same key, and hands back the one it replaced', async () => {
    const disk = createMemoryDisk({ [FILE]: TOTALS_TEXT });
    expect(await savePrBranch(disk, ROOT, 'ACME-901', INVOICE_FILTERS)).toEqual({ kind: 'saved', previous: TOTALS });
    expect(await readPrBranches(disk, ROOT)).toEqual({ kind: 'readable', branches: branchesOf({ 'ACME-901': INVOICE_FILTERS }) });
  });

  it('gives the read notice and does not write a file that cannot be read', async () => {
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: '{ nope' }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS)).toMatchObject({
      kind: 'failed',
      warning: { text: 'Could not read the saved repos and branches.', button: 'Show output' },
    });
    expect(writes).toEqual([]);
  });

  it('gives the save notice with the key, the path of the file and the first line of the error when the write fails', async () => {
    const disk: DiskPort = { ...createMemoryDisk({}), writeText: () => Promise.reject(new Error('ENOSPC: no space left on device, open\nmore detail')) };
    expect(await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS)).toEqual({
      kind: 'failed',
      warning: { text: 'Could not save the repo and branch of ACME-201.', button: 'Show output', outputLine: `${FILE}: ENOSPC: no space left on device, open` },
    });
  });
});

describe('takeBackPrBranch', () => {
  it('takes out the entry it just put, and leaves the entries the file had', async () => {
    const disk = createMemoryDisk({ [FILE]: TOTALS_TEXT });
    const saved = await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS);
    expect(saved.kind).toBe('saved');
    if (saved.kind === 'saved') expect(await takeBackPrBranch(disk, ROOT, 'ACME-201', saved.previous)).toBeUndefined();
    expect(await readPrBranches(disk, ROOT)).toEqual({ kind: 'readable', branches: branchesOf({ 'ACME-901': TOTALS }) });
  });

  it('puts back the entry of the same key that the save replaced', async () => {
    const disk = createMemoryDisk({ [FILE]: TOTALS_TEXT });
    const saved = await savePrBranch(disk, ROOT, 'ACME-901', INVOICE_FILTERS);
    if (saved.kind === 'saved') expect(await takeBackPrBranch(disk, ROOT, 'ACME-901', saved.previous)).toBeUndefined();
    expect(await readPrBranches(disk, ROOT)).toEqual({ kind: 'readable', branches: branchesOf({ 'ACME-901': TOTALS }) });
  });

  it('leaves the file it created with no entries', async () => {
    const disk = createMemoryDisk({});
    await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS);
    expect(await takeBackPrBranch(disk, ROOT, 'ACME-201', undefined)).toBeUndefined();
    expect(await readPrBranches(disk, ROOT)).toEqual({ kind: 'readable', branches: new Map() });
  });

  it('gives the line of the output channel with the path of the file and the first line of the error when the write fails', async () => {
    const disk = createMemoryDisk({ [FILE]: TOTALS_TEXT });
    await savePrBranch(disk, ROOT, 'ACME-201', INVOICE_FILTERS);
    const failing: DiskPort = { ...disk, writeText: () => Promise.reject(new Error('EACCES: permission denied, open\nmore detail')) };
    expect(await takeBackPrBranch(failing, ROOT, 'ACME-201', undefined)).toBe(`${FILE}: EACCES: permission denied, open`);
  });

  it('gives the line of the output channel and does not write when the file cannot be read any more', async () => {
    const writes: string[] = [];
    const disk: DiskPort = { ...createMemoryDisk({ [FILE]: '{ nope' }), writeText: (path) => (writes.push(path), Promise.resolve()) };
    expect(await takeBackPrBranch(disk, ROOT, 'ACME-201', undefined)).toMatch(new RegExp(`^${FILE}: not valid JSON: `));
    expect(writes).toEqual([]);
  });
});
