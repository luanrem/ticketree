import { access, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { callEnvironment } from '../core/call-environment.ts';
import { readPrList } from '../core/gh-pr-list.ts';
import { readPrView } from '../core/gh-pr-view.ts';
import { readRepoUrl } from '../core/gh-repo-url.ts';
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

describe('what the gh adapter says about the pull request of an address', () => {
  const URL = 'https://github.example/acme/web-app/pull/58';
  let folder: string;
  let stories: string;

  beforeAll(async () => {
    folder = await realpath(await mkdtemp(join(tmpdir(), 'ticketree-gh-view-')));
    stories = join(folder, 'z-tickets');
    await mkdir(stories, { recursive: true });
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  async function ghRunning(body: string, timeoutMs?: number): Promise<ReturnType<typeof createNodeGh>> {
    return createNodeGh({ env: await fakeGh(folder, body, process.env), timeoutMs });
  }

  it('criterion 30: gives, for the recorded answer of the pull request #58, the pull request that the core reads from it', async () => {
    const gh = await ghRunning(`cat '${join(FIXTURES, 'pr-view-58.json')}'`);
    const reading = await gh.readPr(stories, URL);
    expect(reading).toEqual(readPrView(await readFile(join(FIXTURES, 'pr-view-58.json'), 'utf8')));
    expect(reading).toEqual({ kind: 'pr', pr: { number: 58, title: 'ACME-201: filter the invoice list', branch: 'ACME-201-invoice-filters', fork: false } });
  });

  it('criterion 30: runs only gh pr view, with the address and the fields of the command, in the Stories folder', async () => {
    const asked = join(folder, 'asked.txt');
    const gh = await ghRunning(`pwd > '${asked}'; printf '%s\\n' "$@" >> '${asked}'; cat '${join(FIXTURES, 'pr-view-58.json')}'`);
    await gh.readPr(stories, URL);
    expect((await readFile(asked, 'utf8')).split('\n')).toEqual([stories, 'pr', 'view', URL, '--json', 'number,title,headRefName,isCrossRepository', '']);
  });

  it('criterion 30: runs gh with GH_PROMPT_DISABLED=1, whatever the environment it was given', async () => {
    const { GH_PROMPT_DISABLED: _asked, ...without } = await fakeGh(folder, 'echo "prompt disabled=$GH_PROMPT_DISABLED" >&2; exit 1', process.env);
    expect(await createNodeGh({ env: without }).readPr(stories, URL)).toEqual({ kind: 'failed', detail: 'prompt disabled=1' });
  });

  it('criterion 30: fails with the first line with text of the error gh wrote, trimmed, as for a pull request that the token does not reach', async () => {
    const gh = await ghRunning(`printf '\\n  HTTP 404: Not Found (https://api.github.example/graphql)  \\nsecond line\\n' >&2; exit 1`);
    expect(await gh.readPr(stories, URL)).toEqual({ kind: 'failed', detail: 'HTTP 404: Not Found (https://api.github.example/graphql)' });
  });

  it('criterion 30: fails with gh failed when gh exits with a code other than 0 and writes nothing', async () => {
    const gh = await ghRunning(`cat '${join(FIXTURES, 'pr-view-58.json')}'; exit 1`);
    expect(await gh.readPr(stories, URL)).toEqual({ kind: 'failed', detail: 'gh failed' });
  });

  it('criterion 30: fails with unexpected answer from gh when gh answers with something that is not a pull request', async () => {
    const gh = await ghRunning(`echo '[]'`);
    expect(await gh.readPr(stories, URL)).toEqual({ kind: 'failed', detail: 'unexpected answer from gh' });
  });

  it('criterion 30: fails with gh is not installed when gh does not start (ENOENT), with a PATH that has no gh', async () => {
    const gh = createNodeGh({ env: { ...process.env, PATH: join(folder, 'no-gh-here') } });
    expect(await gh.readPr(stories, URL)).toEqual({ kind: 'failed', detail: 'gh is not installed' });
  });

  it('criterion 30: stops a question that takes longer than the limit, and fails with timed out after 30 seconds, whatever the limit of the test', async () => {
    const gh = await ghRunning('exec sleep 30', 400);
    const started = Date.now();
    expect(await gh.readPr(stories, URL)).toEqual({ kind: 'failed', detail: 'timed out after 30 seconds' });
    expect(Date.now() - started).toBeLessThan(10_000);
  });
});

describe('what the gh adapter says about the address of the repo of a worktree', () => {
  let folder: string;
  let worktree: string;

  beforeAll(async () => {
    folder = await realpath(await mkdtemp(join(tmpdir(), 'ticketree-gh-repo-')));
    worktree = join(folder, 'ACME-202', 'shared-types');
    await mkdir(worktree, { recursive: true });
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  async function ghRunning(body: string, timeoutMs?: number): Promise<ReturnType<typeof createNodeGh>> {
    return createNodeGh({ env: await fakeGh(folder, body, process.env), timeoutMs });
  }

  it('gives, for the recorded answer of shared-types, the address of the repo that the core reads from it', async () => {
    const gh = await ghRunning(`cat '${join(FIXTURES, 'repo-view-shared-types.json')}'`);
    const reading = await gh.repoUrl(worktree);
    expect(reading).toEqual(readRepoUrl(await readFile(join(FIXTURES, 'repo-view-shared-types.json'), 'utf8')));
    expect(reading).toEqual({ kind: 'url', url: 'https://github.example/acme/shared-types' });
  });

  it('runs only gh repo view with the field url, in the folder of the worktree', async () => {
    const asked = join(folder, 'asked.txt');
    const gh = await ghRunning(`pwd > '${asked}'; printf '%s\\n' "$@" >> '${asked}'; cat '${join(FIXTURES, 'repo-view-shared-types.json')}'`);
    await gh.repoUrl(worktree);
    expect((await readFile(asked, 'utf8')).split('\n')).toEqual([worktree, 'repo', 'view', '--json', 'url', '']);
  });

  it('runs gh with GH_PROMPT_DISABLED=1, whatever the environment it was given', async () => {
    const { GH_PROMPT_DISABLED: _asked, ...without } = await fakeGh(folder, 'echo "prompt disabled=$GH_PROMPT_DISABLED" >&2; exit 1', process.env);
    expect(await createNodeGh({ env: without }).repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'prompt disabled=1' });
  });

  it('fails with the first line with text of the error gh wrote, trimmed', async () => {
    const gh = await ghRunning(`printf '\\n  none of the git remotes point to a known GitHub host  \\nsecond line\\n' >&2; exit 1`);
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'none of the git remotes point to a known GitHub host' });
  });

  it('fails with gh failed when gh exits with a code other than 0 and writes nothing', async () => {
    const gh = await ghRunning(`cat '${join(FIXTURES, 'repo-view-shared-types.json')}'; exit 1`);
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'gh failed' });
  });

  it('fails with unexpected answer from gh when gh answers with something that is not the address of a repo', async () => {
    const gh = await ghRunning(`echo '[]'`);
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'unexpected answer from gh' });
  });

  it('fails with worktree folder not found, and does not run gh, when the folder of the worktree does not exist', async () => {
    const asked = join(folder, 'asked-missing.txt');
    const gh = await ghRunning(`echo ran > '${asked}'; cat '${join(FIXTURES, 'repo-view-shared-types.json')}'`);
    expect(await gh.repoUrl(join(folder, 'gone'))).toEqual({ kind: 'failed', detail: 'worktree folder not found' });
    await expect(access(asked)).rejects.toThrow();
  });

  it('fails with gh is not installed when gh does not start (ENOENT), with a PATH that has no gh', async () => {
    const gh = createNodeGh({ env: { ...process.env, PATH: join(folder, 'no-gh-here') } });
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'gh is not installed' });
  });

  it('stops a question that takes longer than the limit, and fails with timed out after 30 seconds, whatever the limit of the test', async () => {
    const gh = await ghRunning('exec sleep 30', 400);
    const started = Date.now();
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'timed out after 30 seconds' });
    expect(Date.now() - started).toBeLessThan(10_000);
  });
});

describe('the environment the gh adapter gives to gh, from the source it is given at each call', () => {
  const TOKENS = { GH_TOKEN: 'ghs_fake_token_for_tests', GITHUB_TOKEN: 'ghs_fake_github', GH_ENTERPRISE_TOKEN: 'ghs_fake_enterprise', GITHUB_ENTERPRISE_TOKEN: 'ghs_fake_github_enterprise' };
  const OTHERS = { GH_HOST: 'github.example', GITHUB_USER: 'someone', GH_TOKEN_FILE: '/tmp/token', TICKETREE_FAKE: 'kept' };
  /** Variables that the shell of a fake executable sets or changes by itself, so that they say nothing of what it received. */
  const SET_BY_THE_SHELL = ['PWD', 'OLDPWD', 'SHLVL', '_'];
  const URL_58 = 'https://github.example/acme/web-app/pull/58';
  let folder: string;
  let worktree: string;

  beforeAll(async () => {
    folder = await realpath(await mkdtemp(join(tmpdir(), 'ticketree-gh-env-')));
    worktree = join(folder, 'ACME-101', 'billing-api');
    await mkdir(worktree, { recursive: true });
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /** A small environment for the tests: the machine's PATH and HOME, and these variables, whose PATH finds a gh that runs `body`. Few variables, so that what gh received is easy to compare. */
  async function environmentOf(body: string, extra: NodeJS.ProcessEnv): Promise<NodeJS.ProcessEnv> {
    return fakeGh(folder, body, { PATH: process.env.PATH, HOME: process.env.HOME, ...extra });
  }

  /** The environment the source gave, and the variables a gh that writes its environment to a file received on one call of the adapter whose source works with `ownLogin`. */
  async function receivedWith(ownLogin: boolean, extra: NodeJS.ProcessEnv): Promise<{ source: NodeJS.ProcessEnv; received: Record<string, string> }> {
    const recorded = join(folder, `env-${ownLogin ? 'own' : 'token'}.txt`);
    const source = await environmentOf(`env > '${recorded}'; echo '[]'`, extra);
    await createNodeGh({ environment: () => callEnvironment(source, ownLogin) }).listBranchPrs(worktree, 'ACME-101-late-fee');
    const received: Record<string, string> = {};
    for (const line of (await readFile(recorded, 'utf8')).split('\n')) {
      const at = line.indexOf('=');
      if (at > 0 && !SET_BY_THE_SHELL.includes(line.slice(0, at))) received[line.slice(0, at)] = line.slice(at + 1);
    }
    return { source, received };
  }

  it('gives gh the variables of the environment, the four tokens too, all with the value of the environment, and GH_PROMPT_DISABLED=1 and nothing else, with the setting off', async () => {
    const { source, received } = await receivedWith(false, { ...TOKENS, ...OTHERS });
    expect(Object.keys(received).sort()).toEqual([...Object.keys(source), 'GH_PROMPT_DISABLED'].sort());
    expect(received).toEqual({ ...source, GH_PROMPT_DISABLED: '1' });
  });

  it('gives gh the variables of the environment the source gave, which are those of the environment but the four tokens and the entries of the credential helper, all with their value, and GH_PROMPT_DISABLED=1 and nothing else, with the setting on', async () => {
    const { source, received } = await receivedWith(true, { ...TOKENS, ...OTHERS });
    // The environment of a call is one for git and for gh (feature 33): the entries of the credential helper of git come with it, and gh does nothing with them.
    const entries = ['GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0', 'GIT_CONFIG_KEY_1', 'GIT_CONFIG_VALUE_1'];
    const kept = Object.fromEntries(Object.entries(source).filter(([name]) => !(name in TOKENS)));
    expect(Object.keys(received).sort()).toEqual([...Object.keys(kept), ...entries, 'GH_PROMPT_DISABLED'].sort());
    expect(received).toEqual({ ...kept, ...callEnvironment({}, true).environment, GH_PROMPT_DISABLED: '1' });
  });

  it('keeps GH_PROMPT_DISABLED=1 over what the environment of the source says', async () => {
    expect((await receivedWith(false, { GH_PROMPT_DISABLED: '0' })).received.GH_PROMPT_DISABLED).toBe('1');
  });

  it('asks the source at each call, so that the call after a change of the setting already runs with the new environment', async () => {
    const environment = await environmentOf(`if [ -n "$GH_TOKEN" ]; then echo 'HTTP 403: no access' >&2; exit 1; fi; echo '[]'`, TOKENS);
    let ownLogin = false;
    const gh = createNodeGh({ environment: () => callEnvironment(environment, ownLogin) });
    const kinds: string[] = [];
    for (const value of [false, true, false]) {
      ownLogin = value;
      kinds.push((await gh.listBranchPrs(worktree, 'ACME-101-late-fee')).kind);
    }
    expect(kinds).toEqual(['failed', 'list', 'failed']);
  });

  it('asks the source for the question about an address and for the one about the repo of a worktree too', async () => {
    const environment = await environmentOf(`if [ -n "$GH_TOKEN" ]; then echo 'HTTP 403: no access' >&2; exit 1; fi; echo '[]'`, TOKENS);
    let ownLogin = false;
    const gh = createNodeGh({ environment: () => callEnvironment(environment, ownLogin) });
    expect(await gh.readPr(folder, URL_58)).toEqual({ kind: 'failed', detail: 'HTTP 403: no access' });
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'HTTP 403: no access' });
    ownLogin = true;
    expect(await gh.readPr(folder, URL_58)).toEqual({ kind: 'failed', detail: 'unexpected answer from gh' });
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'unexpected answer from gh' });
  });

  it('fails the call with the first line of the error of the source as the reason, when the source fails', async () => {
    const gh = createNodeGh({
      environment: () => {
        throw new Error('Could not read the settings.\nsecond line');
      },
    });
    expect(await gh.listBranchPrs(worktree, 'ACME-101-late-fee')).toEqual({ kind: 'failed', detail: 'Could not read the settings.' });
    expect(await gh.readPr(folder, URL_58)).toEqual({ kind: 'failed', detail: 'Could not read the settings.' });
    expect(await gh.repoUrl(worktree)).toEqual({ kind: 'failed', detail: 'Could not read the settings.' });
  });
});
