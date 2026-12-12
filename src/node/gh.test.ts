import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readPrList } from '../core/gh-pr-list.ts';
import { fakeGh } from './fake-gh.ts';
import { createNodeGh } from './gh.ts';

const FIXTURES = resolve(import.meta.dirname, '../../fixtures/gh');

describe('what the gh adapter says about the pull requests of a branch', () => {
  let folder: string;
  let worktree: string;

  beforeAll(async () => {
    folder = await realpath(await mkdtemp(join(tmpdir(), 'ticketree-gh-')));
    worktree = join(folder, 'ACME-101', 'billing-api');
    await mkdir(worktree, { recursive: true });
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** An adapter whose `gh` is the script `body`. */
  async function ghRunning(body: string, timeoutMs?: number): Promise<ReturnType<typeof createNodeGh>> {
    return createNodeGh({ env: await fakeGh(folder, body, process.env), timeoutMs });
  }

  it.each([['pr-list-acme-101.json'], ['pr-list-acme-201.json'], ['pr-list-acme-202.json']])('gives, for the recorded answer %s, the same list that the core reads from it', async (name) => {
    const gh = await ghRunning(`cat '${join(FIXTURES, name)}'`);
    const reading = await gh.listBranchPrs(worktree, 'ACME-101-late-fee');
    expect(reading).toEqual(readPrList(await readFile(join(FIXTURES, name), 'utf8')));
    expect(reading.kind).toBe('list');
  });

  it('runs only gh pr list, with the branch, every state and the fields of the command, in the folder of the worktree', async () => {
    const asked = join(folder, 'asked.txt');
    const gh = await ghRunning(`pwd > '${asked}'; printf '%s\\n' "$@" >> '${asked}'; echo '[]'`);
    await gh.listBranchPrs(worktree, 'ACME-101-late-fee');
    expect((await readFile(asked, 'utf8')).split('\n')).toEqual([
      worktree,
      'pr',
      'list',
      '--head',
      'ACME-101-late-fee',
      '--state',
      'all',
      '--limit',
      '100',
      '--json',
      'number,title,state,isDraft,url,isCrossRepository,statusCheckRollup',
      '',
    ]);
  });

  it('runs gh with GH_PROMPT_DISABLED=1, so that it never stops to ask anything, whatever the environment it was given', async () => {
    const { GH_PROMPT_DISABLED: _asked, ...without } = await fakeGh(folder, 'echo "prompt disabled=$GH_PROMPT_DISABLED" >&2; exit 1', process.env);
    expect(await createNodeGh({ env: without }).listBranchPrs(worktree, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'prompt disabled=1' });
  });

  it('keeps the rest of the environment it was given, which is where gh finds its token', async () => {
    const env = await fakeGh(folder, 'echo "host=$GH_HOST" >&2; exit 1', process.env);
    expect(await createNodeGh({ env: { ...env, GH_HOST: 'github.example' } }).listBranchPrs(worktree, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'host=github.example' });
  });

  it('fails with the first line with text of the error gh wrote, trimmed, when it exits with a code other than 0', async () => {
    const gh = await ghRunning(`printf '\\n   \\n  HTTP 404: Not Found (https://api.github.example/graphql)  \\nsecond line\\n' >&2; exit 1`);
    expect(await gh.listBranchPrs(worktree, 'ACME-201-invoice-filters')).toEqual({ kind: 'failed', detail: 'HTTP 404: Not Found (https://api.github.example/graphql)' });
  });

  it('fails with gh failed when gh exits with a code other than 0 and writes nothing, even if it wrote a list', async () => {
    const gh = await ghRunning(`echo '[]'; exit 1`);
    expect(await gh.listBranchPrs(worktree, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'gh failed' });
  });

  it('fails with gh failed when gh exits with a code other than 0 and writes only spaces and blank lines', async () => {
    const gh = await ghRunning(`printf '  \\n\\n \\t \\n' >&2; exit 1`);
    expect(await gh.listBranchPrs(worktree, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'gh failed' });
  });

  it('fails with worktree folder not found, and does not run gh, when the folder of the worktree does not exist', async () => {
    const asked = join(folder, 'asked-missing.txt');
    const gh = await ghRunning(`touch '${asked}'; echo '[]'`);
    expect(await gh.listBranchPrs(join(folder, 'ACME-101', 'gone'), 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'worktree folder not found' });
    await expect(access(asked)).rejects.toThrow();
  });

  it('fails with worktree folder not found, and does not run gh, when the folder of the worktree is a file', async () => {
    const asked = join(folder, 'asked-file.txt');
    const file = join(folder, 'ACME-101', 'a-file');
    await writeFile(file, '');
    const gh = await ghRunning(`touch '${asked}'; echo '[]'`);
    expect(await gh.listBranchPrs(file, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'worktree folder not found' });
    await expect(access(asked)).rejects.toThrow();
  });

  it('fails with unexpected answer from gh when gh answers with a text that is not JSON', async () => {
    const gh = await ghRunning(`echo 'no pull requests found for branch "ACME-202-filter-types"'`);
    expect(await gh.listBranchPrs(worktree, 'ACME-202-filter-types')).toEqual({ kind: 'failed', detail: 'unexpected answer from gh' });
  });

  it('fails with gh is not installed when gh does not start (ENOENT), with a PATH that has no gh, whatever the machine has', async () => {
    const gh = createNodeGh({ env: { ...process.env, PATH: join(folder, 'no-gh-here') } });
    expect(await gh.listBranchPrs(worktree, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'gh is not installed' });
  });

  it('fails, and throws nothing, when Node refuses to start gh at once, with the message of the system', async () => {
    // A NUL in an argument makes Node throw before there is a process, as it does with `spawn ENOTDIR` for a folder that is a file.
    const gh = await ghRunning(`echo '[]'`);
    const reading = await gh.listBranchPrs(worktree, 'ACME-101-late\0fee');
    expect(reading.kind).toBe('failed');
    expect(reading.kind === 'failed' ? reading.detail : '').toContain('null bytes');
  });

  it('stops a question that takes longer than the limit, and fails with timed out after 30 seconds, whatever the limit of the test', async () => {
    // `exec` makes the sleep the process that the limit stops.
    const gh = await ghRunning('exec sleep 30', 400);
    const started = Date.now();
    expect(await gh.listBranchPrs(worktree, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'timed out after 30 seconds' });
    // It does not wait for the sleeping gh: the limit was 0.4 s.
    expect(Date.now() - started).toBeLessThan(10_000);
  });

  it('does not stop a question that ends before the limit', async () => {
    const gh = await ghRunning(`sleep 0.2; cat '${join(FIXTURES, 'pr-list-acme-101.json')}'`, 60_000);
    expect(await gh.listBranchPrs(worktree, 'ACME-101-late-fee')).toMatchObject({ kind: 'list', prs: [{ number: 220 }] });
  });
});
