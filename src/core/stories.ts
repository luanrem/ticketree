import { firstLineOfFailure } from './first-line.ts';
import { compareNames, parseIssueKey, type IssueKey } from './issue-key.ts';
import { readIssueFile, type IssueFile } from './issue-file.ts';
import { readNotes } from './notes.ts';
import { blockerPath } from './blocker-path.ts';
import type { BlockerFile, PlanTicket } from './plan-progress.ts';
import { planTicketNumber, type PlanMarkers, readPlanTicket, readPlanTicketRepo } from './plan-ticket.ts';
import type { BranchReading, DiskPort, GitPort } from './ports.ts';
import type { PrBranch, PrBranches } from './pr-branches.ts';
import type { BranchWorktree } from './pr-watch.ts';
import type { StoriesSettings } from './settings.ts';

/** The state folder, inside the Stories folder. It holds the extension's own data and is never shown. */
export const stateDir = '.ticketree';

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
  /** The name of the worktree folder; without a worktree, the saved repo of its PR branch, else the repo of the first plan ticket; empty when none is known. */
  repo: string;
  /** The repo and the branch saved for its whole key in the state folder; undefined with no entry. */
  prBranch: PrBranch | undefined;
  /** Undefined for a Sub-task with no worktree. */
  worktree: Worktree | undefined;
  /** Its plan tickets, in the order of the plan: by number, then by name in the order of the Explorer. Empty with no plan folder or no plan ticket in it. */
  plan: PlanTicket[];
  /** What each file the blockers by path of its plan point to is, by the path as written. */
  blockerFiles: ReadonlyMap<string, BlockerFile>;
}

export interface Story {
  key: IssueKey;
  /** What the issue file says; undefined when the folder has no issue file yet. */
  issue: IssueFile | undefined;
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

/** The folder of each worktree of the Stories, in the order of the Stories and their Sub-tasks. */
export function worktreePaths(model: StoriesModel): string[] {
  return model.stories.flatMap((story) => story.subtasks.flatMap((subtask) => (subtask.worktree ? [subtask.worktree.path] : [])));
}

/** Each worktree of the Stories that is on a branch, with the branch, in the order of the Stories and their Sub-tasks: the ones whose pull request is asked of gh. */
export function branchWorktrees(model: StoriesModel): BranchWorktree[] {
  return model.stories.flatMap((story) =>
    story.subtasks.flatMap(({ worktree }) => (worktree?.branch.kind === 'branch' ? [{ path: worktree.path, branch: worktree.branch.name }] : [])),
  );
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
    diagnostics.push(`${path}: ${firstLineOfFailure(error)}`);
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
    diagnostics.push(`${planFolder}: ${firstLineOfFailure(error)}`);
    return { plan: [], repo: '' };
  }
  const files = entries.filter((entry) => entry.kind === 'file');
  const plan: PlanTicket[] = [];
  for (const { name } of files) {
    const number = planTicketNumber(name);
    if (number === undefined) continue;
    const path = `${planFolder}/${name}`;
    const reading = await disk.tryReadText(path);
    if (reading.kind === 'failed') diagnostics.push(`${path}: ${reading.detail}`);
    plan.push({ name, path, number, text: reading.kind === 'text' ? readPlanTicket(reading.text, planMarkers(settings)) : undefined });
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
    diagnostics.push(`${path}: ${reading.detail}`);
    return 'unreadable';
  }
  return readPlanTicket(reading.text, markers).done ? 'done' : 'notDone';
}

/** The first folder of the Sub-task, in alphabetical order, that git confirms is the root of a worktree. */
async function findWorktree(disk: DiskPort, git: GitPort, folder: string, settings: StoriesSettings, diagnostics: string[]): Promise<Worktree | undefined> {
  const candidates = (await disk.list(folder))
    .filter((entry) => entry.kind === 'directory' && entry.name !== settings.planFolder)
    .sort((a, b) => compareNames(a.name, b.name));
  for (const candidate of candidates) {
    const path = `${folder}/${candidate.name}`;
    const reading = await git.isWorktreeRoot(path);
    if (reading.problem !== undefined) diagnostics.push(`${path}: ${reading.problem}`);
    if (reading.root) return { name: candidate.name, path, branch: await git.currentBranch(path) };
  }
  return undefined;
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

    const worktree = await findWorktree(disk, git, folder, settings, diagnostics);
    const { plan, repo } = await readPlan(disk, folder, settings, worktree !== undefined, diagnostics);
    const blockerFiles = await readBlockerFiles(disk, folder, storiesRoot, plan, planMarkers(settings), diagnostics);
    const prBranch = prBranches.get(key.key);
    subtasks.push({ key, folder, issue, repo: worktree?.name ?? prBranch?.repo ?? repo, prBranch, worktree, plan, blockerFiles });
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
  diagnostics: string[],
): Promise<Story> {
  const subtasks = await readSubtasks(disk, git, storiesRoot, folder, key, settings, prBranches, diagnostics);
  return { key, issue, subtasks, folder, notes: await readNotes(disk, folder, ISSUE_FILE, diagnostics) };
}

/**
 * Reads the Stories folder: which folders are Stories, their Sub-tasks and worktrees, and which folders are not Stories. `prBranches` are the PR branches read
 * from the state folder, by the whole key of the Sub-task; an entry whose folder is not there is left out.
 */
export async function readStoriesFolder(
  disk: DiskPort,
  git: GitPort,
  workspaceRoot: string,
  settings: StoriesSettings,
  prBranches: PrBranches = new Map(),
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
      else stories.push(await readStory(disk, git, storiesRoot, folder, key, undefined, settings, prBranches, diagnostics));
      continue;
    }

    const issue = readIssueFile(text);
    if (storyTypes.has(issue.type.toLowerCase())) stories.push(await readStory(disk, git, storiesRoot, folder, key, issue, settings, prBranches, diagnostics));
    else otherFolders.push({ name: entry.name });
  }

  stories.sort((a, b) => a.key.number - b.key.number || compareNames(a.key.key, b.key.key));
  otherFolders.sort((a, b) => compareNames(a.name, b.name));
  // A plan ticket that cannot be read is read again as the file a blocker of another Sub-task points to: the same failure makes one line.
  return { stories, otherFolders, diagnostics: [...new Set(diagnostics)] };
}
