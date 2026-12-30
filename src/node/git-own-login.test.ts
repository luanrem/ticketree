import { execFile } from 'node:child_process';
import { chmod, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { callEnvironment, type CallEnvironmentSource, type Credential } from '../core/call-environment.ts';
import { fakeGh } from './fake-gh.ts';
import { fakeGit } from './fake-git.ts';
import { createNodeGh } from './gh.ts';
import { createNodeGit } from './git.ts';

const run = promisify(execFile);

const TOKENS = { GH_TOKEN: 'ghs_fake_token_for_tests', GITHUB_TOKEN: 'ghs_fake_github', GH_ENTERPRISE_TOKEN: 'ghs_fake_enterprise', GITHUB_ENTERPRISE_TOKEN: 'ghs_fake_github_enterprise' };
const OTHERS = { GH_HOST: 'github.example', GITHUB_USER: 'someone', GH_TOKEN_FILE: '/tmp/token', TICKETREE_FAKE: 'kept' };
const HELPER_KEY = 'credential.https://github.com.helper';
const HELPER_VALUE = '!gh auth git-credential';
/** Variables that the shell of a fake executable sets or changes by itself, so that they say nothing of what it received. */
const SET_BY_THE_SHELL = ['PWD', 'OLDPWD', 'SHLVL', '_'];

/** A small environment for the tests: the machine's PATH and HOME, and a git whose configuration is none of the machine's. Few variables, so that what a fake executable received is easy to compare. */
function cleanBase(): NodeJS.ProcessEnv {
  return { PATH: process.env.PATH, HOME: process.env.HOME, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
}

/** What the variables of the environment of a process say, as the output of `env` gives them: one `NAME=value` for each line. */
function parseEnvironment(text: string): Record<string, string> {
  const received: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const at = line.indexOf('=');
    if (at > 0) received[line.slice(0, at)] = line.slice(at + 1);
  }
  return received;
}

describe('the environment the git adapter gives to git, from the source it is given at each call', () => {
  let folder: string;
  let recorded: string;
  let environment: NodeJS.ProcessEnv;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-own-login-'));
    recorded = join(folder, 'env.txt');
    // A git that writes the environment it received, and answers `true` to the question of the shallow clone so that the Unshallow runs all of its commands.
    environment = await fakeGit(folder, `env > '${recorded}'\nif [ "$1 $2" = 'rev-parse --is-shallow-repository' ]; then echo true; fi`, { ...cleanBase(), ...TOKENS, ...OTHERS });
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /**
   * Every kind of call of the adapter that the spec names: the fetch, the search of the branch in the remote, the download of the Start, the Unshallow, the Push, and two local readings. `own` is what a kind
   * sets by itself over the environment: the reading of a file asks git for English (docs/reference/git-commands.md).
   */
  const CALLS: { name: string; guarded: boolean; own?: Record<string, string>; call: (source: CallEnvironmentSource) => Promise<unknown> }[] = [
    { name: 'the fetch of the Sync', guarded: true, call: (source) => createNodeGit({ environment: source }).fetch(folder) },
    { name: 'the search of the branches in the remote', guarded: true, call: (source) => createNodeGit({ environment: source }).listRemoteBranches(folder) },
    { name: 'the download of the branch of the Start', guarded: true, call: (source) => createNodeGit({ environment: source }).prepareExistingBranch(folder, 'ACME-101-late-fee') },
    { name: 'the Unshallow', guarded: true, call: (source) => createNodeGit({ environment: source }).unshallow(folder) },
    { name: 'the Push', guarded: true, call: (source) => createNodeGit({ environment: source }).push(folder, 'ACME-101-late-fee') },
    { name: 'the reading of the branch', guarded: false, call: (source) => createNodeGit({ environment: source }).currentBranch(folder) },
    { name: 'the reading of the status of a worktree', guarded: false, call: (source) => createNodeGit({ environment: source }).readWorktreeStatus(folder) },
    { name: 'the reading of the file of the last commit', guarded: false, own: { LC_ALL: 'C' }, call: (source) => createNodeGit({ environment: source }).readCommittedFile(folder, 'README.md') },
  ];

  /** The variables the fake git received in the last call of `call`, which runs with a source that works with `ownLogin`. */
  async function receivedWith(call: (typeof CALLS)[number], ownLogin: boolean): Promise<Record<string, string>> {
    await rm(recorded, { force: true });
    await call.call(() => callEnvironment(environment, ownLogin));
    return parseEnvironment(await readFile(recorded, 'utf8'));
  }

  /** The variables the fake git received, without the ones its shell sets by itself. */
  const withoutShell = (received: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(received).filter(([name]) => !SET_BY_THE_SHELL.includes(name)));

  describe.each(CALLS)('$name', (call) => {
    it('gives git the variables of the environment, the four tokens too, all with the value of the environment, and nothing else but GIT_TERMINAL_PROMPT=0 in a guarded call, with the setting off', async () => {
      const received = withoutShell(await receivedWith(call, false));
      expect(Object.keys(received).sort()).toEqual([...Object.keys(environment), ...Object.keys(call.own ?? {}), ...(call.guarded ? ['GIT_TERMINAL_PROMPT'] : [])].sort());
      expect(received).toEqual({ ...environment, ...call.own, ...(call.guarded && { GIT_TERMINAL_PROMPT: '0' }) });
    });

    it('gives git the variables of the environment but the four tokens, all with the value of the environment, and the two entries of the credential helper and nothing else but GIT_TERMINAL_PROMPT=0 in a guarded call, with the setting on', async () => {
      const received = withoutShell(await receivedWith(call, true));
      const entries = ['GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0', 'GIT_CONFIG_KEY_1', 'GIT_CONFIG_VALUE_1'];
      const kept = Object.fromEntries(Object.entries(environment).filter(([name]) => !(name in TOKENS)));
      expect(Object.keys(received).sort()).toEqual([...Object.keys(kept), ...entries, ...Object.keys(call.own ?? {}), ...(call.guarded ? ['GIT_TERMINAL_PROMPT'] : [])].sort());
      expect(received).toEqual({
        ...kept,
        GIT_CONFIG_COUNT: '2',
        GIT_CONFIG_KEY_0: HELPER_KEY,
        GIT_CONFIG_VALUE_0: '',
        GIT_CONFIG_KEY_1: HELPER_KEY,
        GIT_CONFIG_VALUE_1: HELPER_VALUE,
        ...call.own,
        ...(call.guarded && { GIT_TERMINAL_PROMPT: '0' }),
      });
    });
  });

  it('keeps GIT_TERMINAL_PROMPT=0 over what the environment of the source says, in a guarded call', async () => {
    await rm(recorded, { force: true });
    await createNodeGit({ environment: () => ({ environment: { ...environment, GIT_TERMINAL_PROMPT: '1' }, credential: 'environmentToken' }) }).fetch(folder);
    expect(parseEnvironment(await readFile(recorded, 'utf8')).GIT_TERMINAL_PROMPT).toBe('0');
  });

  it('puts the entries of the helper after the ones the environment of the call already had, and keeps those', async () => {
    const withEntries = { ...environment, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'user.name', GIT_CONFIG_VALUE_0: 'someone' };
    await rm(recorded, { force: true });
    await createNodeGit({ environment: () => callEnvironment(withEntries, true) }).fetch(folder);
    expect(parseEnvironment(await readFile(recorded, 'utf8'))).toMatchObject({
      GIT_CONFIG_COUNT: '3',
      GIT_CONFIG_KEY_0: 'user.name',
      GIT_CONFIG_VALUE_0: 'someone',
      GIT_CONFIG_KEY_1: HELPER_KEY,
      GIT_CONFIG_VALUE_1: '',
      GIT_CONFIG_KEY_2: HELPER_KEY,
      GIT_CONFIG_VALUE_2: HELPER_VALUE,
    });
  });

  it('gives git the environment of the option env as it is when it has no source, as it did before', async () => {
    await rm(recorded, { force: true });
    await createNodeGit({ env: environment }).fetch(folder);
    const received = parseEnvironment(await readFile(recorded, 'utf8'));
    for (const [name, value] of Object.entries(TOKENS)) expect(received[name], name).toBe(value);
    for (const name of Object.keys(received)) expect(name, name).not.toMatch(/^GIT_CONFIG_(COUNT|KEY_|VALUE_)/);
  });

  it('asks the source at each call, so that the call after a change of the setting already runs with the new environment', async () => {
    const strict = await fakeGit(folder, `if [ -n "$GH_TOKEN" ]; then echo 'remote: no access' >&2; exit 1; fi`, { ...cleanBase(), ...TOKENS });
    let ownLogin = false;
    const git = createNodeGit({ environment: () => callEnvironment(strict, ownLogin) });
    const kinds: string[] = [];
    for (const value of [false, true, false]) {
      ownLogin = value;
      kinds.push((await git.fetch(folder)).kind);
    }
    expect(kinds).toEqual(['failed', 'fetched', 'failed']);
  });

  describe('the credential that a failed fetch ran with', () => {
    let failing: NodeJS.ProcessEnv;

    beforeAll(async () => {
      failing = await fakeGit(folder, `echo 'fatal: repository not found' >&2; exit 128`, { ...cleanBase(), ...TOKENS });
    });

    it.each<[string, boolean, Credential]>([
      ['the login of gh', true, 'ownGhLogin'],
      ['the token of the environment', false, 'environmentToken'],
    ])('is the one the source gave that call, with %s', async (_name, ownLogin, credential) => {
      const git = createNodeGit({ environment: () => callEnvironment(failing, ownLogin) });
      expect(await git.fetch(folder)).toEqual({ kind: 'failed', detail: 'fatal: repository not found', output: 'fatal: repository not found', credential });
    });

    it('is the one of each call, so that a change of the setting between two fetches shows in the second', async () => {
      let ownLogin = false;
      const git = createNodeGit({ environment: () => callEnvironment(failing, ownLogin) });
      const credentials: unknown[] = [];
      for (const value of [false, true]) {
        ownLogin = value;
        credentials.push((await git.fetch(folder) as { credential?: Credential }).credential);
      }
      expect(credentials).toEqual(['environmentToken', 'ownGhLogin']);
    });

    it('is also the one of a fetch that was stopped for taking too long', async () => {
      const slow = await fakeGit(folder, 'sleep 30', { ...cleanBase(), ...TOKENS });
      const git = createNodeGit({ environment: () => callEnvironment(slow, true), fetchTimeoutMs: 300 });
      expect(await git.fetch(folder)).toEqual({ kind: 'failed', detail: 'timed out after 2 minutes', output: 'timed out after 2 minutes', credential: 'ownGhLogin' });
    });

    it('is none when the adapter has no source, and none when the source fails and git does not run', async () => {
      expect(await createNodeGit({ env: failing }).fetch(folder)).toEqual({ kind: 'failed', detail: 'fatal: repository not found', output: 'fatal: repository not found' });
      const broken = createNodeGit({
        environment: () => {
          throw new Error('Could not read the settings.');
        },
      });
      expect(await broken.fetch(folder)).toEqual({ kind: 'failed', detail: 'Could not read the settings.', output: 'Could not read the settings.' });
    });
  });

  describe('when the source fails', () => {
    const failing = (): CallEnvironmentSource => () => {
      throw new Error('Could not read the settings.\nsecond line');
    };

    it('fails each call with the first line of the error as the reason, the way a failure of git does, and does not run git', async () => {
      await rm(recorded, { force: true });
      const git = createNodeGit({ environment: failing() });
      const reason = 'Could not read the settings.';
      expect(await git.fetch(folder)).toEqual({ kind: 'failed', detail: reason, output: reason });
      expect(await git.push(folder, 'ACME-101-late-fee')).toEqual({ kind: 'failed', output: reason });
      expect(await git.listRemoteBranches(folder)).toEqual({ kind: 'failed', output: reason });
      expect(await git.unshallow(folder)).toEqual({ kind: 'failed', detail: reason, output: reason });
      expect(await git.currentBranch(folder)).toEqual({ kind: 'failed', detail: reason });
      expect(await git.readCommittedFile(folder, 'README.md')).toEqual({ kind: 'failed', detail: reason });
      expect(await git.readWorktreeStatus(folder)).toMatchObject({ kind: 'failed', detail: reason });
      await expect(stat(recorded)).rejects.toMatchObject({ code: 'ENOENT' });
    });

    it('fails with the first line with text when the first line of the error is empty', async () => {
      const git = createNodeGit({
        environment: () => {
          throw new Error('\n  Could not read the settings.\nsecond line');
        },
      });
      expect(await git.fetch(folder)).toMatchObject({ kind: 'failed', detail: 'Could not read the settings.' });
    });
  });
});

describe('the credential helper of git in the sandbox, with a gh that answers to auth git-credential', () => {
  let folder: string;
  let sandbox: Sandbox;
  let environment: NodeJS.ProcessEnv;
  let repoHelperCalls: string;
  let ghCalls: string;
  /** The real git, by its whole path, found before a fake is put first in the PATH: the fake that hands the question to it would call itself otherwise. */
  let realGit: string;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-git-credential-'));
    realGit = (await run('sh', ['-c', 'command -v git'])).stdout.trim();
    sandbox = await buildSandbox(join(folder, 'sandbox'));
    repoHelperCalls = join(folder, 'repo-helper-calls.txt');
    ghCalls = join(folder, 'gh-calls.txt');
    await writeFile(repoHelperCalls, '');
    await writeFile(ghCalls, '');
    // A gh that answers like `gh auth git-credential get` of a login: the user and the password, in the format of a helper of git.
    const base = await fakeGh(folder, `echo "$@" >> '${ghCalls}'\nif [ "$1 $2 $3" = 'auth git-credential get' ]; then printf 'username=gh-login-user\\npassword=gh-login-password\\n'; fi`, { ...cleanBase(), ...TOKENS });
    environment = base;
    // A helper that the repo had before, which answers with another credential and writes down that it was asked.
    const helper = join(folder, 'git-credential-before');
    await writeFile(helper, `#!/bin/sh\necho "$1" >> '${repoHelperCalls}'\nprintf 'username=repo-helper-user\\npassword=repo-helper-password\\n'\n`);
    await chmod(helper, 0o755);
    await sandbox.git(sandbox.reference('web-app'), 'config', 'credential.helper', helper);
  }, 60_000);

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  /**
   * What `git credential fill` gives for `https://github.com` in the clone, on a fetch of the git adapter whose source works with `ownLogin`: the credential, as lines. The git of the call is a fake that hands
   * the question to the real git, which then has the environment the adapter gave the fake, and writes the answer to a file.
   */
  async function fill(ownLogin: boolean): Promise<string[]> {
    const answer = join(folder, 'credential-answer.txt');
    await rm(answer, { force: true });
    const forwarding = await fakeGit(folder, `printf 'protocol=https\nhost=github.com\n\n' | '${realGit}' credential fill > '${answer}'`, environment);
    // `fakeGit` puts its folder before the PATH of the machine; the fake gh of the environment has to stay in the PATH, after it.
    forwarding.PATH = `${forwarding.PATH?.split(':')[0]}:${environment.PATH}`;
    const git = createNodeGit({ environment: () => callEnvironment(forwarding, ownLogin) });
    expect(await git.fetch(sandbox.reference('web-app'))).toEqual({ kind: 'fetched' });
    return (await readFile(answer, 'utf8')).split('\n').filter((line) => line !== '');
  }

  it('gives the credential of gh and calls no helper the repo had before, with the setting on', async () => {
    await writeFile(repoHelperCalls, '');
    await writeFile(ghCalls, '');
    const lines = await fill(true);
    expect(lines).toContain('username=gh-login-user');
    expect(lines).toContain('password=gh-login-password');
    expect(await readFile(repoHelperCalls, 'utf8')).toBe('');
    expect((await readFile(ghCalls, 'utf8')).trim()).toBe('auth git-credential get');
  });

  it('calls the helper the repo had and not gh, with the setting off', async () => {
    await writeFile(repoHelperCalls, '');
    await writeFile(ghCalls, '');
    const lines = await fill(false);
    expect(lines).toContain('username=repo-helper-user');
    expect((await readFile(repoHelperCalls, 'utf8')).trim()).toBe('get');
    expect(await readFile(ghCalls, 'utf8')).toBe('');
  });

  it('does not touch a file of configuration of git: the clone has the same configuration after a call with the setting on', async () => {
    const config = join(sandbox.reference('web-app'), '.git', 'config');
    const before = await readFile(config, 'utf8');
    await fill(true);
    expect(await readFile(config, 'utf8')).toBe(before);
    expect(before).not.toContain('gh auth git-credential');
  });

  describe('where the token of the environment is written', () => {
    /** Every file of a folder, with its path, at any depth: the `.git` folders too. */
    async function filesOf(path: string): Promise<string[]> {
      const found: string[] = [];
      for (const entry of await readdir(path, { withFileTypes: true })) {
        const child = join(path, entry.name);
        if (entry.isDirectory()) found.push(...(await filesOf(child)));
        else if (entry.isFile()) found.push(child);
      }
      return found;
    }

    it.each([[false], [true]])('is no file of the sandbox nor of the folder of the test, after the fetch and the reading of a pull request, with the setting on = %s', async (ownLogin) => {
      const ghEnvironment = await fakeGh(folder, `echo '{"headRefName":"ACME-302-export-csv","isCrossRepository":false,"number":61,"title":"ACME-302: export invoices to CSV"}'`, environment);
      const source: CallEnvironmentSource = () => callEnvironment(ghEnvironment, ownLogin);
      const reference = sandbox.reference('web-app');
      expect(await createNodeGit({ environment: source }).fetch(reference)).toEqual({ kind: 'fetched' });
      expect((await createNodeGh({ environment: source }).readPr(reference, 'https://github.example/acme/web-app/pull/61')).kind).toBe('pr');
      for (const file of await filesOf(folder)) {
        const text = await readFile(file);
        for (const token of Object.values(TOKENS)) expect(text.includes(token), `${token} in ${file}`).toBe(false);
      }
    });
  });
});
