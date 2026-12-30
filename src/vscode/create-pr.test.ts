import { beforeEach, describe, expect, it } from 'vitest';
import * as vscode from 'vscode';
import manifest from '../../package.json';
import { REFERENCE_REPOS } from '../../scripts/sandbox.ts';
import { paletteCommands } from '../../sim/host/manifest.ts';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { createManualClock } from '../../sim/ports/manual-clock.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { host } from '../../sim/vscode/host.ts';
import { CREATE_PR } from '../core/create-pr.ts';
import type { GhPort, RepoUrlReading, WorktreeStatus } from '../core/ports.ts';
import { OPEN_LINK } from '../core/issue-link.ts';
import { start } from './start.ts';

const VIEW = 'ticketree.stories';
const SHARED_TYPES = '/workspace/z-tickets/ACME-200/ACME-202/shared-types';
const ADDRESS = 'https://github.example/acme/shared-types/compare/ACME-202-filter-types?expand=1';

type Read = Extract<WorktreeStatus, { kind: 'read' }>;

/** The example worktrees, with the reading of the worktree whose path ends with `ending` changed. */
function changed(ending: string, changes: Partial<Read>): ExampleWorktree[] {
  return EXAMPLE_WORKTREES.map((worktree) => (worktree.path.endsWith(ending) && worktree.status.kind === 'read' ? { ...worktree, status: { ...worktree.status, ...changes } } : worktree));
}

/** Lets the window do what waits on the promises and the timers, as it does between two things the user does. */
const settle = async (): Promise<void> => {
  for (let tries = 0; tries < 50; tries++) await new Promise((resolve) => setTimeout(resolve, 0));
};

async function snapshot(label: string): Promise<RowSnapshot> {
  const row = findRow((await readView(VIEW, manifest)).rows, label);
  if (!row) throw new Error(`no row ${label}`);
  return row;
}

const buttonsOf = async (label: string): Promise<string[][]> => (await snapshot(label)).actions.map(({ command, title, icon }) => [command, title, icon]);

/** The notices that are not a modal, as the user sees them. */
const notices = (): [string, string, string[]][] => host.messages.filter((message) => !message.modal).map((message) => [message.severity, message.text, message.buttons]);

/** The questions to gh, by the name of the reading, in order, with the folder of each. */
interface Asked {
  gh: GhPort;
  calls: string[];
}

/** A gh that records each question it is asked, and answers `repoUrl` as `repoUrl` says; the other readings are the recorded ones. */
function spyOnGh(repoUrl?: (worktree: string) => Promise<RepoUrlReading>): Asked {
  const inner = createExampleGh();
  const calls: string[] = [];
  const gh: GhPort = {
    listBranchPrs: (worktree, branch) => (calls.push('listBranchPrs'), inner.listBranchPrs(worktree, branch)),
    readPr: (folder, url) => (calls.push('readPr'), inner.readPr(folder, url)),
    repoUrl: (worktree) => (calls.push(`repoUrl ${worktree}`), repoUrl ? repoUrl(worktree) : inner.repoUrl(worktree)),
  };
  return { gh, calls };
}

beforeEach(() => {
  host.reset();
  host.loadConfigurationDefaults(manifest);
});

async function open(gh: GhPort = createExampleGh(), worktrees: readonly ExampleWorktree[] = EXAMPLE_WORKTREES): Promise<void> {
  host.setWorkspaceFolders(['/workspace']);
  host.setConfiguration({ 'ticketree.referenceRepos': REFERENCE_REPOS });
  const api = start(host.createContext(), { disk: createExampleDisk('/workspace'), git: createExampleGit('/workspace', worktrees), gh, install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock: createManualClock() });
  await api.statusesRead();
  await api.referencesWritten();
  await settle();
}

/** Presses the button Create PR of the row no PR and waits for the click to end. */
async function pressCreatePr(): Promise<void> {
  await vscode.commands.executeCommand(CREATE_PR.command, await treeRow(VIEW, 'no PR'));
  await settle();
}

describe('the button Create PR, with the example data', () => {
  it('gives the row no PR of ACME-202 the button Create PR with the icon git-pull-request-create, and the row PR #58 of ACME-201 none, which keeps Open', async () => {
    await open();
    const none = await snapshot('202 shared-types');
    expect(none.children.find((row) => row.label === 'no PR')?.actions.map(({ command, title, icon }) => [command, title, icon])).toEqual([[CREATE_PR.command, 'Create PR', 'git-pull-request-create']]);
    const pr = await snapshot('201 web-app');
    expect(pr.children.find((row) => row.label === 'PR #58')?.actions.map(({ command, title, icon }) => [command, title, icon])).toEqual([[OPEN_LINK.command, 'Open', 'link-external']]);
  });

  it('gives the row of a pull request with no access no button, and leaves the buttons of the Sub-task rows as they were', async () => {
    await open(createExampleGh({ 'shared-types': 'HTTP 404: Not Found' }));
    const noAccess = (await snapshot('202 shared-types')).children.find((row) => row.label === 'PR');
    expect(noAccess?.actions).toEqual([]);
    expect((await buttonsOf('202 shared-types')).map(([command]) => command)).not.toContain(CREATE_PR.command);
  });

  it('keeps the button out of the command palette, because the command needs the row', async () => {
    await open();
    expect(paletteCommands(manifest, host.contextKeyValues()).map(({ command }) => command)).not.toContain(CREATE_PR.command);
  });

  it('does nothing on a click on the row no PR itself, which has no command', async () => {
    await open();
    const row = (await snapshot('202 shared-types')).children.find((child) => child.label === 'no PR');
    expect(row?.command).toBe('');
  });
});

describe('the click on Create PR', () => {
  it('asks VS Code to open exactly the page that compares the branch, and asks gh only for the address of the repo, in the folder of the worktree', async () => {
    const asked = spyOnGh();
    await open(asked.gh);
    asked.calls.length = 0;
    await pressCreatePr();
    expect(host.openedExternal).toEqual([ADDRESS]);
    expect(asked.calls).toEqual([`repoUrl ${SHARED_TYPES}`]);
    expect(notices()).toEqual([]);
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('opens the page of a branch that is already on the remote with ↑1 as well', async () => {
    await open(createExampleGh(), changed('ACME-202/shared-types', { unpushed: 1 }));
    expect((await snapshot('202 shared-types')).description).toContain('↑1');
    await pressCreatePr();
    expect(host.openedExternal).toEqual([ADDRESS]);
  });

  it('says Push the branch first. for a branch that is not on the remote, with no button, no question to gh and no page', async () => {
    const asked = spyOnGh();
    await open(asked.gh, changed('ACME-202/shared-types', { localOnly: true, unpushed: 2 }));
    asked.calls.length = 0;
    await pressCreatePr();
    expect(notices()).toEqual([['info', 'Push the branch first.', []]]);
    expect(asked.calls.filter((call) => call.startsWith('repoUrl'))).toEqual([]);
    expect(host.openedExternal).toEqual([]);
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('shows Could not open the page to create the PR in shared-types (202). with Show output, and the folder and the first line in the channel, when gh does not say the repo', async () => {
    await open(spyOnGh(() => Promise.resolve({ kind: 'failed', detail: 'none of the git remotes point to a known GitHub host\nsecond line' })).gh);
    await pressCreatePr();
    expect(notices()).toEqual([['error', 'Could not open the page to create the PR in shared-types (202).', ['Show output']]]);
    expect(host.outputLines('Ticketree')).toEqual([`${SHARED_TYPES}: none of the git remotes point to a known GitHub host`]);
    expect(host.openedExternal).toEqual([]);
  });

  it('shows the same notice, with the folder and the message in the channel, when VS Code rejects the request to open the page', async () => {
    await open();
    host.failExternal('No browser to open the page.');
    await pressCreatePr();
    expect(notices()).toEqual([['error', 'Could not open the page to create the PR in shared-types (202).', ['Show output']]]);
    expect(host.outputLines('Ticketree')).toEqual([`${SHARED_TYPES}: No browser to open the page.`]);
  });

  it('opens the channel with the button Show output', async () => {
    await open(spyOnGh(() => Promise.resolve({ kind: 'failed', detail: 'gh is not installed' })).gh);
    await pressCreatePr();
    const notice = host.messages.find((message) => !message.modal);
    if (!notice) throw new Error('no notice');
    host.answer(notice, 'Show output');
    await settle();
    expect(host.outputShown('Ticketree')).toBe(true);
  });

  it('shows no notice and writes nothing to the channel when VS Code answers false, which is the user refusing the question about opening the site', async () => {
    await open();
    host.refuseExternal(true);
    await pressCreatePr();
    expect(host.openedExternal).toEqual([ADDRESS]);
    expect(notices()).toEqual([]);
    expect(host.outputLines('Ticketree')).toEqual([]);
  });

  it('does nothing for a command run with no row, and for a row that has no Create PR', async () => {
    await open();
    await vscode.commands.executeCommand(CREATE_PR.command);
    await vscode.commands.executeCommand(CREATE_PR.command, await treeRow(VIEW, 'PR #58'));
    expect(host.openedExternal).toEqual([]);
    expect(notices()).toEqual([]);
  });
});

/** The recorded answer of the branch of ACME-101, which has a pull request, as gh would answer the branch of ACME-202 once the user created it in the browser. */
const CREATED_BRANCH = 'ACME-101-late-fee';

/** A gh that records the questions about pull requests, with the folder of each, and gives ACME-202 the pull request #220 once `created.value` is true. */
function ghAskedAboutPrs(created: { value: boolean }): Asked {
  const inner = createExampleGh();
  const calls: string[] = [];
  const gh: GhPort = {
    ...inner,
    listBranchPrs(worktree, branch) {
      calls.push(worktree);
      return inner.listBranchPrs(worktree, created.value && worktree === SHARED_TYPES ? CREATED_BRANCH : branch);
    },
  };
  return { gh, calls };
}

describe('the return of the focus to the window after the page was opened', () => {
  it('asks gh about the worktree of ACME-202 only, and the row no PR becomes the pull request that gh gives', async () => {
    const created = { value: false };
    const asked = ghAskedAboutPrs(created);
    await open(asked.gh);
    await pressCreatePr();
    created.value = true;
    asked.calls.length = 0;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(asked.calls).toEqual([SHARED_TYPES]);
    expect((await snapshot('202 shared-types')).children.map((row) => row.label)).toContain('PR #220');
  });

  it('asks gh nothing and keeps the mark when only the activity of the window changes after the page was opened, and the real return then asks once and the row becomes the pull request', async () => {
    const created = { value: false };
    const asked = ghAskedAboutPrs(created);
    await open(asked.gh);
    await pressCreatePr();
    created.value = true;
    asked.calls.length = 0;
    host.setWindowActive(false);
    await settle();
    host.setWindowActive(true);
    await settle();
    expect(asked.calls).toEqual([]);
    expect((await snapshot('202 shared-types')).children.map((row) => row.label)).toContain('no PR');

    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(asked.calls).toEqual([SHARED_TYPES]);
    expect((await snapshot('202 shared-types')).children.map((row) => row.label)).toContain('PR #220');
  });

  it('asks nothing the second time the window gets the focus back', async () => {
    const created = { value: false };
    const asked = ghAskedAboutPrs(created);
    await open(asked.gh);
    await pressCreatePr();
    created.value = true;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    asked.calls.length = 0;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(asked.calls).toEqual([]);
  });

  it('keeps the row no PR, and asks no more, when gh does not know the pull request yet at the return', async () => {
    const created = { value: false };
    const asked = ghAskedAboutPrs(created);
    await open(asked.gh);
    await pressCreatePr();
    asked.calls.length = 0;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(asked.calls).toEqual([SHARED_TYPES]);
    expect((await snapshot('202 shared-types')).children.map((row) => row.label)).toContain('no PR');
    created.value = true;
    asked.calls.length = 0;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(asked.calls).toEqual([]);
    expect((await snapshot('202 shared-types')).children.map((row) => row.label)).toContain('no PR');
  });

  it.each([
    ['the user refused the question of VS Code about opening the site', () => host.refuseExternal(true), undefined],
    ['VS Code rejected the request to open the page', () => host.failExternal('No browser to open the page.'), undefined],
    ['the branch was not on the remote yet (Push the branch first.)', () => undefined, changed('ACME-202/shared-types', { localOnly: true, unpushed: 2 })],
  ])('asks nothing at the return when %s', async (_case, arrange, state) => {
    const created = { value: false };
    const asked = ghAskedAboutPrs(created);
    await open(asked.gh, state);
    arrange();
    await pressCreatePr();
    created.value = true;
    asked.calls.length = 0;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(asked.calls).toEqual([]);
  });

  it('asks nothing when the window gets the focus back and no page was opened', async () => {
    const created = { value: false };
    const asked = ghAskedAboutPrs(created);
    await open(asked.gh);
    asked.calls.length = 0;
    host.setWindowFocused(false);
    host.setWindowFocused(true);
    await settle();
    expect(asked.calls).toEqual([]);
  });
});

