import { branchNameRefusal, proposedBranchName } from './branch-name.ts';
import { firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import { compareNames } from './issue-key.ts';
import type { GitPort } from './ports.ts';
import type { ReferenceClone } from './reference-view.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Start`, on the `subtask.noWorktree` row; it takes the row, whose `start` says what to start (DESIGN.md C4). */
export const START = { command: 'ticketree.startSubtask', title: 'Start' } as const;

/** The help text of the step of the repo of the Start (DESIGN.md C12). */
export const START_REPO_HELP = 'Pick the repo';

/** What a click on the button `Start` of a row needs: the Sub-task, its folder, the repo of its row and its title. The thin layer hands it to the command and decides nothing. */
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
}

/** A repo the Start can create a worktree of: a Reference that git confirmed as a clone, with the default branch it says. */
export interface StartRepo {
  name: string;
  /** The folder of the clone of the Reference, in the workspace root, where git runs. */
  clone: string;
  defaultBranch: string;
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

/** The repos the Start can create a worktree of, from the clones of the newest reading of the Reference: the ones whose default branch is known, in the order of the reading. */
export function startRepos(clones: readonly ReferenceClone[]): StartRepo[] {
  return clones.flatMap(({ name, path, defaultBranch }) => (defaultBranch === undefined ? [] : [{ name, clone: path, defaultBranch }]));
}

/** The title of the steps and of the box of the Start of a Sub-task: `Start 102`. */
export function startTitle(target: StartTarget): string {
  return `Start ${target.shortKey}`;
}

/**
 * The step of the repo: the repos in alphabetical order, as the Explorer orders names, with the proposed one marked when it is among them, by its exact name. The title and the
 * help text come from outside, and so do the repos, so that the extra repo of a Sub-task can use the same step with its own.
 */
export function repoStep(texts: { title: string; help: string }, repos: readonly StartRepo[], proposed: string): RepoStep {
  const options = [...repos].sort((a, b) => compareNames(a.name, b.name)).map((repo) => ({ label: repo.name, description: '', repo }));
  return { ...texts, options, picked: options.find((option) => option.label === proposed)?.label };
}

/** The box of the name of the new branch (DESIGN.md C12): the title, the help text with the default of the clone chosen, and the proposed name as its value. */
export function branchNameBox(target: StartTarget, repo: StartRepo, template: string): { title: string; prompt: string; value: string } {
  return { title: startTitle(target), prompt: `Name the new branch, made from origin/${repo.defaultBranch}`, value: proposedBranchName(target.key, target.title, template) };
}

/** The box of the name, ready to open: what it shows, and what it says under it for each name typed. */
export type NameBoxReading =
  | { kind: 'box'; box: { title: string; prompt: string; value: string }; refusal: (typed: string) => string | undefined }
  /** The branches of the clone could not be listed: the Start ends with its error notice, and no box opens. */
  | { kind: 'failed'; warning: Warning };

/**
 * Gets the box of the name ready for the repo chosen: the branches of its clone are listed once, now, so that the box refuses a name the clone has without asking git at each
 * key. A listing that fails ends the Start with its error notice, as a creation that fails does.
 */
export async function nameBoxOf(git: GitPort, target: StartTarget, repo: StartRepo, template: string): Promise<NameBoxReading> {
  const branches = await git.listLocalBranches(repo.clone);
  if (branches.kind === 'failed') return { kind: 'failed', warning: startRefused(target, repo.name, `${target.folder}/${repo.name}`, branches.output) };
  return { kind: 'box', box: branchNameBox(target, repo, template), refusal: (typed) => branchNameRefusal(typed, branches.names) };
}

/** What the Start of a Sub-task was asked: the Sub-task, the repo chosen and the name of the new branch, as typed. */
export interface StartChoice {
  target: StartTarget;
  repo: StartRepo;
  branch: string;
}

/** How a Start ended: the worktree was created, in this folder, or git refused and nothing more was done. */
export type StartOutcome = { kind: 'started'; worktree: string } | { kind: 'failed'; warning: Warning };

/**
 * Starts a Sub-task on a new branch: git creates, from the clone of the Reference, the worktree in a folder with the name of the repo inside the folder of the Sub-task, on the
 * branch, from the default of the clone. The name counts without the spaces of its ends. This is the one end of a Start that worked.
 */
export async function startSubtask(git: GitPort, choice: StartChoice): Promise<StartOutcome> {
  const { target, repo } = choice;
  const worktree = `${target.folder}/${repo.name}`;
  const added = await git.addWorktreeOnNewBranch(repo.clone, worktree, choice.branch.trim(), repo.defaultBranch);
  if (added.kind === 'failed') return { kind: 'failed', warning: startRefused(target, repo.name, worktree, added.output) };
  return { kind: 'started', worktree };
}

/**
 * The error notice (DESIGN.md C11) of a Start that git refused, or that did not run: `Start failed in {repo} ({shortKey}). {line}`, where the line is the one `firstLineOfRefusal`
 * chooses. The output channel gets `{folder of the worktree}: {line}` and then the whole error, with no `hint:` line, as for the Pull.
 */
export function startRefused(target: StartTarget, repo: string, folder: string, output: string): Warning {
  const line = firstLineOfRefusal(output);
  return { text: `Start failed in ${repo} (${target.shortKey}). ${line}`, button: SHOW_OUTPUT, outputLine: `${folder}: ${line}`, moreOutputLines: linesOfRefusal(output) };
}
