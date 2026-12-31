import { branchNameAnswer, proposedBranchName, type NameAnswer } from './branch-name.ts';
import type { Clock } from './clock.ts';
import { firstLineOfFailure, firstLineOfRefusal, refusalWarning } from './first-line.ts';
import { installCommandAtClick, type InstallTarget } from './install.ts';
import { compareNames } from './issue-key.ts';
import { keyBranches } from './key-branch.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskPort, GitPort, PrepareBranchResult, RemoteBranchesReading } from './ports.ts';
import type { PrBranch } from './pr-branches.ts';
import type { ReferenceClone, ReferenceItem } from './reference-view.ts';
import { LOCK_RETRY_MS } from './sync-queue.ts';
import type { Warning } from './warning.ts';

/** The command of the button `Start`, on the `subtask.noWorktree` row; it takes the row, whose `start` says what to start (DESIGN.md C4). */
export const START = { command: 'ticketree.startSubtask', title: 'Start' } as const;

/** The help text of the step of the repo of the Start (DESIGN.md C12). */
export const START_REPO_HELP = 'Pick the repo';

/**
 * What a click on the button `Start` of a row needs: the Sub-task, its folder, the repo of its row, its title and the branch of the pull request it was registered by. The thin layer
 * hands it to the command and decides nothing.
 */
export interface StartTarget {
  /** The whole key of the Sub-task, such as `ACME-102`. */
  key: string;
  /** The short key of the Sub-task, such as `102`. */
  shortKey: string;
  /** The folder of the Sub-task, inside the folder of its Story. */
  folder: string;
  /** The repo of the row (DESIGN.md C4, "Repo da `subtask`"), which the step of the repo proposes; empty when none is known. */
  repo: string;
  /** The title of the issue file of the Sub-task, which the name of the new branch starts from; undefined with no issue file. */
  title: string | undefined;
  /** The repo and the branch saved for the Sub-task when it was registered by the address of a pull request, which the step of the branch offers first; undefined with none saved. */
  prBranch: PrBranch | undefined;
}

/** A repo the Start can create a worktree of: a Reference that git confirmed as a clone, with the default branch it says. */
export interface StartRepo {
  name: string;
  /** The folder of the clone of the Reference, in the workspace root, where git runs. */
  clone: string;
  defaultBranch: string;
  /** Whether the clone is shallow, as the reading the Start took says: its branches of the remote cannot be picked. */
  shallow: boolean;
  /** The branch the Reference is on, as the reading the Start took says: git refuses a second worktree on it. Undefined for no branch at all (detached HEAD), which marks nothing. */
  referenceBranch: string | undefined;
  /** Whether the repo is in `no access` in this window, after a fetch that failed. */
  noAccess: boolean;
}

/** Why a repo of the list is out of the step of the repo, in the order the help text says them (DESIGN.md C12). */
const UNAVAILABLE_REASONS = ['not a git repo', 'default branch unknown'] as const;

/** Why a repo of the list is out of the step of the repo. */
export type UnavailableReason = (typeof UNAVAILABLE_REASONS)[number];

/** The repos of the step of the repo: the ones the Start can create a worktree of, and the ones left out, each with its reason, both in the order of the list. */
export interface StartRepos {
  repos: StartRepo[];
  unavailable: { name: string; reason: UnavailableReason }[];
}

/** An option of the step of the repo: the label and the description of its item, and the repo it stands for. */
export interface StartRepoOption {
  label: string;
  description: string;
  repo: StartRepo;
}

/** The step of the repo (DESIGN.md C12): its title, its help text, the options in order and the label of the one that comes marked, if any. */
export interface RepoStep {
  title: string;
  help: string;
  options: StartRepoOption[];
  /** Undefined for no option marked. */
  picked: string | undefined;
}

/**
 * The repos of the step of the repo, from the newest reading of the Reference: each clone whose default branch is known, with whether it is shallow and whether it has no access,
 * and, left out, each Reference that is no git repo, or that git could not read, and each clone whose default is unknown, in the order of the reading. The other reasons of a
 * Reference in alert do not keep the Start out: the new branch comes from `origin/{default}`, not from the Reference.
 */
export function startRepos({ items, clones }: { items: readonly ReferenceItem[]; clones: readonly ReferenceClone[] }): StartRepos {
  const found: StartRepos = { repos: [], unavailable: [] };
  for (const { name, status } of items) {
    const reasons = status.kind === 'alert' ? status.reasons : [];
    const clone = clones.find((candidate) => candidate.name === name);
    if (reasons.includes('notAGitRepo') || clone === undefined) found.unavailable.push({ name, reason: 'not a git repo' });
    else if (clone.defaultBranch === undefined) found.unavailable.push({ name, reason: 'default branch unknown' });
    else found.repos.push({ name, clone: clone.path, defaultBranch: clone.defaultBranch, shallow: clone.shallow, referenceBranch: clone.branch, noAccess: reasons.includes('noAccess') });
  }
  return found;
}

/** The title of the steps and of the box of the Start of a Sub-task: `Start 102`. */
export function startTitle(target: StartTarget): string {
  return `Start ${target.shortKey}`;
}

/** What the description of a repo of the step says: only what changes the Start, `shallow` and `no access`, in this order, with a space between them. */
function repoDescription(repo: StartRepo): string {
  return [repo.shallow ? 'shallow' : undefined, repo.noAccess ? 'no access' : undefined].filter((part) => part !== undefined).join(' ');
}

/** The help text with the count of the repos left out and their reasons, in order, each once: `Pick the repo · 2 not available (not a git repo, default branch unknown)`. */
function withUnavailable(help: string, unavailable: StartRepos['unavailable']): string {
  if (unavailable.length === 0) return help;
  const reasons = UNAVAILABLE_REASONS.filter((reason) => unavailable.some((repo) => repo.reason === reason));
  return `${help} · ${unavailable.length} not available (${reasons.join(', ')})`;
}

/**
 * The step of the repo: the repos in alphabetical order, as the Explorer orders names, each described by `shallow` and `no access`, with the proposed one marked when it is among
 * them, by its exact name. The repos left out are counted in the help text, with their reasons. The title and the help text come from outside, and so do the repos, so that the
 * extra repo of a Sub-task can use the same step with its own.
 */
export function repoStep(texts: { title: string; help: string }, { repos, unavailable }: StartRepos, proposed: string): RepoStep {
  const options = [...repos].sort((a, b) => compareNames(a.name, b.name)).map((repo) => ({ label: repo.name, description: repoDescription(repo), repo }));
  return { title: texts.title, help: withUnavailable(texts.help, unavailable), options, picked: options.find((option) => option.label === proposed)?.label };
}

/** The help text of the step of the branch while the remote is searched for the branches with the key (DESIGN.md C12): `Looking for branches of ACME-301 on the remote…`. */
export function branchSearchHelp(target: StartTarget): string {
  return `Looking for branches of ${target.key} on the remote…`;
}

/** An option of the step of the branch: the label and the description of its item, and the branch of the remote it stands for, or undefined for a new branch. */
export interface BranchOption {
  label: string;
  description: string;
  existing: string | undefined;
  /** False for a branch of the remote that git cannot start on, as the description says: it is shown, and picking it leaves the step open, with nothing created. */
  available: boolean;
}

/**
 * The step of the branch, once the remote answered: the options to pick from, with their help text, or, with no branch to pick, the box of the name right away. A search that
 * failed gives the line for the output channel; the `no access` of the repo does not change, as only the Sync changes it.
 */
export type BranchStep = { kind: 'pick'; help: string; options: BranchOption[] } | { kind: 'box'; outputLine: string | undefined };

/** Why a branch of the remote cannot be picked in the step of the branch, the first that holds in this order, or undefined when it can. */
function unavailableReason(repo: StartRepo, branch: string): string | undefined {
  if (branch === repo.defaultBranch) return 'default branch';
  if (branch === repo.referenceBranch) return 'in use by the Reference';
  return repo.shallow ? 'shallow clone' : undefined;
}

/**
 * The step of the branch (DESIGN.md C12): first the branch of the pull request the Sub-task was registered by, when the pull request is not from a fork, the repo chosen is the
 * one saved with it and the remote still has it, by its exact name, with the key in its name or not (the branch of the same name on the remote of a fork's pull request is
 * another branch, so it is offered only as a key branch); then the key branches of the remote, in alphabetical order, with no repeat of the first; each `on the remote`, and last
 * `Create a new branch`, `from origin/{default}` of the clone chosen. A branch that cannot be picked is there with its reason: `not available: default branch` for the default of the
 * clone and `not available: in use by the Reference` for the one the Reference is on, because git refuses a second worktree on them, and `not available: shallow clone` in a shallow
 * clone; with more than one reason, the first of these. Only the new branch can then be picked. With no branch of the remote to offer, or with a search that failed, the box of the name opens right away; a failure gives the output channel
 * `{clone}: {first line of the error}`.
 */
export function branchStep(target: StartTarget, repo: StartRepo, search: RemoteBranchesReading): BranchStep {
  if (search.kind === 'failed') return { kind: 'box', outputLine: pathFailureLine(repo.clone, firstLineOfRefusal(search.output)) };
  const saved = target.prBranch;
  const pr = saved !== undefined && saved.fork !== true && saved.repo === repo.name && search.names.includes(saved.branch) ? saved.branch : undefined;
  const found = [...(pr === undefined ? [] : [pr]), ...keyBranches(search.names, target.key).filter((name) => name !== pr)];
  if (found.length === 0) return { kind: 'box', outputLine: undefined };
  return {
    kind: 'pick',
    help: 'Pick the branch',
    options: [
      ...found.map((name) => {
        const unavailable = unavailableReason(repo, name);
        return { label: name, description: unavailable === undefined ? 'on the remote' : `not available: ${unavailable}`, existing: name, available: unavailable === undefined };
      }),
      { label: 'Create a new branch', description: `from origin/${repo.defaultBranch}`, existing: undefined, available: true },
    ],
  };
}

/** The box of the name of the new branch (DESIGN.md C12): the title, the help text with the default of the clone chosen, and the proposed name as its value. */
export function branchNameBox(target: StartTarget, repo: StartRepo, template: string): { title: string; prompt: string; value: string } {
  return { title: startTitle(target), prompt: `Name the new branch, made from origin/${repo.defaultBranch}`, value: proposedBranchName(target.key, target.title, template) };
}

/** What the help text of the box of the name adds when it offers the branches of the remote. */
const OR_A_BRANCH_OF_THE_REMOTE = ', or type a branch of the remote';

/** What the help text of the box of the name adds when the search of the remote failed. */
const CANNOT_CHECK_THE_REMOTE = 'no access: cannot check the remote';

/** The box of the name, ready to open: what it shows, and what it answers for each name typed (`branchNameAnswer`). */
export type NameBoxReading =
  | { kind: 'box'; box: { title: string; prompt: string; value: string }; answer: (typed: string) => NameAnswer }
  /** The branches of the clone could not be listed: the Start ends with its error notice, and no box opens. */
  | { kind: 'failed'; warning: Warning };

/**
 * Gets the box of the name ready for the repo chosen: the branches of its clone are listed once, now, so that the box answers for a name the clone has without asking git at each
 * key. A name the remote has is answered by the search of the remote of this Start (`branchNameAnswer`), and the help text offers a branch of the remote, unless the clone is
 * shallow, where it is refused; when the search failed, the remote answers nothing, and the help text says it could not be checked. A listing that fails ends the Start with its
 * error notice, as a creation that fails does.
 */
export async function nameBoxOf(git: GitPort, target: StartTarget, repo: StartRepo, template: string, search: RemoteBranchesReading): Promise<NameBoxReading> {
  const branches = await git.listLocalBranches(repo.clone);
  if (branches.kind === 'failed') return { kind: 'failed', warning: startRefused(target, repo.name, `${target.folder}/${repo.name}`, branches.output) };
  const box = branchNameBox(target, repo, template);
  const remote = search.kind === 'branches' ? { names: search.names, shallow: repo.shallow } : undefined;
  let prompt = box.prompt;
  if (remote === undefined) prompt = `${prompt} · ${CANNOT_CHECK_THE_REMOTE}`;
  else if (!repo.shallow) prompt = `${prompt}${OR_A_BRANCH_OF_THE_REMOTE}`;
  return { kind: 'box', box: { ...box, prompt }, answer: (typed) => branchNameAnswer(typed, branches.names, remote) };
}

/** What the Start of a Sub-task was asked: the Sub-task, the repo chosen and the branch, the name of the new branch as typed or the name of a branch of the remote. */
export interface StartChoice {
  target: StartTarget;
  repo: StartRepo;
  branch: string;
  /** True for a branch of the remote, which the worktree takes; else the branch is a new one, from the default of the clone. */
  existing?: boolean;
  /** The value of `ticketree.installCommands`, which the install the Start asks for at its end is chosen by, with the reading of the new worktree. */
  installCommands?: unknown;
}

/**
 * How a Start ended: the worktree was created, in this folder, with the install it asks for in it, or none when its repo has no install command; or it failed, what the click made
 * was undone, and nothing is installed.
 */
export type StartOutcome = { kind: 'started'; worktree: string; install: InstallTarget | undefined } | { kind: 'failed'; warning: Warning };

/**
 * The ports the Start works through: git, which creates the worktree and undoes it, the disk, which says what is in the folder of the Sub-task, and the clock, which says when to
 * try again a fetch that found the lock of another.
 */
export interface StartPorts {
  git: GitPort;
  disk: DiskPort;
  clock: Clock;
}

/** What is there, before or after the creation, of what a Start makes: the folder with the name of the repo in the folder of the Sub-task, and the branch in the clone. */
interface WhatIsThere {
  /** Undefined when the folder of the Sub-task could not be listed. */
  folder: boolean | undefined;
  /** Undefined when the branches of the clone could not be listed. */
  branch: boolean | undefined;
  /** What could not be read, in the order of `folder` and `branch`: where, and the error, whole for git and its first line for the disk. */
  failures: { at: string; output: string }[];
}

/** Reads whether the folder of the worktree and the branch are there: anything by the name of the repo counts, a folder or a file, as git refuses to create the worktree on either. */
async function whatIsThere({ git, disk }: StartPorts, choice: StartChoice, branch: string): Promise<WhatIsThere> {
  const { target, repo } = choice;
  const [entries, branches] = await Promise.all([
    disk.list(target.folder).then(
      (list) => ({ kind: 'listed' as const, names: list.map(({ name }) => name) }),
      (error: unknown) => ({ kind: 'failed' as const, output: firstLineOfFailure(error) }),
    ),
    git.listLocalBranches(repo.clone),
  ]);
  return {
    folder: entries.kind === 'listed' ? entries.names.includes(repo.name) : undefined,
    branch: branches.kind === 'branches' ? branches.names.includes(branch) : undefined,
    failures: [...(entries.kind === 'failed' ? [{ at: target.folder, output: entries.output }] : []), ...(branches.kind === 'failed' ? [{ at: repo.clone, output: branches.output }] : [])],
  };
}

/** The folder of the worktree a Start creates: a folder with the name of the repo inside the folder of the Sub-task. */
export function worktreeOfStart(target: StartTarget, repo: string): string {
  return `${target.folder}/${repo}`;
}

/**
 * Undoes what the click made, and only that, after a creation that failed: the worktree in a folder that was not there before, and then its branch, which git does not delete while a
 * worktree is on it, when the branch was not there before. An empty folder that was there before and that git took away with the worktree it failed to make is made again. What
 * cannot be read or undone gives a line of the output channel each, and the rest goes on.
 */
async function undo(ports: StartPorts, choice: StartChoice, branch: string, before: WhatIsThere): Promise<string[]> {
  const { repo } = choice;
  const worktree = worktreeOfStart(choice.target, repo.name);
  const after = await whatIsThere(ports, choice, branch);
  const lines = after.failures.map(({ at, output }) => pathFailureLine(at, firstLineOfRefusal(output)));
  if (before.folder === false && after.folder === true) {
    const removed = await ports.git.removeWorktree(repo.clone, worktree);
    if (removed.kind === 'failed') lines.push(pathFailureLine(worktree, firstLineOfRefusal(removed.output)));
  }
  if (before.folder === true && after.folder === false) {
    try {
      await ports.disk.createFolder(worktree, { parents: false });
    } catch (error) {
      lines.push(pathFailureLine(worktree, firstLineOfFailure(error)));
    }
  }
  if (before.branch === false && after.branch === true) {
    const deleted = await ports.git.deleteBranch(repo.clone, branch);
    if (deleted.kind === 'failed') lines.push(pathFailureLine(repo.clone, firstLineOfRefusal(deleted.output)));
  }
  return lines;
}

/**
 * Starts a Sub-task: git creates, from the clone of the Reference, the worktree in a folder with the name of the repo inside the folder of the Sub-task, on a new branch from the
 * default of the clone, or on a branch of the remote, which the clone fetches first and the worktree tracks. The name counts without the spaces of its ends. This is the one end
 * of a Start that worked: it reads the new worktree and asks for the install of its repo, with the command the core chooses from that reading and `ticketree.installCommands`; a
 * reading that fails asks for none.
 *
 * Before the creation it notes what is already there, the folder and the branch; one that cannot be noted ends the Start with its error notice, and nothing is created; the notice is of
 * the first, and the other goes to the output channel, under the error. When the creation fails, what the click made is undone (`undo`), with the line of fetch it added to the
 * clone, also when the fetch of the branch fails; a failure to undo goes to the output channel, under the error, with the notice as it was.
 */
export async function startSubtask(ports: StartPorts, choice: StartChoice): Promise<StartOutcome> {
  const { target, repo } = choice;
  const worktree = worktreeOfStart(target, repo.name);
  const branch = choice.branch.trim();
  const before = await whatIsThere(ports, choice, branch);
  const [unread, ...alsoUnread] = before.failures;
  if (unread !== undefined) {
    const warning = startRefused(target, repo.name, worktree, unread.output);
    return { kind: 'failed', warning: withMoreLines(warning, alsoUnread.map(({ at, output }) => pathFailureLine(at, firstLineOfRefusal(output)))) };
  }
  let addedFetchLine = false;
  if (choice.existing === true) {
    const prepared = await prepareExistingBranch(ports, repo.clone, branch);
    addedFetchLine = prepared.addedFetchLine;
    // Nothing of the folder or of the branches of the clone is made yet: the line of fetch is all there is to undo.
    if (prepared.kind !== 'prepared') {
      const warning = startRefused(target, repo.name, worktree, prepared.output);
      return { kind: 'failed', warning: withMoreLines(warning, await removeFetchLine(ports, repo.clone, branch, addedFetchLine)) };
    }
  }
  const added = choice.existing === true ? await ports.git.addWorktreeOnExistingBranch(repo.clone, worktree, branch) : await ports.git.addWorktreeOnNewBranch(repo.clone, worktree, branch, repo.defaultBranch);
  if (added.kind === 'added') return { kind: 'started', worktree, install: await installAfterStart(ports.git, choice, worktree) };
  const warning = startRefused(target, repo.name, worktree, added.output);
  const lines = [...(await undo(ports, choice, branch, before)), ...(await removeFetchLine(ports, repo.clone, branch, addedFetchLine))];
  return { kind: 'failed', warning: withMoreLines(warning, lines) };
}

/** The install the end of a Start that worked asks for in the new worktree: undefined when its repo has no install command, or when the worktree cannot be read. */
async function installAfterStart(git: GitPort, { target, repo, installCommands }: StartChoice, worktree: string): Promise<InstallTarget | undefined> {
  const command = installCommandAtClick(await git.readWorktreeStatus(worktree), installCommands, repo.name);
  return command === undefined ? undefined : { worktree, repo: repo.name, shortKey: target.shortKey, command };
}

/**
 * Gets the branch of the remote ready in the clone. A fetch that finds the lock of another fetch in the same repo, such as the autofetch of the Git of VS Code, is tried again once,
 * after the same wait as in the queue of the Sync; a lock found again is a failure, with its error. The line of fetch counts as added when either try added it.
 */
async function prepareExistingBranch({ git, clock }: StartPorts, clone: string, branch: string): Promise<PrepareBranchResult> {
  const first = await git.prepareExistingBranch(clone, branch);
  if (first.kind !== 'locked') return first;
  await new Promise<void>((resolve) => clock.after(LOCK_RETRY_MS, resolve));
  const again = await git.prepareExistingBranch(clone, branch);
  return { ...again, addedFetchLine: first.addedFetchLine || again.addedFetchLine };
}

/** Takes away the line of fetch of the branch when the click added it, after a Start that failed; one git does not take away gives a line of the output channel. */
async function removeFetchLine({ git }: StartPorts, clone: string, branch: string, added: boolean): Promise<string[]> {
  if (!added) return [];
  const removed = await git.removeFetchLine(clone, branch);
  return removed.kind === 'failed' ? [pathFailureLine(clone, firstLineOfRefusal(removed.output))] : [];
}

/** The notice with the lines put under its error in the output channel. */
function withMoreLines(warning: Warning, lines: string[]): Warning {
  return lines.length === 0 ? warning : { ...warning, moreOutputLines: [...(warning.moreOutputLines ?? []), ...lines] };
}

/**
 * The error notice (DESIGN.md C11) of a Start that git refused, or that did not run: `Start failed in {repo} ({shortKey}). {line}`, where the line is the one `firstLineOfRefusal`
 * chooses. The output channel gets `{folder of the worktree}: {line}` and then the whole error, with no `hint:` line, as for the Pull.
 */
export function startRefused(target: StartTarget, repo: string, folder: string, output: string): Warning {
  return refusalWarning('Start', { repo, shortKey: target.shortKey, worktree: folder }, output);
}
