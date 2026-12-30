import { firstLineOf } from './first-line.ts';
import { isObject } from './is-object.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskPort } from './ports.ts';
import { stateDir } from './state-dir.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The repo and the branch of the pull request a Sub-task was registered by, for the Start to propose. */
export interface PrBranch {
  /** The name of the repo in the address of the pull request. */
  repo: string;
  /** The branch of the pull request, as gh names it. */
  branch: string;
  /** Only for a pull request from a fork, whose branch the Start does not offer first: the file says `"fork": true`, and an entry of the repo itself has no field. */
  fork?: true;
}

/** The PR branches read, by the whole key of the Sub-task. */
export type PrBranches = ReadonlyMap<string, PrBranch>;

/** The file of the PR branches, inside the state folder. */
const BRANCHES_FILE = 'pr-branches.json';
const BRANCHES_FILE_VERSION = 1;

/** What the text of the file of the PR branches says: its entries, or why it cannot be read (one line). */
export type PrBranchesReading = { kind: 'readable'; branches: Map<string, PrBranch> } | { kind: 'unreadable'; detail: string };

/** Reads the text of the file of the PR branches. A file the extension does not understand is unreadable, never partly read. */
export function parsePrBranches(text: string): PrBranchesReading {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: 'unreadable', detail: `not valid JSON: ${firstLineOf(error)}` };
  }
  if (!isObject(data)) return { kind: 'unreadable', detail: 'not a JSON object' };
  const { version, subtasks } = data;
  if (version !== BRANCHES_FILE_VERSION) return { kind: 'unreadable', detail: `unknown version ${JSON.stringify(version) ?? 'missing'}` };
  if (!isObject(subtasks)) return { kind: 'unreadable', detail: '"subtasks" is not an object' };
  const read = new Map<string, PrBranch>();
  for (const [key, entry] of Object.entries(subtasks)) {
    if (!isObject(entry)) return { kind: 'unreadable', detail: `the entry of ${key} is not an object` };
    const { repo, branch, fork } = entry;
    if (typeof repo !== 'string') return { kind: 'unreadable', detail: `the repo of ${key} is not text` };
    if (repo.trim() === '') return { kind: 'unreadable', detail: `the repo of ${key} is empty` };
    if (typeof branch !== 'string') return { kind: 'unreadable', detail: `the branch of ${key} is not text` };
    if (branch.trim() === '') return { kind: 'unreadable', detail: `the branch of ${key} is empty` };
    if (fork !== undefined && typeof fork !== 'boolean') return { kind: 'unreadable', detail: `the fork of ${key} is not true or false` };
    read.set(key, fork === true ? { repo, branch, fork } : { repo, branch });
  }
  return { kind: 'readable', branches: read };
}

/** The text of the file of the PR branches. */
export function formatPrBranches(branches: PrBranches): string {
  return `${JSON.stringify({ version: BRANCHES_FILE_VERSION, subtasks: Object.fromEntries(branches) }, null, 2)}\n`;
}

/** The PR branches of the file in the state folder: a file that is not there is no entries; one that cannot be read gives the read notice. */
export type PrBranchesFile = { kind: 'readable'; branches: Map<string, PrBranch> } | { kind: 'unreadable'; warning: Warning };

function branchesPath(storiesRoot: string): string {
  return `${storiesRoot}/${stateDir}/${BRANCHES_FILE}`;
}

/** Reads the PR branches from the state folder (`storiesRoot/.ticketree`). It never writes: a file that cannot be read stays as it was. */
export async function readPrBranches(disk: DiskPort, storiesRoot: string): Promise<PrBranchesFile> {
  const path = branchesPath(storiesRoot);
  const reading = await disk.tryReadText(path);
  if (reading.kind === 'missing') return { kind: 'readable', branches: new Map() };
  const file: PrBranchesReading = reading.kind === 'text' ? parsePrBranches(reading.text) : { kind: 'unreadable', detail: reading.detail };
  if (file.kind === 'readable') return file;
  return { kind: 'unreadable', warning: { text: 'Could not read the saved repos and branches.', button: SHOW_OUTPUT, outputLine: pathFailureLine(path, file.detail) } };
}

/** What saving the entry of a Sub-task came to: saved, with the entry of the same key it replaced, which taking it back puts again; or the notice. */
export type PrBranchSaving = { kind: 'saved'; previous: PrBranch | undefined } | { kind: 'failed'; warning: Warning };

/**
 * Sets the entry of the Sub-task in the file of the state folder, replacing the one of the same key. The file is read again first, so a change by hand since the last reading
 * is kept. A file that cannot be read gives the read notice and is never written; the folder and the file are only created for an entry to save.
 */
export async function savePrBranch(disk: DiskPort, storiesRoot: string, subtaskKey: string, entry: PrBranch): Promise<PrBranchSaving> {
  const reading = await readPrBranches(disk, storiesRoot);
  if (reading.kind === 'unreadable') return { kind: 'failed', warning: reading.warning };
  const previous = reading.branches.get(subtaskKey);
  const path = branchesPath(storiesRoot);
  return disk.writeText(path, formatPrBranches(new Map(reading.branches).set(subtaskKey, entry))).then(
    (): PrBranchSaving => ({ kind: 'saved', previous }),
    (error: unknown): PrBranchSaving => ({
      kind: 'failed',
      warning: { text: `Could not save the repo and branch of ${subtaskKey}.`, button: SHOW_OUTPUT, outputLine: pathFailureLine(path, firstLineOf(error)) },
    }),
  );
}

/**
 * Takes out again the entry `savePrBranch` just put, putting back the one it replaced, and leaves the other entries as the file has them now. It hands back the line for the
 * output channel when that fails; a file that cannot be read any more is not written.
 */
export async function takeBackPrBranch(disk: DiskPort, storiesRoot: string, subtaskKey: string, previous: PrBranch | undefined): Promise<string | undefined> {
  const reading = await readPrBranches(disk, storiesRoot);
  if (reading.kind === 'unreadable') return reading.warning.outputLine;
  const next = new Map(reading.branches);
  if (previous === undefined) next.delete(subtaskKey);
  else next.set(subtaskKey, previous);
  const path = branchesPath(storiesRoot);
  return disk.writeText(path, formatPrBranches(next)).then(
    () => undefined,
    (error: unknown) => pathFailureLine(path, firstLineOf(error)),
  );
}
