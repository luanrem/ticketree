import { primaryRepoOf, savePrimaryRepo, takeBackPrimaryRepo } from './primary-repos.ts';
import { repoStep, START_REPO_HELP, startSubtask, type RepoStep, type StartPorts, type StartRepo, type StartRepos, type StartTarget } from './start-subtask.ts';
import type { Warning } from './warning.ts';

/** The item `Add extra repo…` of the menu of the row of a Sub-task with a worktree, which stays out of the command palette (DESIGN.md C14). */
export const ADD_EXTRA_REPO = { command: 'ticketree.addExtraRepo', title: 'Add extra repo…' } as const;

/** The help text of the step of the repo when the Sub-task already uses every repo of the list (DESIGN.md C12). */
export const NO_OTHER_REPO = 'No other repo to add';

/**
 * What the item `Add extra repo…` of a row needs: the Sub-task, as the Start takes it, with the repo of the row; the worktree of the row, which says `adding {repo}…` while the
 * Add runs; the repos the Sub-task has a worktree of; and the repo each of its plan tickets names. The thin layer hands it to the command and decides nothing.
 */
export interface AddExtraRepoTarget extends StartTarget {
  /** The folder of the worktree of the row clicked. */
  worktree: string;
  /** The repos the Sub-task has a worktree of, the primary first. */
  used: string[];
  /** The repo each plan ticket of the Sub-task names, in the order of the plan, with no empty one. */
  planRepos: string[];
}

/** The title of the steps of the Add extra repo of a Sub-task: `Add extra repo to 101`. */
export function addExtraRepoTitle(target: StartTarget): string {
  return `Add extra repo to ${target.shortKey}`;
}

/** The repos the Add can pick: the ones of the list the Start uses but those the Sub-task already has a worktree of, also among the ones left out. */
export function extraRepos({ repos, unavailable }: StartRepos, used: readonly string[]): StartRepos {
  return { repos: repos.filter(({ name }) => !used.includes(name)), unavailable: unavailable.filter(({ name }) => !used.includes(name)) };
}

/** The repo that comes marked: the first repo named by the plan tickets, in the order of the plan, that the Add can pick; empty with none. */
export function proposedExtraRepo(planRepos: readonly string[], { repos }: StartRepos): string {
  return planRepos.find((name) => repos.some((candidate) => candidate.name === name)) ?? '';
}

/**
 * The step of the repo of the Add extra repo (DESIGN.md C12): the one of the Start, with the title `Add extra repo to 101`, the repos the Sub-task does not use yet and the one
 * the plan proposes marked. With no repo to pick it has no option, and the help text `No other repo to add`.
 */
export function addExtraRepoStep(target: AddExtraRepoTarget, all: StartRepos): RepoStep {
  const repos = extraRepos(all, target.used);
  return repoStep({ title: addExtraRepoTitle(target), help: repos.repos.length === 0 ? NO_OTHER_REPO : START_REPO_HELP }, repos, proposedExtraRepo(target.planRepos, repos));
}

/** What the Add extra repo was asked: the Sub-task, the repo chosen and the branch, as for the Start. */
export interface AddExtraRepoChoice {
  target: AddExtraRepoTarget;
  repo: StartRepo;
  branch: string;
  /** True for a branch of the remote, which the worktree takes; else the branch is a new one, from the default of the clone. */
  existing?: boolean;
}

/** How an Add extra repo ended: the worktree was created, in this folder; or it failed, with the notice to show, and nothing it made is left. */
export type AddExtraRepoOutcome = { kind: 'added'; worktree: string } | { kind: 'failed'; warning: Warning };

/**
 * Adds a worktree of another repo to a Sub-task that has one. When the Sub-task has no entry in the file of the primary repos, the primary the rule gives now is saved first,
 * so that a new worktree never changes which one is the primary; then the worktree is created by the Start, in a folder with the name of the repo inside the folder of the
 * Sub-task. A file that cannot be read, or an entry that cannot be saved, gives its notice, and nothing is created. When the creation fails, the Start undoes what it made and
 * the entry saved is taken out again; a taking out that fails adds its line to the output channel. It asks for no install (feature 21).
 */
export async function addExtraRepo(ports: StartPorts, storiesRoot: string, { target, repo, branch, existing }: AddExtraRepoChoice): Promise<AddExtraRepoOutcome> {
  // With no entry, the primary is the first in alphabetical order (`primaryRepoOf`).
  const primary = primaryRepoOf(target.used, undefined) ?? target.repo;
  const saving = await savePrimaryRepo(ports.disk, storiesRoot, target.key, primary);
  if (saving.kind === 'failed') return saving;
  const started = await startSubtask(ports, { target, repo, branch, existing });
  if (started.kind === 'started') return { kind: 'added', worktree: started.worktree };
  const line = saving.kind === 'saved' ? await takeBackPrimaryRepo(ports.disk, storiesRoot, target.key) : undefined;
  if (line === undefined) return started;
  return { kind: 'failed', warning: { ...started.warning, moreOutputLines: [...(started.warning.moreOutputLines ?? []), line] } };
}
