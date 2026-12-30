import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS, buildSandbox, type Sandbox } from '../../scripts/sandbox.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { createTurnedOn } from '../../sim/turned-on.ts';
import { host } from '../../sim/vscode/host.ts';
import { DIAGNOSE } from '../core/no-access.ts';
import type { FetchResult, GitPort } from '../core/ports.ts';
import { SYNC_ALL } from '../core/sync-repos.ts';
import { createNodeDisk } from '../node/disk.ts';
import { createNodeGit } from '../node/git.ts';
import { start } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const ROOT = '/workspace';
const ACME_101 = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
const MISSING = "fatal: '/sandbox/remotes/missing.git' does not appear to be a git repository";
const failure = (detail: string, output = detail): FetchResult => ({ kind: 'failed', detail, output });

async function pressAll(): Promise<void> {
  await vscode.commands.executeCommand(SYNC_ALL.command);
}

async function referenceView(): Promise<{ description: string; rows: RowSnapshot[] }> {
  const view = await readView('ticketree.reference', manifest);
  return { description: view.description, rows: view.rows };
}

async function storiesRow(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView('ticketree.stories', manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

/** The example git, with the fetch of some folders answering as the test says. */
function fetching(answers: Record<string, (attempt: number) => FetchResult>): GitPort {
  const example = createExampleGit(ROOT);
  const attempts = new Map<string, number>();
  return {
    ...example,
    fetch(folder) {
      const answer = answers[folder];
      if (!answer) return example.fetch(folder);
      const attempt = (attempts.get(folder) ?? 0) + 1;
      attempts.set(folder, attempt);
      return Promise.resolve(answer(attempt));
    },
  };
}

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

describe('a repo whose fetch failed, with the example data', () => {
  async function open(git: GitPort, list: string[] = REFERENCE_REPOS): Promise<void> {
    host.setWorkspaceFolders([ROOT]);
    host.setConfiguration({ 'ticketree.referenceRepos': list });
    const api = start(host.createContext(), { disk: createExampleDisk(ROOT), git, gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
  }

  it('says 5 up to date, 1 needs action before the first Sync, and 4 up to date, 2 need action after it, with the badge counting the two', async () => {
    await open(createExampleGit(ROOT));
    expect((await referenceView()).description).toBe('5 up to date, 1 needs action');
    await pressAll();
    expect((await referenceView()).description).toBe('4 up to date, 2 need action');
    expect((await readView('ticketree.reference', manifest)).badge).toBe(2);
  });

  it('shows legacy-reports as a row in alert with no access, and the first line of the error of git last in the tooltip', async () => {
    await open(createExampleGit(ROOT));
    await pressAll();
    expect(findRow((await referenceView()).rows, 'legacy-reports')).toMatchObject({
      description: 'no access',
      icon: 'warning',
      iconColor: 'list.errorForeground',
      labelColor: 'list.errorForeground',
      contextValue: 'referenceAlert.noAccess',
      tooltip: `no access\n${MISSING}`,
    });
  });

  it('shows the other repos that were fetched as they were, in the group of those up to date', async () => {
    await open(createExampleGit(ROOT));
    await pressAll();
    const group = (await referenceView()).rows.find((row) => row.label === 'up to date');
    expect(group?.children.map((row) => row.label)).toEqual(['billing-api', 'docs-site', 'shared-types', 'web-app']);
  });

  it('shows no message at all for the failure, opens no confirmation and does not open the output channel', async () => {
    await open(createExampleGit(ROOT));
    await pressAll();
    expect(host.messages).toEqual([]);
    expect(host.outputShown('Ticketree')).toBe(false);
  });

  it('writes to the output channel the folder where the fetch ran and the first line of the error, once for each fetch that failed, and for no other', async () => {
    await open(createExampleGit(ROOT));
    await pressAll();
    expect(host.outputLines('Ticketree').filter((line) => line.includes('legacy-reports'))).toEqual([`${ROOT}/legacy-reports: ${MISSING}`]);
    await pressAll();
    expect(host.outputLines('Ticketree').filter((line) => line.includes('legacy-reports'))).toHaveLength(2);
    expect(host.outputLines('Ticketree').filter((line) => line.includes(MISSING))).toHaveLength(2);
  });

  it('shows no access again after a fetch that works, with the row gone from the alerts and the summary back to 5 up to date, 1 needs action', async () => {
    await open(fetching({ [`${ROOT}/legacy-reports`]: (attempt) => (attempt === 1 ? failure(MISSING) : { kind: 'fetched' }) }));
    await pressAll();
    expect((await referenceView()).description).toBe('4 up to date, 2 need action');
    await pressAll();
    const { description, rows } = await referenceView();
    expect(description).toBe('5 up to date, 1 needs action');
    expect(rows.filter((row) => row.contextValue === 'referenceAlert.noAccess')).toEqual([]);
  });

  it('forgets the failure when the window is loaded again, because nothing of it is saved', async () => {
    await open(createExampleGit(ROOT));
    await pressAll();
    host.reset();
    host.loadConfigurationDefaults(manifest);
    await open(createExampleGit(ROOT));
    expect((await referenceView()).description).toBe('5 up to date, 1 needs action');
  });

  it('gives the button Diagnose of a later ticket its row also when no access is not the first reason: admin-tools says on a Sub-task branch', async () => {
    await open(fetching({ [`${ROOT}/admin-tools`]: () => failure(MISSING) }));
    await pressAll();
    expect(findRow((await referenceView()).rows, 'admin-tools')).toMatchObject({
      description: 'on a Sub-task branch',
      contextValue: 'referenceAlert.noAccess',
      tooltip: `on a Sub-task branch\nno access\n${MISSING}`,
    });
  });

  it('keeps the contextValue referenceAlert for admin-tools while its fetch has not failed', async () => {
    await open(createExampleGit(ROOT));
    await pressAll();
    expect(findRow((await referenceView()).rows, 'admin-tools')?.contextValue).toBe('referenceAlert');
  });

  describe('the button Diagnose', () => {
    const buttons = async (label: string) => (findRow((await referenceView()).rows, label)?.actions ?? []).map(({ command, title, icon }) => [command, title, icon]);

    it('is on the row of legacy-reports after the Sync, with the icon question, and on no row of a repo with access', async () => {
      await open(createExampleGit(ROOT));
      await pressAll();
      expect(await buttons('legacy-reports')).toEqual([[DIAGNOSE.command, 'Diagnose', 'question']]);
      const walk = (rows: RowSnapshot[]): RowSnapshot[] => rows.flatMap((row) => [row, ...walk(row.children)]);
      const withButton = walk((await referenceView()).rows).filter((row) => row.actions.some(({ command }) => command === DIAGNOSE.command));
      expect(withButton.map((row) => row.label)).toEqual(['legacy-reports']);
    });

    it('is on admin-tools too when its fetch fails, though the row says on a Sub-task branch, and is not on it while its fetch has not failed', async () => {
      await open(fetching({ [`${ROOT}/admin-tools`]: () => failure(MISSING) }));
      expect(await buttons('admin-tools')).toEqual([]);
      await pressAll();
      const row = findRow((await referenceView()).rows, 'admin-tools');
      expect(row?.description).toBe('on a Sub-task branch');
      expect(row?.actions.map(({ command }) => command)).toEqual([DIAGNOSE.command]);
    });

    it('is not on the row of admin-tools while its fetch works, though it is in alert for another reason', async () => {
      await open(createExampleGit(ROOT));
      await pressAll();
      expect(findRow((await referenceView()).rows, 'admin-tools')?.actions.map(({ command }) => command)).toEqual([]);
    });

    it('writes the block of the repo at the end of the output channel and shows the channel', async () => {
      await open(fetching({ [`${ROOT}/legacy-reports`]: () => failure(MISSING, `${MISSING}\nfatal: Could not read from remote repository.`) }));
      await pressAll();
      const before = [...host.outputLines('Ticketree')];
      expect(host.outputShown('Ticketree')).toBe(false);
      await vscode.commands.executeCommand(DIAGNOSE.command, await treeRow('ticketree.reference', 'legacy-reports'));
      expect(host.outputLines('Ticketree')).toEqual([
        ...before,
        'Diagnose legacy-reports',
        `Folder: ${ROOT}/legacy-reports`,
        'Command: git fetch --prune origin',
        MISSING,
        'fatal: Could not read from remote repository.',
      ]);
      expect(host.outputShown('Ticketree')).toBe(true);
    });

    it('says the environment token in the block of the example data, because the fetch ran with the setting off', async () => {
      await open(createExampleGit(ROOT));
      await pressAll();
      await vscode.commands.executeCommand(DIAGNOSE.command, await treeRow('ticketree.reference', 'legacy-reports'));
      expect(host.outputLines('Ticketree').slice(-4, -2)).toEqual(['Command: git fetch --prune origin', 'Credentials: environment token']);
    });

    it('writes the block again at each click, and the block of admin-tools with the folder where its fetch ran', async () => {
      await open(fetching({ [`${ROOT}/admin-tools`]: () => failure(MISSING) }));
      await pressAll();
      await vscode.commands.executeCommand(DIAGNOSE.command, await treeRow('ticketree.reference', 'admin-tools'));
      await vscode.commands.executeCommand(DIAGNOSE.command, await treeRow('ticketree.reference', 'admin-tools'));
      expect(host.outputLines('Ticketree').filter((line) => line === 'Diagnose admin-tools')).toHaveLength(2);
      expect(host.outputLines('Ticketree').filter((line) => line === `Folder: ${ROOT}/admin-tools`)).toHaveLength(2);
    });

    it('shows no message and no confirmation, and no user, password or token in what it wrote', async () => {
      const secret = "fatal: unable to access 'https://x:segredo@host/r.git/': Could not resolve host: host";
      await open(fetching({ [`${ROOT}/legacy-reports`]: () => failure(secret, `${secret}\nhint: https://x:segredo@host/r.git`) }));
      await pressAll();
      await vscode.commands.executeCommand(DIAGNOSE.command, await treeRow('ticketree.reference', 'legacy-reports'));
      expect(host.messages).toEqual([]);
      expect(JSON.stringify(host.outputLines('Ticketree'))).not.toContain('segredo');
      expect(host.outputLines('Ticketree')).toContain('hint: https://host/r.git');
    });

    it('writes nothing and opens nothing when it is run with no row, with a row of another kind, or with a repo that has no access any more', async () => {
      await open(fetching({ [`${ROOT}/legacy-reports`]: (attempt) => (attempt === 1 ? failure(MISSING) : { kind: 'fetched' }) }));
      await pressAll();
      const row = await treeRow('ticketree.reference', 'legacy-reports');
      await pressAll();
      const before = [...host.outputLines('Ticketree')];
      await vscode.commands.executeCommand(DIAGNOSE.command);
      await vscode.commands.executeCommand(DIAGNOSE.command, await treeRow('ticketree.reference', 'billing-api'));
      await vscode.commands.executeCommand(DIAGNOSE.command, row);
      expect(host.outputLines('Ticketree')).toEqual(before);
      expect(host.outputShown('Ticketree')).toBe(false);
    });

    it('is not in the command palette, because the command needs the row', async () => {
      await open(createExampleGit(ROOT));
      expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(DIAGNOSE.command);
    });
  });

  describe('the Sub-tasks of the repo', () => {
    it('gets no access last in the description, in the color of error, with the first line of the error last in the tooltip', async () => {
      await open(fetching({ [`${ROOT}/billing-api`]: () => failure(MISSING) }));
      expect(await storiesRow('101 billing-api')).toMatchObject({ description: '↓3 ●2', labelColor: 'list.warningForeground' });
      await pressAll();
      const row = await storiesRow('101 billing-api');
      expect(row).toMatchObject({ description: '↓3 ●2 no access', labelColor: 'list.errorForeground' });
      expect(row.tooltip.split('\n').at(-1)).toBe(MISSING);
    });

    it('leaves the Sub-tasks of the repos that were fetched as they were', async () => {
      await open(fetching({ [`${ROOT}/billing-api`]: () => failure(MISSING) }));
      const before = await storiesRow('201 web-app');
      await pressAll();
      expect(await storiesRow('201 web-app')).toEqual(before);
    });

    it('takes no access away from them with a fetch that works', async () => {
      await open(fetching({ [`${ROOT}/billing-api`]: (attempt) => (attempt === 1 ? failure(MISSING) : { kind: 'fetched' }) }));
      const before = await storiesRow('101 billing-api');
      await pressAll();
      await pressAll();
      expect(await storiesRow('101 billing-api')).toEqual(before);
    });

    it('shows no access in the Sub-tasks only for a repo that is not on the Reference list and was fetched through its worktree, and adds no row to the view Reference', async () => {
      await open(fetching({ [`${ROOT}/z-tickets/ACME-200/ACME-201/web-app`]: () => failure(MISSING) }), ['admin-tools', 'billing-api', 'docs-site', 'legacy-reports', 'shared-types']);
      await pressAll();
      expect((await storiesRow('201 web-app')).description).toContain('no access');
      expect(findRow((await referenceView()).rows, 'web-app')).toBeUndefined();
    });

    it('puts no access after the other indicators in the file item of the status bar, for a file of the worktree', async () => {
      await open(fetching({ [`${ROOT}/billing-api`]: () => failure(MISSING) }));
      host.openTab(new vscode.TabInputText(vscode.Uri.file(`${ACME_101}/src/late-fee.ts`)));
      await pressAll();
      await new Promise((resolve) => setTimeout(resolve, 0));
      const item = host.statusBarItems.find(({ visible, alignment }) => visible && Number(alignment) === Number(vscode.StatusBarAlignment.Left));
      expect(item?.text).toBe('$(circle-filled) 101 · billing-api · ↓3 ●2 no access · PR #220 open');
    });
  });

  describe('the secret in the error', () => {
    const secret = "fatal: unable to access 'https://x:segredo@host/r.git/': Could not resolve host: host";

    it('shows it neither in the tooltip of the Reference, nor in the Sub-tasks, nor in the output channel', async () => {
      await open(fetching({ [`${ROOT}/billing-api`]: () => failure(secret, `${secret}\nhint: https://x:segredo@host/r.git`) }));
      await pressAll();
      const shown = JSON.stringify([await referenceView(), await readView('ticketree.stories', manifest), host.outputLines('Ticketree')]);
      expect(shown).not.toContain('segredo');
      expect(findRow((await referenceView()).rows, 'billing-api')?.tooltip).toBe("no access\nfatal: unable to access 'https://host/r.git/': Could not resolve host: host");
      expect(host.outputLines('Ticketree')).toContain(`${ROOT}/billing-api: fatal: unable to access 'https://host/r.git/': Could not resolve host: host`);
    });
  });

  describe('a fetch that finds the lock of another fetch', () => {
    const locked: FetchResult = { kind: 'locked', detail: "error: cannot lock ref 'refs/remotes/origin/main': Unable to create 'x/main.lock': File exists.", output: 'more' };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('is tried again after 5 seconds, and when that works, the repo keeps its access and the output channel has no line for it', async () => {
      const git = fetching({ [`${ROOT}/billing-api`]: (attempt) => (attempt === 1 ? locked : { kind: 'fetched' }) });
      await open(git);
      const done = pressAll();
      await vi.advanceTimersByTimeAsync(5000);
      await done;
      expect(findRow((await referenceView()).rows, 'billing-api')?.contextValue).toBe('referenceRepo');
      expect((await storiesRow('101 billing-api')).description).toBe('↓3 ●2');
      expect(host.outputLines('Ticketree').filter((line) => line.includes('billing-api'))).toEqual([]);
    });

    it('is not no access when it finds the lock again: the output channel gets the line, and the repo stays as it was', async () => {
      await open(fetching({ [`${ROOT}/billing-api`]: () => locked }));
      // The position of a row in the tree moves when another row, legacy-reports, joins the alerts: what the row says is what must not change.
      const of = async () => [findRow((await referenceView()).rows, 'billing-api'), await storiesRow('101 billing-api')].map((row) => ({ ...row, path: '' }));
      const before = await of();
      const done = pressAll();
      await vi.advanceTimersByTimeAsync(5000);
      await done;
      expect(await of()).toEqual(before);
      expect(host.outputLines('Ticketree')).toContain(`${ROOT}/billing-api: ${locked.detail}`);
      expect(host.messages).toEqual([]);
    });

    it('does not take no access away from a repo that had it, and is no no access for one that had not', async () => {
      const git = fetching({ [`${ROOT}/billing-api`]: (attempt) => (attempt === 1 ? failure(MISSING) : locked) });
      await open(git);
      await pressAll();
      expect((await storiesRow('101 billing-api')).description).toContain('no access');
      const done = pressAll();
      await vi.advanceTimersByTimeAsync(5000);
      await done;
      expect((await storiesRow('101 billing-api')).description).toContain('no access');
    });
  });
});

describe('the repo legacy-reports, with the real adapters and the sandbox', () => {
  const turnedOn = createTurnedOn();
  let folder: string;
  let sandbox: Sandbox;

  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'ticketree-no-access-'));
    sandbox = await buildSandbox(join(folder, 'sandbox'));
  });

  afterAll(async () => {
    await turnedOn.turnOff();
    await rm(folder, { recursive: true, force: true });
  });

  // The window of each test is off, with its work ended, before the next test cleans the imitation and opens its own.
  afterEach(async () => {
    await turnedOn.turnOff();
  });

  async function open(): Promise<void> {
    host.setWorkspaceFolders([sandbox.workspace]);
    host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
    // The machine's git configuration never counts (CODING_STANDARDS.md 15).
    const git = createNodeGit({ env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' } });
    const api = turnedOn.start(host.createContext(), { disk: createNodeDisk(), git: fetchedAt(git), gh: createExampleGh(), install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
    await api.statusesRead();
    await api.referencesWritten();
  }

  it('fails the fetch of legacy-reports, finishes the other five, shows the row with the first line of the error of git, and shows no message', async () => {
    await open();
    expect((await referenceView()).description).toBe('5 up to date, 1 needs action');
    await pressAll();
    expect((await referenceView()).description).toBe('4 up to date, 2 need action');
    const row = findRow((await referenceView()).rows, 'legacy-reports');
    expect(row).toMatchObject({ label: 'legacy-reports', description: 'no access', contextValue: 'referenceAlert.noAccess' });
    expect(row?.tooltip).toMatch(/^no access\nfatal: '.*missing\.git' does not appear to be a git repository$/);
    const group = (await referenceView()).rows.find((candidate) => candidate.label === 'up to date');
    expect(group?.children.map((child) => child.label)).toEqual(['billing-api', 'docs-site', 'shared-types', 'web-app']);
    expect(host.messages).toEqual([]);
    expect(host.outputLines('Ticketree').filter((line) => line.startsWith(`${sandbox.reference('legacy-reports')}: fatal: `))).toHaveLength(1);
  });
});
