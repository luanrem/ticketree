import { firstLineOfFailure } from './first-line.ts';
import { compareNames, parseIssueKey, type IssueKey } from './issue-key.ts';
import { readIssueFile, type IssueFile } from './issue-file.ts';
import { readNotes } from './notes.ts';
import { blockerPath } from './blocker-path.ts';
import { pathFailureLine } from './output-lines.ts';
import type { BlockerFile, PlanTicket } from './plan-progress.ts';
import { planTicketNumber, type PlanMarkers, readPlanTicket, readPlanTicketRepo } from './plan-ticket.ts';
import type { BranchReading, DiskPort, GitPort } from './ports.ts';
import type { PrBranch, PrBranches } from './pr-branches.ts';
import { primaryRepoOf, type PrimaryRepos } from './primary-repos.ts';
import type { StoriesSettings } from './settings.ts';
import { stateDir } from './state-dir.ts';

export const ISSUE_FILE = 'ticket.md';

/** The copy of a repo inside a Sub-task, which git confirms is the root of a worktree. */
export interface Worktree {
  /** The name of its folder, which is the name of the repo. */
  name: string;
  path: string;
  branch: BranchReading;
}

export interface Subtask {
  key: IssueKey;
  /** The folder of the Sub-task, inside the folder of its Story, with its name as the disk has it. */
  folder: string;
  /** What the issue file says; undefined when the folder has no issue file. */
  issue: IssueFile | undefined;
  /** The title that counts (`titleThatCounts`); undefined for none. */
  title: string | undefined;
  /** The name of the folder of the primary worktree; without a worktree, the saved repo of its PR branch, else the repo of the first plan ticket; empty when none is known. */
  repo: string;
  /** The repo and the branch saved for its whole key in the state folder; undefined with no entry. */
  prBranch: PrBranch | undefined;
  /** The primary worktree (`primaryRepoOf`); undefined for a Sub-task with no worktree. */
  worktree: Worktree | undefined;
  /** The other worktrees of its folder, in alphabetical order; empty with one worktree or none. */
  extras: Worktree[];
  /** Its plan tickets, in the order of the plan: by number, then by name in the order of the Explorer. Empty with no plan folder or no plan ticket in it. */
  plan: PlanTicket[];
  /** What each file the blockers by path of its plan point to is, by the path as written. */
  blockerFiles: ReadonlyMap<string, BlockerFile>;
}

export interface Story {
  key: IssueKey;
  /** What the issue file says; undefined when the folder has no issue file yet. */
  issue: IssueFile | undefined;
  /** The title that counts (`titleThatCounts`); undefined for none. */
  title: string | undefined;
  /** In ascending order of number. */
  subtasks: Subtask[];
  /** The folder of the Story. */
  folder: string;
  /** The paths of its notes, relative to its folder, with `/` between the folders, in no particular order (`notesOf` orders them). */
  notes: string[];
}

/** A folder of the Stories folder that is not a Story. It is only listed. */
export interface OtherFolder {
  name: string;
}

export interface StoriesModel {
  /** In ascending order of number. */
  stories: Story[];
  /** In the order of the Explorer. */
  otherFolders: OtherFolder[];
  /** Lines for the output channel about what could not be asked of git, or listed or read on the disk, each once. They do not make a warning. */
  diagnostics: string[];
}

/**
 * The title that counts for a key: the typed title when it exists and is not empty; else the Summary of the issue file when it is not empty; else none. `typed` is the map read from `titles.json`,
 * by the whole key. The status and the date of a tooltip do not follow the title: they come only from the issue file.
 */
function titleThatCounts(key: string, typed: ReadonlyMap<string, string>, issue: IssueFile | undefined): string | undefined {
  return [typed.get(key), issue?.summary].find((title) => title !== undefined && title !== '');
}

/** The whole key and the title that counts, as the tooltips show them; only the key with no title. */
export function keyAndTitle(key: string, title: string | undefined): string {
  return title === undefined ? key : `${key} ${title}`;
}

/** Every worktree of a Sub-task: the primary first, then the extras in alphabetical order. Empty with no worktree. */
export function worktreesOf(subtask: Subtask): Worktree[] {
  return subtask.worktree ? [subtask.worktree, ...subtask.extras] : [];
}

/** Every worktree of the Stories, in the order of the Stories, of their Sub-tasks and, inside a Sub-task, the primary first. */
function allWorktrees(model: StoriesModel): Worktree[] {
  return model.stories.flatMap((story) => story.subtasks.flatMap(worktreesOf));
}

/** The folder of each worktree of the Stories, the extras too, in the order of the Stories, of their Sub-tasks and, inside a Sub-task, the primary first. */
export function worktreePaths(model: StoriesModel): string[] {
  return allWorktrees(model).map((worktree) => worktree.path);
}

/** A worktree on a branch, as a reading of the Stories gives it: the only worktrees whose pull request is asked. */
export interface BranchWorktree {
  path: string;
  branch: string;
}

/** Each worktree of the Stories that is on a branch, the extras too, with the branch, in the order of `worktreePaths`: the ones whose pull request is asked of gh. */
export function branchWorktrees(model: StoriesModel): BranchWorktree[] {
  return allWorktrees(model).flatMap(({ path, branch }) => (branch.kind === 'branch' ? [{ path, branch: branch.name }] : []));
}

/** The markers of the settings that a plan ticket, and a file a blocker points to, are read by. */
function planMarkers(settings: StoriesSettings): PlanMarkers {
  return { done: settings.doneMarker, blockedBy: settings.blockedByMarker };
}

/**
 * A folder has its own plan when the plan folder is directly inside it and holds at least one plan ticket. A plan folder that cannot be listed counts
 * as an own plan, with a line in `diagnostics`.
 */
async function hasOwnPlan(disk: DiskPort, folder: string, planFolder: string, diagnostics: string[]): Promise<boolean> {
  const path = `${folder}/${planFolder}`;
  let entries;
  try {
    entries = await disk.list(path);
  } catch (error) {
    diagnostics.push(pathFailureLine(path, firstLineOfFailure(error)));
    return true;
  }
  return entries.some((entry) => entry.kind === 'file' && entry.name.toLowerCase().endsWith('.md'));
}

/**
 * The plan of a Sub-task, and the repo of the first `.md` of its plan folder in order of file name, which is the repo of a Sub-task with no worktree:
 * empty without a plan or without a marker line. The plan folder is listed once for both. A plan folder that cannot be listed gives no plan and no
 * repo, and a plan ticket that cannot be read stays in the plan with no text, each with a line in `diagnostics`.
 */
async function readPlan(
  disk: DiskPort,
  folder: string,
  settings: StoriesSettings,
  withWorktree: boolean,
  diagnostics: string[],
): Promise<{ plan: PlanTicket[]; repo: string }> {
  const planFolder = `${folder}/${settings.planFolder}`;
  let entries;
  try {
    entries = await disk.list(planFolder);
  } catch (error) {
    diagnostics.push(pathFailureLine(planFolder, firstLineOfFailure(error)));
    return { plan: [], repo: '' };
  }
  const files = entries.filter((entry) => entry.kind === 'file');
  const plan: PlanTicket[] = [];
  for (const { name } of files) {
    const number = planTicketNumber(name);
    if (number === undefined) continue;
    const path = `${planFolder}/${name}`;
    const reading = await disk.tryReadText(path);
    if (reading.kind === 'failed') diagnostics.push(pathFailureLine(path, reading.detail));
    const text = reading.kind === 'text' ? reading.text : undefined;
    plan.push({ name, path, number, repo: text === undefined ? '' : readPlanTicketRepo(text, settings.repoMarker), text: text === undefined ? undefined : readPlanTicket(text, planMarkers(settings)) });
  }
  plan.sort((a, b) => Number(a.number) - Number(b.number) || compareNames(a.name, b.name));
  if (withWorktree) return { plan, repo: '' };

  const first = files.filter((entry) => entry.name.toLowerCase().endsWith('.md')).sort((a, b) => compareNames(a.name, b.name))[0];
  const text = first && (await disk.readText(`${planFolder}/${first.name}`));
  return { plan, repo: text === undefined ? '' : readPlanTicketRepo(text, settings.repoMarker) };
}

/**
 * What each file the blockers by path of a plan point to is, from the folder of the Sub-task. A file outside the Stories folder is not read, and a
 * file is judged done by the same done line as a plan ticket. A file that cannot be read makes a line in `diagnostics`.
 */
async function readBlockerFiles(
  disk: DiskPort,
  folder: string,
  storiesRoot: string,
  plan: readonly PlanTicket[],
  markers: PlanMarkers,
  diagnostics: string[],
): Promise<Map<string, BlockerFile>> {
  const files = new Map<string, BlockerFile>();
  for (const ticket of plan) {
    const blockers = ticket.text?.blockers;
    if (blockers?.kind !== 'some') continue;
    for (const written of blockers.paths) {
      if (files.has(written)) continue;
      const path = blockerPath(folder, storiesRoot, written);
      files.set(written, path === undefined ? 'outside' : await readBlockerFile(disk, path, markers, diagnostics));
    }
  }
  return files;
}

async function readBlockerFile(disk: DiskPort, path: string, markers: PlanMarkers, diagnostics: string[]): Promise<BlockerFile> {
  const reading = await disk.tryReadText(path);
  if (reading.kind === 'missing') return 'missing';
  if (reading.kind === 'failed') {
    diagnostics.push(pathFailureLine(path, reading.detail));
    return 'unreadable';
  }
  return readPlanTicket(reading.text, markers).done ? 'done' : 'notDone';
}

/** Every folder of the Sub-task that git confirms is the root of a worktree, but the plan folder, in alphabetical order. */
async function findWorktrees(disk: DiskPort, git: GitPort, folder: string, settings: StoriesSettings, diagnostics: string[]): Promise<Worktree[]> {
  const candidates = (await disk.list(folder))
    .filter((entry) => entry.kind === 'directory' && entry.name !== settings.planFolder)
    .sort((a, b) => compareNames(a.name, b.name));
  const worktrees: Worktree[] = [];
  for (const candidate of candidates) {
    const path = `${folder}/${candidate.name}`;
    const reading = await git.isWorktreeRoot(path);
    if (reading.problem !== undefined) diagnostics.push(pathFailureLine(path, reading.problem));
    if (reading.root) worktrees.push({ name: candidate.name, path, branch: await git.currentBranch(path) });
  }
  return worktrees;
}

/** The Sub-tasks of a Story: the folders named as an issue key, less those whose issue file says another Story is the parent. */
async function readSubtasks(
  disk: DiskPort,
  git: GitPort,
  storiesRoot: string,
  storyFolder: string,
  story: IssueKey,
  settings: StoriesSettings,
  prBranches: PrBranches,
  primaryRepos: PrimaryRepos,
  titles: ReadonlyMap<string, string>,
  diagnostics: string[],
): Promise<Subtask[]> {
  const subtasks: Subtask[] = [];
  for (const entry of await disk.list(storyFolder)) {
    const key = entry.kind === 'directory' ? parseIssueKey(entry.name) : undefined;
    if (!key) continue;

    const folder = `${storyFolder}/${entry.name}`;
    const text = await disk.readText(`${folder}/${ISSUE_FILE}`);
    const issue = text === undefined ? undefined : readIssueFile(text);
    // A blank Parent, like a missing issue file, does not take the folder out: an issue file written badly only leaves the field blank.
    if (issue && issue.parent !== '' && issue.parent !== story.key) continue;

    const found = await findWorktrees(disk, git, folder, settings, diagnostics);
    const primary = primaryRepoOf(found.map(({ name }) => name), primaryRepos.get(key.key));
    const worktree = found.find(({ name }) => name === primary);
    const extras = found.filter((candidate) => candidate !== worktree);
    const { plan, repo } = await readPlan(disk, folder, settings, worktree !== undefined, diagnostics);
    const blockerFiles = await readBlockerFiles(disk, folder, storiesRoot, plan, planMarkers(settings), diagnostics);
    const prBranch = prBranches.get(key.key);
    subtasks.push({ key, folder, issue, title: titleThatCounts(key.key, titles, issue), repo: worktree?.name ?? prBranch?.repo ?? repo, prBranch, worktree, extras, plan, blockerFiles });
  }
  return subtasks.sort((a, b) => a.key.number - b.key.number || compareNames(a.key.key, b.key.key));
}

async function readStory(
  disk: DiskPort,
  git: GitPort,
  storiesRoot: string,
  folder: string,
  key: IssueKey,
  issue: IssueFile | undefined,
  settings: StoriesSettings,
  prBranches: PrBranches,
  primaryRepos: PrimaryRepos,
  titles: ReadonlyMap<string, string>,
  diagnostics: string[],
): Promise<Story> {
  const subtasks = await readSubtasks(disk, git, storiesRoot, folder, key, settings, prBranches, primaryRepos, titles, diagnostics);
  return { key, issue, title: titleThatCounts(key.key, titles, issue), subtasks, folder, notes: await readNotes(disk, folder, ISSUE_FILE, diagnostics) };
}

/**
 * Reads the Stories folder: which folders are Stories, their Sub-tasks and worktrees, and which folders are not Stories. `prBranches` are the PR branches, and `primaryRepos`
 * the primary repos, read from the state folder, by the whole key of the Sub-task; an entry whose folder is not there is left out. `titles` are the typed titles, read from the state folder
 * by the whole key too; the ones of folders of Other folders, and of keys that no folder has, are never read.
 */
export async function readStoriesFolder(
  disk: DiskPort,
  git: GitPort,
  workspaceRoot: string,
  settings: StoriesSettings,
  prBranches: PrBranches = new Map(),
  primaryRepos: PrimaryRepos = new Map(),
  titles: ReadonlyMap<string, string> = new Map(),
): Promise<StoriesModel> {
  const storiesRoot = `${workspaceRoot}/${settings.storiesFolder}`;
  const storyTypes = new Set(settings.storyIssueTypes.map((type) => type.trim().toLowerCase()).filter((type) => type !== ''));
  const stories: Story[] = [];
  const otherFolders: OtherFolder[] = [];
  const diagnostics: string[] = [];

  const entries = await disk.list(storiesRoot);
  for (const entry of entries) {
    if (entry.kind !== 'directory' || entry.name === stateDir) continue;
    const key = parseIssueKey(entry.name);
    if (!key) {
      otherFolders.push({ name: entry.name });
      continue;
    }

    const folder = `${storiesRoot}/${entry.name}`;
    const text = await disk.readText(`${folder}/${ISSUE_FILE}`);
    if (text === undefined) {
      // The Story that was just created and not fetched yet. A folder with a plan of its own is a ticket without a parent.
      if (await hasOwnPlan(disk, folder, settings.planFolder, diagnostics)) otherFolders.push({ name: entry.name });
      else stories.push(await readStory(disk, git, storiesRoot, folder, key, undefined, settings, prBranches, primaryRepos, titles, diagnostics));
      continue;
    }

    const issue = readIssueFile(text);
    if (storyTypes.has(issue.type.toLowerCase())) stories.push(await readStory(disk, git, storiesRoot, folder, key, issue, settings, prBranches, primaryRepos, titles, diagnostics));
    else otherFolders.push({ name: entry.name });
  }

  stories.sort((a, b) => a.key.number - b.key.number || compareNames(a.key.key, b.key.key));
  otherFolders.sort((a, b) => compareNames(a.name, b.name));
  // A plan ticket that cannot be read is read again as the file a blocker of another Sub-task points to: the same failure makes one line.
  return { stories, otherFolders, diagnostics: [...new Set(diagnostics)] };
}
