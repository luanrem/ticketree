import * as vscode from 'vscode';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import manifest from '../../package.json';
import { findRow, readView, treeRow, type RowSnapshot } from '../../sim/host/snapshot.ts';
import { createExampleDisk } from '../../sim/ports/example-disk.ts';
import { createExampleGh } from '../../sim/ports/example-gh.ts';
import { createExampleGit } from '../../sim/ports/example-git.ts';
import { EXAMPLE_WORKTREES, type ExampleWorktree } from '../../sim/ports/example-worktrees.ts';
import { fetchedAt } from '../../sim/ports/fetched-at.ts';
import { createManualClock, type ManualClock } from '../../sim/ports/manual-clock.ts';
import { host } from '../../sim/vscode/host.ts';
import { readPrList } from '../core/gh-pr-list.ts';
import type { GhPort, GitPort, PrListReading, PullRequest } from '../core/ports.ts';
import { PR_REREAD_INTERVAL_MS } from '../core/pr-watch.ts';
import { start, type TestApi } from './start.ts';
import { createMemoryInstall } from '../../sim/ports/memory-install.ts';
import { createMemoryClaudeCli } from '../../sim/ports/memory-claude-cli.ts';

const VIEW = 'ticketree.stories';
const ROOT = '/workspace';
const BILLING = `${ROOT}/z-tickets/ACME-100/ACME-101/billing-api`;
const WEB_APP = `${ROOT}/z-tickets/ACME-200/ACME-201/web-app`;
const SHARED_TYPES = `${ROOT}/z-tickets/ACME-200/ACME-202/shared-types`;

/** A git over the example worktrees as the list says at each call, so that a test can move a worktree to another branch, or add one, while the extension runs. */
function liveGit(worktrees: ExampleWorktree[]): GitPort {
  const now = (): GitPort => createExampleGit(ROOT, worktrees);
  return Object.fromEntries(
    Object.keys(now()).map((name) => [name, (...args: unknown[]): unknown => (Reflect.get(now(), name) as (...given: unknown[]) => unknown)(...args)]),
  ) as unknown as GitPort;
}

/** The example worktrees, each a copy, so that a test can change one. */
const exampleWorktrees = (): ExampleWorktree[] => EXAMPLE_WORKTREES.map((worktree) => ({ ...worktree }));

/** The example worktree in this folder, moved to another branch. */
function moveBranch(worktrees: ExampleWorktree[], path: string, branch: string): void {
  const worktree = worktrees.find((each) => `${ROOT}/${each.path}` === path);
  if (worktree) worktree.branch = { kind: 'branch', name: branch };
}

/** A gh that answers for a worktree what `answers` gives for its path at the time of the question, and as the example one for any other. */
function ghWith(answers: Map<string, PrListReading>): GhPort {
  const inner = createExampleGh();
  return { ...inner, listBranchPrs: (worktree, branch) => Promise.resolve(answers.get(worktree) ?? inner.listBranchPrs(worktree, branch)) };
}

const failed = (detail: string): PrListReading => ({ kind: 'failed', detail });

/**
 * A gh that answers as `inner`, the example one unless given, each question only when the test lets it go, and keeps the questions it was asked as `path @ branch`, and
 * how many were on at the same time at most.
 */
function heldGh(inner: GhPort = createExampleGh()) {
  const asked: string[] = [];
  const waiting: (() => void)[] = [];
  let on = 0;
  let most = 0;
  const gh: GhPort = {
    ...inner,
    async listBranchPrs(worktree, branch): Promise<PrListReading> {
      asked.push(`${worktree} @ ${branch}`);
      most = Math.max(most, ++on);
      await new Promise<void>((resolve) => waiting.push(resolve));
      on--;
      return inner.listBranchPrs(worktree, branch);
    },
  };
  return {
    gh,
    asked,
    most: () => most,
    /** Lets the oldest question that is held answer, and what it starts settle. */
    async letGo(): Promise<void> {
      waiting.shift()?.();
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

function open(
  gh: GhPort = createExampleGh(),
  git: GitPort = createExampleGit(ROOT),
  context: vscode.ExtensionContext = host.createContext(),
  clock: ManualClock = createManualClock(),
): TestApi {
  host.setWorkspaceFolders([ROOT]);
  return start(context, { disk: createExampleDisk(ROOT), git: fetchedAt(git), gh, install: createMemoryInstall(), claudeCli: createMemoryClaudeCli(), clock });
}

/** Lets the first reading of the Stories, of the worktrees and the answers of gh that are not held settle. */
async function settle(api: TestApi): Promise<void> {
  await api.statusesRead();
  await vi.advanceTimersByTimeAsync(0);
}

/** Acts as the return of the focus of the window, which reads the Stories folder again, and waits for that reading. */
async function readAgain(): Promise<void> {
  host.setWindowFocused(false);
  host.setWindowFocused(true);
  await vi.advanceTimersByTimeAsync(10_000);
}

/** The row of the pull request of the Sub-task with this label, of any of its three kinds; undefined when the Sub-task has none. */
async function prRowOf(subtask: string): Promise<RowSnapshot | undefined> {
  return findRow((await readView(VIEW, manifest)).rows, subtask)?.children.find((row) => row.contextValue.startsWith('pr'));
}

describe('the row of the pull request of a Sub-task, with the recorded answers of gh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives ACME-101 the row PR #220, open · CI passing, with the pull request icon in the color of passed, the title as tooltip and the button Open', async () => {
    await settle(open());
    expect(await prRowOf('101 billing-api')).toMatchObject({
      label: 'PR #220',
      description: 'open · CI passing',
      icon: 'git-pull-request',
      iconColor: 'testing.iconPassed',
      tooltip: 'ACME-101: add late fee calculation',
      contextValue: 'pr',
      collapsible: 'none',
      command: 'ticketree.openLink',
      actions: [{ command: 'ticketree.openLink', title: 'Open', icon: 'link-external' }],
      children: [],
    });
  });

  it('gives ACME-201 the row PR #58, draft · CI failing, with the draft icon and no color', async () => {
    await settle(open());
    expect(await prRowOf('201 web-app')).toMatchObject({ label: 'PR #58', description: 'draft · CI failing', icon: 'git-pull-request-draft', iconColor: '', contextValue: 'pr' });
  });

  it('gives ACME-202, whose branch has no pull request, the row no PR, faded, with no description, no tooltip, the button Create PR and no click', async () => {
    await settle(open());
    expect(await prRowOf('202 shared-types')).toMatchObject({
      label: 'no PR',
      description: '',
      icon: 'git-pull-request',
      iconColor: 'disabledForeground',
      tooltip: '',
      contextValue: 'pr.none',
      command: '',
      actions: [{ command: 'ticketree.createPr', title: 'Create PR', icon: 'git-pull-request-create' }],
    });
  });

  it('puts the row of ACME-101 after its branch and before its plan and its changed files', async () => {
    await settle(open());
    const subtask = findRow((await readView(VIEW, manifest)).rows, '101 billing-api');
    expect(subtask?.children.map((row) => row.contextValue)).toEqual(['branch', 'pr', 'plan', 'changedFile', 'changedFile']);
  });
});

describe('opening the pull request of a Sub-task', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks to open the address of #220 outside VS Code, once, when the row of ACME-101 is clicked', async () => {
    await settle(open());
    const row = await prRowOf('101 billing-api');
    await vscode.commands.executeCommand(row?.command ?? '', ...(row?.commandArguments ?? []));
    expect(host.openedExternal).toEqual(['https://github.example/acme/billing-api/pull/220']);
  });

  it('asks to open the address of #220 outside VS Code, once, when its button Open is pressed', async () => {
    await settle(open());
    const [button] = (await prRowOf('101 billing-api'))?.actions ?? [];
    await vscode.commands.executeCommand(button?.command ?? '', await treeRow(VIEW, 'PR #220'));
    expect(host.openedExternal).toEqual(['https://github.example/acme/billing-api/pull/220']);
  });

  it('opens nothing for the row no PR of ACME-202, even when the command is run with it', async () => {
    await settle(open());
    await vscode.commands.executeCommand('ticketree.openLink', await treeRow(VIEW, 'no PR'));
    expect(host.openedExternal).toEqual([]);
  });
});

describe('when the pull requests are asked of gh', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks, when turned on, for the pull request of each worktree on a branch, one question at a time', async () => {
    const held = heldGh();
    await settle(open(held.gh));
    expect(held.asked).toEqual([`${BILLING} @ ACME-101-late-fee`]);
    await held.letGo();
    await held.letGo();
    await held.letGo();
    expect(held.asked).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`, `${SHARED_TYPES} @ ACME-202-filter-types`]);
    expect(held.most()).toBe(1);
  });

  it('shows no row of a pull request before gh answers, and the row once it does', async () => {
    const held = heldGh();
    await settle(open(held.gh));
    expect(await prRowOf('101 billing-api')).toBeUndefined();
    await held.letGo();
    expect((await prRowOf('101 billing-api'))?.label).toBe('PR #220');
  });

  it('asks again for no worktree whose branch was answered, at a new reading of the Stories', async () => {
    const held = heldGh();
    await settle(open(held.gh));
    for (let index = 0; index < 3; index++) await held.letGo();
    await readAgain();
    expect(held.asked).toHaveLength(3);
  });

  it('takes the row of the old pull request away at once when a worktree is on another branch, asks for the new branch at once, and shows its row when gh answers', async () => {
    const worktrees = exampleWorktrees();
    const held = heldGh();
    await settle(open(held.gh, liveGit(worktrees)));
    for (let index = 0; index < 3; index++) await held.letGo();
    expect((await prRowOf('101 billing-api'))?.label).toBe('PR #220');

    moveBranch(worktrees, BILLING, 'ACME-101-rounding');
    await readAgain();
    expect(await prRowOf('101 billing-api')).toBeUndefined();
    expect(held.asked.at(-1)).toBe(`${BILLING} @ ACME-101-rounding`);

    await held.letGo();
    expect((await prRowOf('101 billing-api'))?.label).toBe('no PR');
  });

  it('drops an answer that arrives for a branch the worktree is not on any more, and asks for the new branch after it', async () => {
    const worktrees = exampleWorktrees();
    const held = heldGh();
    await settle(open(held.gh, liveGit(worktrees)));
    moveBranch(worktrees, BILLING, 'ACME-101-rounding');
    await readAgain();

    await held.letGo();
    expect(await prRowOf('101 billing-api')).toBeUndefined();
    await held.letGo();
    await held.letGo();
    expect(held.asked).toEqual([
      `${BILLING} @ ACME-101-late-fee`,
      `${WEB_APP} @ ACME-201-invoice-filters`,
      `${SHARED_TYPES} @ ACME-202-filter-types`,
      `${BILLING} @ ACME-101-rounding`,
    ]);
    await held.letGo();
    expect((await prRowOf('101 billing-api'))?.label).toBe('no PR');
  });

  it('asks at once for a worktree that a reading of the Stories brings new, and shows its row', async () => {
    const worktrees = exampleWorktrees().filter((worktree) => `${ROOT}/${worktree.path}` !== WEB_APP);
    await settle(open(createExampleGh(), liveGit(worktrees)));
    expect(await prRowOf('201 web-app')).toBeUndefined();

    worktrees.push({ ...(EXAMPLE_WORKTREES[1] as ExampleWorktree) });
    await readAgain();
    expect((await prRowOf('201 web-app'))?.label).toBe('PR #58');
  });

  it('takes the row of a worktree that a reading of the Stories does not bring any more away, with what was known of its pull request', async () => {
    const worktrees = exampleWorktrees();
    const held = heldGh();
    await settle(open(held.gh, liveGit(worktrees)));
    for (let index = 0; index < 3; index++) await held.letGo();
    expect((await prRowOf('201 web-app'))?.label).toBe('PR #58');

    const gone = worktrees.findIndex((worktree) => `${ROOT}/${worktree.path}` === WEB_APP);
    const [webApp] = worktrees.splice(gone, 1);
    await readAgain();
    expect(await prRowOf('201 web-app')).toBeUndefined();

    // What was known went with it: when it comes back, it is asked again.
    worktrees.push(webApp as ExampleWorktree);
    await readAgain();
    expect(held.asked.at(-1)).toBe(`${WEB_APP} @ ACME-201-invoice-filters`);
    expect(await prRowOf('201 web-app')).toBeUndefined();
    await held.letGo();
    expect((await prRowOf('201 web-app'))?.label).toBe('PR #58');
  });

  it('waits, when it is turned off, for the question to gh that is on, and asks nothing after it', async () => {
    const held = heldGh();
    const context = host.createContext();
    const api = open(held.gh, createExampleGit(ROOT), context);
    await settle(api);
    for (const subscription of context.subscriptions) subscription.dispose();
    let finished = false;
    void api.workFinished().then(() => (finished = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(finished).toBe(false);

    await held.letGo();
    expect(finished).toBe(true);
    await held.letGo();
    expect(held.asked).toEqual([`${BILLING} @ ACME-101-late-fee`]);
  });
});

describe('the row of the pull request of a Sub-task whose question to gh fails', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives ACME-201, whose question fails, the row PR no access in the color of error, with the error as tooltip, no button and no click, and the others their data', async () => {
    await settle(open(ghWith(new Map([[WEB_APP, failed('HTTP 404: Not Found')]]))));
    expect(await prRowOf('201 web-app')).toMatchObject({
      label: 'PR',
      description: 'no access',
      icon: 'git-pull-request',
      iconColor: 'list.errorForeground',
      tooltip: 'HTTP 404: Not Found',
      contextValue: 'pr.noAccess',
      collapsible: 'none',
      command: '',
      actions: [],
      children: [],
    });
    expect(await prRowOf('101 billing-api')).toMatchObject({ label: 'PR #220', description: 'open · CI passing', contextValue: 'pr' });
    expect(await prRowOf('202 shared-types')).toMatchObject({ label: 'no PR', contextValue: 'pr.none' });
  });

  it('opens nothing for the row no access, even when the command is run with it', async () => {
    await settle(open(ghWith(new Map([[WEB_APP, failed('HTTP 404: Not Found')]]))));
    await vscode.commands.executeCommand('ticketree.openLink', await treeRow(VIEW, 'PR'));
    expect(host.openedExternal).toEqual([]);
  });

  it('writes the path of the worktree and the first line of the error in the output channel, and shows no notice', async () => {
    await settle(open(ghWith(new Map([[WEB_APP, failed('HTTP 404: Not Found')]]))));
    expect(host.outputLines('Ticketree')).toContain(`${WEB_APP}: HTTP 404: Not Found`);
    expect(host.messages).toEqual([]);
  });

  it('gives a repo whose remote is not on GitHub no access with the first line of the error of gh, as any other failure', async () => {
    // A text made for the test: what gh says of a remote that is not on GitHub is only recorded by the owner.
    const detail = 'none of the git remotes configured for this repository point to a known GitHub host\nTo tell gh about a new GitHub host, please use `gh auth login`';
    await settle(open(ghWith(new Map([[SHARED_TYPES, failed(detail)]]))));
    expect(await prRowOf('202 shared-types')).toMatchObject({
      description: 'no access',
      tooltip: 'none of the git remotes configured for this repository point to a known GitHub host',
      contextValue: 'pr.noAccess',
    });
    expect(host.outputLines('Ticketree')).toContain(`${SHARED_TYPES}: none of the git remotes configured for this repository point to a known GitHub host`);
  });

  it('gives an answer of gh the extension does not understand no access, with unexpected answer from gh in the tooltip and in the output channel', async () => {
    await settle(open(ghWith(new Map([[WEB_APP, readPrList('<html>Service unavailable</html>')]]))));
    expect(await prRowOf('201 web-app')).toMatchObject({ description: 'no access', tooltip: 'unexpected answer from gh', contextValue: 'pr.noAccess' });
    expect(host.outputLines('Ticketree')).toContain(`${WEB_APP}: unexpected answer from gh`);
    expect(host.messages).toEqual([]);
  });

  it('takes the row to no access when a question fails after one that went well, and back to the data with the next one that goes well', async () => {
    const worktrees = exampleWorktrees();
    const answers = new Map<string, PrListReading>();
    const held = heldGh(ghWith(answers));
    await settle(open(held.gh, liveGit(worktrees)));
    // A reading of the Stories while the question of ACME-101 is on asks it again, for the same branch.
    await readAgain();
    await held.letGo();
    expect(await prRowOf('101 billing-api')).toMatchObject({ label: 'PR #220', description: 'open · CI passing' });

    answers.set(BILLING, failed('HTTP 502: Bad Gateway'));
    for (let index = 0; index < 3; index++) await held.letGo();
    expect(held.asked.filter((question) => question === `${BILLING} @ ACME-101-late-fee`)).toHaveLength(2);
    expect(await prRowOf('101 billing-api')).toMatchObject({ label: 'PR', description: 'no access', tooltip: 'HTTP 502: Bad Gateway' });
    expect(host.outputLines('Ticketree')).toContain(`${BILLING}: HTTP 502: Bad Gateway`);

    // The next reading: the worktree goes to another branch and back, and gh answers again.
    answers.delete(BILLING);
    moveBranch(worktrees, BILLING, 'ACME-101-rounding');
    await readAgain();
    await held.letGo();
    moveBranch(worktrees, BILLING, 'ACME-101-late-fee');
    await readAgain();
    await held.letGo();
    expect(await prRowOf('101 billing-api')).toMatchObject({ label: 'PR #220', description: 'open · CI passing', contextValue: 'pr' });
    expect(host.messages).toEqual([]);
  });
});

describe('the pull requests asked again every 5 minutes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    host.reset();
    host.loadConfigurationDefaults(manifest);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** Opens the window with a gh that answers at once and keeps the questions it was asked as `path @ branch`, and lets the first answers settle. */
  async function openCounting(inner: GhPort, context = host.createContext()): Promise<{ asked: string[]; clock: ManualClock; api: TestApi }> {
    const asked: string[] = [];
    const clock = createManualClock();
    const gh: GhPort = {
      ...inner,
      listBranchPrs(worktree, branch) {
        asked.push(`${worktree} @ ${branch}`);
        return inner.listBranchPrs(worktree, branch);
      },
    };
    const api = open(gh, createExampleGit(ROOT), context, clock);
    await settle(api);
    return { asked, clock, api };
  }

  /** The only pull request of the branch of ACME-202, in this state. */
  const sharedTypesPr = (state: 'MERGED' | 'CLOSED'): PrListReading => {
    const pr: PullRequest = { number: 31, title: 'ACME-202: filter types', state, isDraft: false, url: 'https://github.example/acme/shared-types/pull/31', isCrossRepository: false, checks: [] };
    return { kind: 'list', prs: [pr] };
  };

  it('asks once for ACME-101, open, and once for ACME-201, a draft, at minute 5, and not for ACME-202, which has no pull request', async () => {
    const { asked, clock } = await openCounting(createExampleGh());
    expect(asked).toHaveLength(3);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(asked.slice(3)).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`]);
  });

  it('does not ask at minute 5 for a Sub-task whose pull request is merged or closed', async () => {
    for (const state of ['MERGED', 'CLOSED'] as const) {
      host.reset();
      host.loadConfigurationDefaults(manifest);
      const { asked, clock } = await openCounting(ghWith(new Map([[SHARED_TYPES, sharedTypesPr(state)]])));
      expect((await prRowOf('202 shared-types'))?.description).toBe(state === 'MERGED' ? 'merged' : 'closed');
      await clock.advance(PR_REREAD_INTERVAL_MS);
      expect(asked.slice(3)).toEqual([`${BILLING} @ ACME-101-late-fee`, `${WEB_APP} @ ACME-201-invoice-filters`]);
    }
  });

  it('takes ACME-201 back from no access to draft · CI failing, with no Sync, when the question 5 minutes after a failure goes well', async () => {
    const answers = new Map<string, PrListReading>();
    const { clock } = await openCounting(ghWith(answers));
    expect(await prRowOf('201 web-app')).toMatchObject({ label: 'PR #58', description: 'draft · CI failing' });

    answers.set(WEB_APP, failed('HTTP 502: Bad Gateway'));
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(await prRowOf('201 web-app')).toMatchObject({ label: 'PR', description: 'no access', tooltip: 'HTTP 502: Bad Gateway' });
    expect(host.outputLines('Ticketree')).toContain(`${WEB_APP}: HTTP 502: Bad Gateway`);

    answers.delete(WEB_APP);
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(await prRowOf('201 web-app')).toMatchObject({ label: 'PR #58', description: 'draft · CI failing', contextValue: 'pr' });
    expect(host.messages).toEqual([]);
  });

  it('does not ask at minute 5 for a no access that never went well on its branch', async () => {
    const { asked, clock } = await openCounting(ghWith(new Map([[WEB_APP, failed('HTTP 404: Not Found')]])));
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(asked.slice(3)).toEqual([`${BILLING} @ ACME-101-late-fee`]);
  });

  it('cancels the clock of 5 minutes when it is turned off, waits for the question that is on, and asks nothing after', async () => {
    const held = heldGh();
    const context = host.createContext();
    const clock = createManualClock();
    const api = open(held.gh, createExampleGit(ROOT), context, clock);
    await settle(api);
    for (let index = 0; index < 3; index++) await held.letGo();
    await clock.advance(PR_REREAD_INTERVAL_MS);
    expect(held.asked).toHaveLength(4);
    expect(clock.pending()).toBeGreaterThan(0);

    for (const subscription of context.subscriptions) subscription.dispose();
    let finished = false;
    void api.workFinished().then(() => (finished = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(finished).toBe(false);
    await held.letGo();
    expect(finished).toBe(true);
    expect(clock.pending()).toBe(0);

    await clock.advance(2 * PR_REREAD_INTERVAL_MS);
    await held.letGo();
    expect(held.asked).toHaveLength(4);
  });
});
