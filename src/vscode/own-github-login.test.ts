import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as vscode from 'vscode';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES } from '../../sim/ports/example-worktrees.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import type { DiskPort, GhPort, GitPort } from '../core/ports.ts';
import { SYNC_ALL } from '../core/sync-repos.ts';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { fakeGit } from '../node/fake-git.ts';
import { createNodeGh } from '../node/gh.ts';
import { createNodeGit } from '../node/git.ts';
import { DIAGNOSE } from '../core/no-access.ts';
import { ownLoginEnvironment } from './own-github-login.ts';
import { WORKTREE_QUIET_TIME_MS } from './quiet.ts';

const VIEW = 'ticketree.stories';
const FIXTURES = resolve(import.meta.dirname, '../../fixtures/gh');
const TOKEN = 'ghs_fake_token_for_tests';
const STORY_300 = '300 Export invoices to CSV';
const URL_61 = 'https://github.example/acme/web-app/pull/61';
const SETTING = 'ticketree.useOwnGitHubLogin';

/** The answer of a gh to `pr view` for the pull request #61, which has no worktree: the branch of the Sub-task ACME-302. */
const PR_61 = JSON.stringify({ headRefName: 'ACME-302-export-csv', isCrossRepository: false, number: 61, title: 'ACME-302: export invoices to CSV' });

describe('the own GitHub login, with the real gh adapter over a gh that fails when it is given a token', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let root: string;
  let calls: string;
  let environment: NodeJS.ProcessEnv;

  /** A gh that answers only to a call with no token variable, as the one of a login that reaches the repo: the recorded pull request #220 for the branch of ACME-101, and #61 for its address. */
  const GH = (calls: string, withoutLogin = false): string => `
echo "$@" >> '${calls}'
if [ -n "$GH_TOKEN$GITHUB_TOKEN$GH_ENTERPRISE_TOKEN$GITHUB_ENTERPRISE_TOKEN" ]; then
  printf 'HTTP 403: Resource not accessible by integration\\nsecond line\\n' >&2
  exit 1
fi
${withoutLogin ? "printf 'You are not logged into any GitHub hosts. To log in, run: gh auth login\\nsecond line\\n' >&2; exit 1" : ''}
if [ "$1 $2" = 'pr list' ]; then
  if [ "$4" = 'ACME-101-late-fee' ]; then cat '${join(FIXTURES, 'pr-list-acme-101.json')}'; else echo '[]'; fi
elif [ "$1 $2" = 'pr view' ]; then
  echo '${PR_61}'
fi
`;

  /** Writes the gh of the test, with the token of the environment in front of its PATH. */
  async function installGh(withoutLogin = false): Promise<void> {
    const bin = await mkdtemp(join(folder, 'bin-'));
    await writeFile(join(bin, 'gh'), `#!/bin/sh\n${GH(calls, withoutLogin)}\n`);
    await chmod(join(bin, 'gh'), 0o755);
    environment = { ...process.env, GH_TOKEN: TOKEN, PATH: `${bin}:${process.env.PATH ?? ''}` };
  }

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-own-login-'));
    root = join(folder, 'workspace');
    calls = join(folder, 'calls.txt');
    // The real gh runs in the folder of each worktree, which has to exist.
    for (const { path } of EXAMPLE_WORKTREES) await mkdir(join(root, path), { recursive: true });
    await mkdir(join(root, 'z-tickets'), { recursive: true });
  });

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  beforeEach(async () => {
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await writeFile(calls, '');
    await installGh();
  });

  afterEach(async () => {
    await turnedOn.turnOff();
  });

  /** A port, with the number of the calls the extension made to any of its members, counted at the moment it calls. */
  function counting<Port extends object>(inner: Port): { port: Port; calls: () => number } {
    let count = 0;
    const port = Object.fromEntries(
      Object.entries(inner).map(([name, member]) => [name, typeof member === 'function' ? (...args: unknown[]): unknown => (count++, (member as (...given: unknown[]) => unknown)(...args)) : member]),
    ) as Port;
    return { port, calls: () => count };
  }

  function open(git: GitPort = fetchedAt(createExampleGit(root)), gh: GhPort = createNodeGh({ environment: ownLoginEnvironment(environment) })): void {
    host.setWorkspaceFolders([root]);
    turnedOn.start(host.createContext(), {
      disk: createExampleDisk(root),
      git,
      gh,
      install: createMemoryInstall(),
      claudeCli: createMemoryClaudeCli(),
      clock: createManualClock(),
    });
  }

  /** Changes the setting with the fake clock on, and lets it run past the longest quiet time of the extension, so that a call the change would cause after its wait has been made by the time this returns. */
  async function changeSettingAndLetQuietTimePass(value: boolean): Promise<void> {
    vi.useFakeTimers();
    try {
      host.setConfiguration({ [SETTING]: value }, 'user');
      await vi.advanceTimersByTimeAsync(WORKTREE_QUIET_TIME_MS + 1);
    } finally {
      vi.useRealTimers();
    }
  }

  const prRow = async (): Promise<RowSnapshot | undefined> => findRow((await readView(VIEW, manifest)).rows, '101 billing-api')?.children.find((row) => row.contextValue.startsWith('pr'));
  const prDescription = async (): Promise<string | undefined> => (await prRow())?.description;
  const asked = async (): Promise<string[]> => (await readFile(calls, 'utf8')).split('\n').filter((line) => line !== '');

  /** Opens the window and waits until the line `pr` of ACME-101 says something. */
  async function openAndRead(): Promise<void> {
    open();
    await vi.waitFor(async () => expect(await prDescription()).toBeDefined(), { timeout: 5000 });
  }

  it('shows the row pr of ACME-101 with no access, and the first line of the error of gh as its tooltip, with the setting off and the token in the environment', async () => {
    await openAndRead();
    expect(await prRow()).toMatchObject({ description: 'no access', tooltip: 'HTTP 403: Resource not accessible by integration', contextValue: 'pr.noAccess' });
  });

  it('shows the row pr of ACME-101 with open · CI passing after the next Sync, with the setting on in the user settings', async () => {
    host.setConfiguration({ [SETTING]: true }, 'user');
    await openAndRead();
    expect(await prDescription()).toBe('open · CI passing');
  });

  it('shows no access with the setting on only in the workspace settings, which are no place for it', async () => {
    host.setConfiguration({ [SETTING]: true });
    await openAndRead();
    expect(await prDescription()).toBe('no access');
  });

  it.each([['the text true', 'true'], ['the number 1', 1], ['an object', { on: true }], ['false', false]])('shows no access with %s as the value in the user settings, which is no yes', async (_what, value) => {
    host.setConfiguration({ [SETTING]: value }, 'user');
    await openAndRead();
    expect(await prDescription()).toBe('no access');
  });

  it('changes the next call with the setting turned on while the extension is on, with no new start and no call of gh or of git made by the change alone', async () => {
    const git = counting(fetchedAt(createExampleGit(root)));
    const gh = counting(createNodeGh({ environment: ownLoginEnvironment(environment) }));
    open(git.port, gh.port);
    await vi.waitFor(async () => expect(await prDescription()).toBe('no access'), { timeout: 5000 });
    const ghBefore = gh.calls();
    const gitBefore = git.calls();
    await changeSettingAndLetQuietTimePass(true);
    expect(gh.calls()).toBe(ghBefore);
    expect(git.calls()).toBe(gitBefore);
    expect(await prDescription()).toBe('no access');
    await vscode.commands.executeCommand(SYNC_ALL.command);
    await vi.waitFor(async () => expect(await prDescription()).toBe('open · CI passing'), { timeout: 5000 });
  });

  it('goes back to no access at the next Sync after the setting is turned off', async () => {
    host.setConfiguration({ [SETTING]: true }, 'user');
    await openAndRead();
    expect(await prDescription()).toBe('open · CI passing');
    host.setConfiguration({ [SETTING]: false }, 'user');
    await vscode.commands.executeCommand(SYNC_ALL.command);
    await vi.waitFor(async () => expect(await prDescription()).toBe('no access'), { timeout: 5000 });
  });

  it('shows no access with the first line of the error in the tooltip, and opens no box for a password or a token, with the setting on and no login in gh', async () => {
    await installGh(true);
    host.setConfiguration({ [SETTING]: true }, 'user');
    await openAndRead();
    expect(await prRow()).toMatchObject({ description: 'no access', tooltip: 'You are not logged into any GitHub hosts. To log in, run: gh auth login' });
    expect(host.inputBoxes).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  it('shows no access with the first line of the error of the reading of the setting as the reason, when VS Code cannot read the settings, and nothing else changes', async () => {
    host.setConfiguration({ [SETTING]: true }, 'user');
    host.failConfigurationInspects('Cannot read the settings.\nsecond line');
    await openAndRead();
    expect(await prRow()).toMatchObject({ description: 'no access', tooltip: 'Cannot read the settings.' });
    expect(await asked()).toEqual([]);
    expect(host.messages).toEqual([]);
  });

  describe('the git of the fetch of the Sync, the real git adapter over a git that writes what it received', () => {
    let gitCalls: string;

    /** A git that writes, for each call, its folder and the token variables and the entries of the credential helper it received. */
    async function installGit(): Promise<NodeJS.ProcessEnv> {
      gitCalls = join(folder, 'git-calls.txt');
      await writeFile(gitCalls, '');
      for (const repo of REFERENCE_REPOS) await mkdir(join(root, repo), { recursive: true });
      // The variables of the machine that the test looks at are out of the environment, so that what the git received is only what the test put in.
      const base = { ...environment };
      for (const name of ['GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'GITHUB_ENTERPRISE_TOKEN']) delete base[name];
      for (const name of Object.keys(base)) if (name.startsWith('GIT_CONFIG_')) delete base[name];
      return fakeGit(folder, `{ echo "CALL $PWD"; env | grep -E '^(GH_TOKEN|GITHUB_TOKEN|GH_ENTERPRISE_TOKEN|GITHUB_ENTERPRISE_TOKEN|GIT_CONFIG_COUNT|GIT_CONFIG_VALUE_1)='; } >> '${gitCalls}'`, base);
    }

    /** What each call that git got received: the lines after its `CALL`, up to the next one. */
    const received = async (): Promise<string[][]> =>
      (await readFile(gitCalls, 'utf8'))
        .split(/^CALL .*$/m)
        .slice(1)
        .map((block) => block.split('\n').filter((line) => line !== '').sort());

    /** Opens the window with the fetch of the real adapter over the fake git, counted at the call of the extension; everything else the sim answers, so that the tree reads as the example. */
    function openWith(withGit: NodeJS.ProcessEnv): () => number {
      const inner = fetchedAt(createExampleGit(root));
      const real = createNodeGit({ environment: ownLoginEnvironment(withGit) });
      const fetches = counting({ fetch: (folder: string) => real.fetch(folder) });
      open({ ...inner, ...fetches.port });
      return fetches.calls;
    }

    it('gives the fetch of the next Sync git with no token variable and with the credential helper, after the setting is turned on with the extension already on, and no git runs because of the change alone', async () => {
      const fetches = openWith(await installGit());
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect((await received()).length).toBeGreaterThan(0), { timeout: 5000 });
      const before = await received();
      for (const call of before) expect(call).toEqual(expect.arrayContaining([`GH_TOKEN=${TOKEN}`]));
      for (const call of before) expect(call.join('\n')).not.toContain('GIT_CONFIG_COUNT');
      const fetchesBefore = fetches();
      await changeSettingAndLetQuietTimePass(true);
      expect(fetches()).toBe(fetchesBefore);
      expect(await received()).toEqual(before);
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect((await received()).length).toBeGreaterThan(before.length), { timeout: 5000 });
      for (const call of (await received()).slice(before.length)) expect(call).toEqual(['GIT_CONFIG_COUNT=2', 'GIT_CONFIG_VALUE_1=!gh auth git-credential']);
    });

    it('gives the fetch git with the token variables again after the setting is turned off', async () => {
      host.setConfiguration({ [SETTING]: true }, 'user');
      openWith(await installGit());
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect((await received()).length).toBeGreaterThan(0), { timeout: 5000 });
      const before = (await received()).length;
      host.setConfiguration({ [SETTING]: false }, 'user');
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect((await received()).length).toBeGreaterThan(before), { timeout: 5000 });
      for (const call of (await received()).slice(before)) expect(call).toEqual([`GH_TOKEN=${TOKEN}`]);
    });

    it('gives the fetch git with the token variables with the setting on only in the workspace settings, which are no place for it', async () => {
      host.setConfiguration({ [SETTING]: true });
      openWith(await installGit());
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect((await received()).length).toBeGreaterThan(0), { timeout: 5000 });
      for (const call of await received()) expect(call).toEqual([`GH_TOKEN=${TOKEN}`]);
    });
  });

  describe('the Diagnose of a repo whose fetch failed, the real git adapter over a git that fails', () => {
    const REPO = 'billing-api';

    /** A git that fails every call, the way a remote that the credential does not reach does. */
    async function installFailingGit(): Promise<NodeJS.ProcessEnv> {
      for (const repo of REFERENCE_REPOS) await mkdir(join(root, repo), { recursive: true });
      return fakeGit(folder, `echo 'fatal: repository not found' >&2; exit 128`, environment);
    }

    function openWith(withGit: NodeJS.ProcessEnv): void {
      const inner = fetchedAt(createExampleGit(root));
      const real = createNodeGit({ environment: ownLoginEnvironment(withGit) });
      host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
      open({ ...inner, fetch: (folder) => real.fetch(folder) });
    }

    /** Presses the button Diagnose of the repo, and gives the lines it wrote to the output channel. */
    async function diagnose(): Promise<string[]> {
      const before = host.outputLines('Ticketree').length;
      await vscode.commands.executeCommand(DIAGNOSE.command, await treeRow('ticketree.reference', REPO));
      return host.outputLines('Ticketree').slice(before);
    }

    const block = (credentials: string): string[] => [`Diagnose ${REPO}`, `Folder: ${root}/${REPO}`, 'Command: git fetch --prune origin', credentials, 'fatal: repository not found'];

    it('says the environment token when the fetch failed with the setting off, and still does after the setting is turned on, until a fetch fails again', async () => {
      openWith(await installFailingGit());
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect(await diagnose()).toEqual(block('Credentials: environment token')), { timeout: 5000 });
      host.setConfiguration({ [SETTING]: true }, 'user');
      expect(await diagnose()).toEqual(block('Credentials: environment token'));
    });

    it('says your gh login when a Sync with the setting on fails again, and the environment token once the setting is off and a fetch fails again', async () => {
      openWith(await installFailingGit());
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect(await diagnose()).toEqual(block('Credentials: environment token')), { timeout: 5000 });
      host.setConfiguration({ [SETTING]: true }, 'user');
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect(await diagnose()).toEqual(block('Credentials: your gh login')), { timeout: 5000 });
      host.setConfiguration({ [SETTING]: false }, 'user');
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect(await diagnose()).toEqual(block('Credentials: environment token')), { timeout: 5000 });
    });

    it('shows no token, user or account in what it wrote, with the setting on', async () => {
      host.setConfiguration({ [SETTING]: true }, 'user');
      openWith(await installFailingGit());
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect(await diagnose()).toEqual(block('Credentials: your gh login')), { timeout: 5000 });
      expect(JSON.stringify(host.outputLines('Ticketree'))).not.toContain(TOKEN);
    });
  });

  describe('where the token of the environment is written, with the extension on and the real adapters over a git and a gh that fail', () => {
    /** The text of every file of the disk of the workspace, state folder and workspace settings included, with its path. */
    async function filesOf(disk: DiskPort, path: string): Promise<{ path: string; text: string }[]> {
      const found: { path: string; text: string }[] = [];
      for (const entry of await disk.list(path)) {
        const child = `${path}/${entry.name}`;
        if (await disk.isDirectory(child)) found.push(...(await filesOf(disk, child)));
        else found.push({ path: child, text: (await disk.readText(child)) ?? '' });
      }
      return found;
    }

    it.each([[false], [true]])('is in no file of the state folder, no setting of the workspace and no line of the output channel, after the fetch that fails and the reading of a pull request, with the setting on = %s', async (ownLogin) => {
      const gitCalls = join(folder, 'git-calls-leak.txt');
      await writeFile(gitCalls, '');
      for (const repo of REFERENCE_REPOS) await mkdir(join(root, repo), { recursive: true });
      const withGit = await fakeGit(folder, `echo "$@" >> '${gitCalls}'\nprintf 'fatal: unable to access the remote: HTTP 403\\nsecond line\\n' >&2\nexit 1`, environment);
      if (ownLogin) host.setConfiguration({ [SETTING]: true }, 'user');
      const disk = createExampleDisk(root);
      const inner = fetchedAt(createExampleGit(root));
      const real = createNodeGit({ environment: ownLoginEnvironment(withGit) });
      host.setWorkspaceFolders([root]);
      turnedOn.start(host.createContext(), {
        disk,
        git: { ...inner, fetch: (repo) => real.fetch(repo) },
        // The gh is the one of the test, in front of the PATH of `environment`: the PATH of the fake git has the fake git in front of the one of the machine, and not that folder.
        gh: createNodeGh({ environment: ownLoginEnvironment(environment) }),
        install: createMemoryInstall(),
        claudeCli: createMemoryClaudeCli(),
        clock: createManualClock(),
      });
      await vi.waitFor(async () => expect(await prDescription()).toBeDefined(), { timeout: 5000 });
      await vscode.commands.executeCommand(SYNC_ALL.command);
      await vi.waitFor(async () => expect((await readFile(gitCalls, 'utf8')).trim()).not.toBe(''), { timeout: 5000 });
      // The reading of a pull request by its address.
      host.answerInputBoxes(URL_61);
      await vscode.commands.executeCommand('ticketree.addExistingSubtask', await treeRow(VIEW, STORY_300));
      // The reading went through the gh of the test, so that what that gh writes is what the search below looks at.
      await vi.waitFor(async () => expect((await asked()).some((line) => line.startsWith('pr view '))).toBe(true), { timeout: 5000 });
      // The channel says something: the fetch failed with the text of git, which the test needs to be there, so that an empty channel does not pass for a clean one.
      await vi.waitFor(() => expect(host.outputLines('Ticketree').join('\n')).toContain('HTTP 403'), { timeout: 5000 });
      const written = [
        ...(await filesOf(disk, root)).map((file) => `${file.path}\n${file.text}`),
        JSON.stringify(host.configurationUpdates),
        ...host.outputLines('Ticketree'),
      ];
      expect(written.length).toBeGreaterThan(0);
      for (const text of written) expect(text).not.toContain(TOKEN);
    });
  });

  describe('Add existing Sub-task… with the address of a pull request that the token does not reach', () => {
    async function addByAddress(): Promise<void> {
      const story = await treeRow(VIEW, STORY_300);
      host.answerInputBoxes(URL_61);
      await vscode.commands.executeCommand('ticketree.addExistingSubtask', story);
    }

    const subtasks = async (): Promise<string[][]> => (findRow((await readView(VIEW, manifest)).rows, STORY_300)?.children ?? []).filter((row) => row.contextValue.startsWith('subtask')).map((row) => [row.label, row.description]);

    it('warns Cannot read that pull request: no access. and registers nothing with the setting off', async () => {
      await openAndRead();
      await addByAddress();
      expect(host.messages.map((message) => message.text)).toEqual(['Cannot read that pull request: no access.']);
      expect(await subtasks()).toEqual([['301', 'no worktree']]);
    });

    it('registers the Sub-task of the pull request with the setting on in the user settings', async () => {
      host.setConfiguration({ [SETTING]: true }, 'user');
      await openAndRead();
      await addByAddress();
      expect(host.messages).toEqual([]);
      expect(await subtasks()).toEqual([
        ['301', 'no worktree'],
        ['302 web-app', 'no worktree'],
      ]);
    });
  });
});
