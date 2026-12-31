import { describe, expect, it } from 'vitest';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { createMemoryDisk } from '../../sim/ports/memory-disk.ts';
import { readFileCopies, type FileCopies } from './file-copies.ts';
import { parseIssueKey } from './issue-key.ts';
import type { DiskPort } from './ports.ts';
import type { ReferenceClone } from './reference-view.ts';
import { DEFAULT_STORIES_SETTINGS } from './settings.ts';
import { readStoriesFolder, type StoriesModel, type Story, type Subtask } from './stories.ts';

const ROOT = '/workspace';
const STORIES = `${ROOT}/z-tickets`;

const key = (text: string): NonNullable<ReturnType<typeof parseIssueKey>> => {
  const parsed = parseIssueKey(text);
  if (!parsed) throw new Error(`not an issue key: ${text}`);
  return parsed;
};

/** A Sub-task with a worktree of `repo` at the place the Stories folder has it. */
function subtask(story: string, name: string, repo = 'billing-api'): Subtask {
  return {
    key: key(name),
    folder: `${STORIES}/${story}/${name}`,
    issue: undefined,
    title: undefined,
    repo,
    prBranch: undefined,
    worktree: { name: repo, path: `${STORIES}/${story}/${name}/${repo}`, branch: { kind: 'branch', name: `${name}-work` } },
    extras: [],
    plan: [],
    blockerFiles: new Map(),
  };
}

function modelOf(...stories: [string, Subtask[]][]): StoriesModel {
  return {
    stories: stories.map(([name, subtasks]): Story => ({ key: key(name), issue: undefined, title: undefined, subtasks, folder: `${STORIES}/${name}`, notes: [] })),
    otherFolders: [],
    diagnostics: [],
  };
}

const clone = (name: string, extra: Partial<ReferenceClone> = {}): ReferenceClone => ({ name, path: `${ROOT}/${name}`, branch: 'main', defaultBranch: 'main', shallow: false, reasons: [], ...extra });
const file = (path: string): { scheme: string; path: string } => ({ scheme: 'file', path });
const bytes = (...values: number[]): Uint8Array => Uint8Array.from(values);

/** What the copies say, by the path of each one: whether it is the active tab, and what the comparison with the Reference found. */
function summary(copies: FileCopies | undefined): Record<string, { active: boolean; comparison: string | undefined }> {
  if (!copies) return {};
  const found = copies.subtasks.map((copy) => [copy.path, { active: copy.active, comparison: copy.comparison }] as const);
  const reference = copies.reference ? [[copies.reference.path, { active: copies.reference.active, comparison: undefined }] as const] : [];
  return Object.fromEntries([...found, ...reference]);
}

const ACME_101 = `${STORIES}/ACME-100/ACME-101/billing-api`;
const ACME_102 = `${STORIES}/ACME-100/ACME-102/billing-api`;
const OPS_101 = `${STORIES}/OPS-100/OPS-101/billing-api`;
const REFERENCE = `${ROOT}/billing-api`;

describe('readFileCopies', () => {
  it('gives the copies of src/late-fee.ts of ACME-101 in the worktree and the Reference, the worktree one marked as the active tab, and says it differs from the Reference', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    const copies = await readFileCopies(createExampleDisk(ROOT), model, [clone('billing-api')], file(`${ACME_101}/src/late-fee.ts`));
    expect(copies).toMatchObject({ repo: 'billing-api', path: 'src/late-fee.ts', file: `${ACME_101}/src/late-fee.ts` });
    expect(summary(copies)).toEqual({
      [`${ACME_101}/src/late-fee.ts`]: { active: true, comparison: 'differs' },
      [`${REFERENCE}/src/late-fee.ts`]: { active: false, comparison: undefined },
    });
  });

  it('marks the copy of the Reference as the active tab when the file is open from the Reference', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    const copies = await readFileCopies(createExampleDisk(ROOT), model, [clone('billing-api')], file(`${REFERENCE}/src/late-fee.ts`));
    expect(copies).toMatchObject({ repo: 'billing-api', path: 'src/late-fee.ts', file: `${REFERENCE}/src/late-fee.ts` });
    expect(summary(copies)).toEqual({
      [`${ACME_101}/src/late-fee.ts`]: { active: false, comparison: 'differs' },
      [`${REFERENCE}/src/late-fee.ts`]: { active: true, comparison: undefined },
    });
  });

  it('gives only the copy of the worktree for src/late-fee.test.ts, which the Reference does not have, and says it is not in the Reference', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    const copies = await readFileCopies(createExampleDisk(ROOT), model, [clone('billing-api')], file(`${ACME_101}/src/late-fee.test.ts`));
    expect(copies?.reference).toBeUndefined();
    expect(summary(copies)).toEqual({ [`${ACME_101}/src/late-fee.test.ts`]: { active: true, comparison: 'notInReference' } });
  });

  it('gives nothing for a file of nobody, and for no file at all', async () => {
    const model = await readStoriesFolder(createExampleDisk(ROOT), createExampleGit(ROOT), ROOT, DEFAULT_STORIES_SETTINGS);
    expect(await readFileCopies(createExampleDisk(ROOT), model, [clone('billing-api')], file(`${STORIES}/ACME-100/spec.md`))).toBeUndefined();
    expect(await readFileCopies(createExampleDisk(ROOT), model, [clone('billing-api')], undefined)).toBeUndefined();
  });

  it('gives the same as REF to two copies with the same content, and differs from REF to one that has a byte of difference', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const disk = createMemoryDisk({
      [`${REFERENCE}/src/a.ts`]: 'export const a = 1;\n',
      [`${ACME_101}/src/a.ts`]: 'export const a = 1;\n',
      [`${ACME_102}/src/a.ts`]: 'export const a = 2;\n',
    });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`));
    expect(copies?.subtasks.map((copy) => [copy.subtask.key.key, copy.comparison])).toEqual([
      ['ACME-101', 'same'],
      ['ACME-102', 'differs'],
    ]);
  });

  it('gives differs from REF to two files that are not UTF-8 and differ, which the same text would have joined', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]]);
    // Both decode to the same text, as every byte that is no UTF-8 becomes the same replacement character.
    const disk = createMemoryDisk({ [`${REFERENCE}/image.bin`]: bytes(0xff, 0xfe), [`${ACME_101}/image.bin`]: bytes(0xff, 0xfd) });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/image.bin`));
    expect(copies?.subtasks.map((copy) => copy.comparison)).toEqual(['differs']);
  });

  it('gives the same as REF to two files that are not UTF-8 and have the same bytes', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/image.bin`]: bytes(0xff, 0xfe), [`${ACME_101}/image.bin`]: bytes(0xff, 0xfe) });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/image.bin`));
    expect(copies?.subtasks.map((copy) => copy.comparison)).toEqual(['same']);
  });

  it('gives a copy to each worktree of the same repo that has the file, and not to a worktree where the file is not', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a', [`${ACME_102}/other.ts`]: 'a' });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`));
    expect(Object.keys(summary(copies))).toEqual([`${ACME_101}/src/a.ts`, `${REFERENCE}/src/a.ts`]);
  });

  it('gives no copy to a worktree of another repo that has a file of the same path', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102', 'web-app')]]);
    const disk = createMemoryDisk({ [`${ACME_101}/src/a.ts`]: 'a', [`${STORIES}/ACME-100/ACME-102/web-app/src/a.ts`]: 'a', [`${ROOT}/web-app/src/a.ts`]: 'a' });
    const copies = await readFileCopies(disk, model, [clone('billing-api'), clone('web-app')], file(`${ACME_101}/src/a.ts`));
    expect(Object.keys(summary(copies))).toEqual([`${ACME_101}/src/a.ts`]);
  });

  it('gives the copies of two Sub-tasks of the same number of different Stories', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]], ['OPS-100', [subtask('OPS-100', 'OPS-101')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a', [`${OPS_101}/src/a.ts`]: 'b' });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${OPS_101}/src/a.ts`));
    expect(copies?.subtasks.map((copy) => [copy.subtask.key.key, copy.active, copy.comparison])).toEqual([
      ['ACME-101', false, 'same'],
      ['OPS-101', true, 'differs'],
    ]);
  });

  it('gives a repo with no Reference only the copies of the worktrees, with no comparison', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a', [`${ACME_102}/src/a.ts`]: 'b' });
    const copies = await readFileCopies(disk, model, [], file(`${ACME_101}/src/a.ts`));
    expect(copies?.reference).toBeUndefined();
    expect(copies?.subtasks.map((copy) => [copy.subtask.key.key, copy.comparison])).toEqual([
      ['ACME-101', undefined],
      ['ACME-102', undefined],
    ]);
  });

  it('gives no copy to the Reference of another repo, nor a comparison with it', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]]);
    const disk = createMemoryDisk({ [`${ROOT}/web-app/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a' });
    const copies = await readFileCopies(disk, model, [clone('web-app')], file(`${ACME_101}/src/a.ts`));
    expect(copies?.reference).toBeUndefined();
    expect(copies?.subtasks.map((copy) => copy.comparison)).toEqual([undefined]);
  });

  it('gives a copy that cannot be read a row with no comparison, and the others theirs', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const real = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a', [`${ACME_102}/src/a.ts`]: 'a' });
    const disk: DiskPort = { ...real, tryReadBytes: (path) => (path === `${ACME_101}/src/a.ts` ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : real.tryReadBytes(path)) };
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_102}/src/a.ts`));
    expect(copies?.subtasks.map((copy) => [copy.subtask.key.key, copy.comparison])).toEqual([
      ['ACME-101', undefined],
      ['ACME-102', 'same'],
    ]);
  });

  it('tells, as a line of the output channel, the path and the first line of the error of a copy of a Sub-task that cannot be read', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const real = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a', [`${ACME_102}/src/a.ts`]: 'a' });
    const disk: DiskPort = { ...real, tryReadBytes: (path) => (path === `${ACME_101}/src/a.ts` ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : real.tryReadBytes(path)) };
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_102}/src/a.ts`));
    expect(copies?.failures).toEqual([`${ACME_101}/src/a.ts: EACCES: permission denied`]);
  });

  it('tells no failure when every copy is read, and when a copy is missing', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a' });
    expect((await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`)))?.failures).toEqual([]);
  });

  it('gives no comparison to any Sub-task when the copy of the Reference cannot be read, and keeps the copy of the Reference', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]]);
    const real = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a' });
    const disk: DiskPort = { ...real, tryReadBytes: (path) => (path === `${REFERENCE}/src/a.ts` ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : real.tryReadBytes(path)) };
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`));
    expect(copies?.subtasks.map((copy) => copy.comparison)).toEqual([undefined]);
    expect(copies?.reference?.path).toBe(`${REFERENCE}/src/a.ts`);
  });

  it('tells the failure of the copy of the Reference once, however many Sub-tasks have the file', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const real = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_101}/src/a.ts`]: 'a', [`${ACME_102}/src/a.ts`]: 'a' });
    const disk: DiskPort = { ...real, tryReadBytes: (path) => (path === `${REFERENCE}/src/a.ts` ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : real.tryReadBytes(path)) };
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`));
    expect(copies?.subtasks.map((copy) => copy.comparison)).toEqual([undefined, undefined]);
    expect(copies?.failures).toEqual([`${REFERENCE}/src/a.ts: EACCES: permission denied`]);
  });

  it('keeps the tab of a file that was just deleted without a row of its own, and the other copies', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101'), subtask('ACME-100', 'ACME-102')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a', [`${ACME_102}/src/a.ts`]: 'a' });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`));
    expect(copies).toMatchObject({ repo: 'billing-api', path: 'src/a.ts', file: `${ACME_101}/src/a.ts` });
    expect(Object.entries(summary(copies)).map(([path, { active }]) => [path, active])).toEqual([
      [`${ACME_102}/src/a.ts`, false],
      [`${REFERENCE}/src/a.ts`, false],
    ]);
  });

  it('gives the file of a Reference the repo of the Reference and the path from its folder', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/src/deep/a.ts`]: 'a', [`${ACME_101}/src/deep/a.ts`]: 'a' });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${REFERENCE}/src/deep/a.ts`));
    expect(copies).toMatchObject({ repo: 'billing-api', path: 'src/deep/a.ts' });
  });
});

describe('the line count of a copy', () => {
  const lineCountsOf = async (content: string | Uint8Array, referenceContent: string | Uint8Array): Promise<[number | undefined, number | undefined]> => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]]);
    const disk = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: referenceContent, [`${ACME_101}/src/a.ts`]: content });
    const copies = await readFileCopies(disk, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`));
    return [copies?.subtasks[0]?.lineCount, copies?.reference?.lineCount];
  };

  it.each<[string, string, number]>([
    ['one line with no line break', 'a', 1],
    ['an empty file, which the editor shows as one empty line', '', 1],
    ['a line break at the end, which the editor shows as one more empty line', 'a\n', 2],
    ['three lines separated by line breaks', 'a\nb\nc', 3],
    ['lines that end with CRLF, each break counted once', 'a\r\nb\r\n', 3],
    ['lines separated by a lone CR, which the editor also takes as a break', 'a\rb', 2],
    ['a blank line in the middle', 'a\n\nb', 3],
  ])('counts %s', async (_name, content, expected) => {
    expect(await lineCountsOf(content, content)).toEqual([expected, expected]);
  });

  it('counts each copy by its own content', async () => {
    expect(await lineCountsOf('a\nb\nc\n', 'a\n')).toEqual([4, 2]);
  });

  it('counts the lines of a file that is not UTF-8 by its bytes', async () => {
    expect(await lineCountsOf(bytes(0xff, 0x0a, 0xfe), bytes(0xff))).toEqual([2, 1]);
  });

  it('gives no count to a copy that could not be read, and still gives the one of the other', async () => {
    const model = modelOf(['ACME-100', [subtask('ACME-100', 'ACME-101')]]);
    const real = createMemoryDisk({ [`${REFERENCE}/src/a.ts`]: 'a\nb', [`${ACME_101}/src/a.ts`]: 'a' });
    const unreadable: DiskPort = { ...real, tryReadBytes: (path) => (path === `${ACME_101}/src/a.ts` ? Promise.resolve({ kind: 'failed', detail: 'EACCES: permission denied' }) : real.tryReadBytes(path)) };
    const copies = await readFileCopies(unreadable, model, [clone('billing-api')], file(`${ACME_101}/src/a.ts`));
    expect([copies?.subtasks[0]?.lineCount, copies?.reference?.lineCount]).toEqual([undefined, 2]);
  });
});

