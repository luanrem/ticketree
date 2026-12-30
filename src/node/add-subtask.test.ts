import { access, mkdir, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addExistingSubtask, subtaskToAdd, type SubtaskTaken } from '../core/add-subtask.ts';
import { createNodeDisk } from './disk.ts';
import { fakeGh } from './fake-gh.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGh } from './gh.ts';

const ADDRESS = 'https://github.example/acme/billing-api/tree/';

const TAKEN: SubtaskTaken = {
  storyKeys: ['ACME-300'],
  subtaskKeys: new Map([['ACME-300', ['ACME-301']]]),
  otherFolders: [],
  storyFolders: ['ACME-301'],
};

describe('what the adapters do to register a Sub-task by the address of a branch', () => {
  let folder: string;
  let storiesRoot: string;
  let calls: string;
  let gh: ReturnType<typeof createNodeGh>;

  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-add-subtask-'));
    storiesRoot = join(folder, 'z-tickets');
    await mkdir(join(storiesRoot, 'ACME-300', 'ACME-301'), { recursive: true });
    calls = join(folder, 'calls.txt');
    // A gh and a git that write down every call and fail: the registration by a branch must call neither, and give the same result.
    const failing = (name: string): string => `echo "${name} $*" >> '${calls}'; echo 'no way' >&2; exit 1`;
    const env = await fakeGit(folder, failing('git'), await fakeGh(folder, failing('gh'), process.env));
    gh = createNodeGh({ env });
  });

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  const register = async (text: string) => {
    const choice = subtaskToAdd(text);
    if (choice === undefined || choice.kind === 'pickRepo') throw new Error(`${text} should be added at once`);
    return addExistingSubtask({ disk: createNodeDisk(), gh, whileReading: (read) => read() }, storiesRoot, 'ACME-300', choice, TAKEN);
  };

  it('creates the folder of ACME-302 and saves its repo and branch in pr-branches.json, version 1, with no fork, and calls neither gh nor git', async () => {
    expect(await register(`${ADDRESS}ACME-302-export-totals`)).toEqual({ kind: 'created', key: 'ACME-302' });
    expect(await readdir(join(storiesRoot, 'ACME-300', 'ACME-302'))).toEqual([]);
    const text = await readFile(join(storiesRoot, '.ticketree', 'pr-branches.json'), 'utf8');
    expect(JSON.parse(text)).toEqual({ version: 1, subtasks: { 'ACME-302': { repo: 'billing-api', branch: 'ACME-302-export-totals' } } });
    expect(text).not.toContain('fork');
    await expect(access(calls)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('keeps the entry of the branch, with no fork, beside the one of another Sub-task when the file is written again', async () => {
    await register(`${ADDRESS}ACME-302-export-totals`);
    expect(await register(`${ADDRESS}feature/acme-303-export`)).toEqual({ kind: 'created', key: 'ACME-303' });
    const saved: unknown = JSON.parse(await readFile(join(storiesRoot, '.ticketree', 'pr-branches.json'), 'utf8'));
    expect(saved).toEqual({
      version: 1,
      subtasks: {
        'ACME-302': { repo: 'billing-api', branch: 'ACME-302-export-totals' },
        'ACME-303': { repo: 'billing-api', branch: 'feature/acme-303-export' },
      },
    });
    await expect(access(calls)).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
