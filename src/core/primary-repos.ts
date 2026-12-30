import { firstLineOf } from './first-line.ts';
import { isObject } from './is-object.ts';
import { compareNames } from './issue-key.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskPort } from './ports.ts';
import { stateDir } from './state-dir.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The primary repo saved for each Sub-task, by its whole key. */
export type PrimaryRepos = ReadonlyMap<string, string>;

/**
 * The primary repo of a Sub-task, from the names of the worktrees found in its folder and the entry of the state folder for it: the saved repo when its
 * worktree is there, else the first in alphabetical order. Undefined with no worktree. An entry whose worktree is gone counts again when the worktree comes back.
 */
export function primaryRepoOf(names: readonly string[], saved: string | undefined): string | undefined {
  if (saved !== undefined && names.includes(saved)) return saved;
  return [...names].sort(compareNames)[0];
}

/** The file of the primary repos, inside the state folder. */
const PRIMARY_FILE = 'primary-repos.json';
const PRIMARY_FILE_VERSION = 1;

/** What the text of the file of the primary repos says: its entries, or why it cannot be read (one line). */
export type PrimaryReposReading = { kind: 'readable'; repos: Map<string, string> } | { kind: 'unreadable'; detail: string };

/** Reads the text of the file of the primary repos. A file the extension does not understand is unreadable, never partly read. */
export function parsePrimaryRepos(text: string): PrimaryReposReading {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: 'unreadable', detail: `not valid JSON: ${firstLineOf(error)}` };
  }
  if (!isObject(data)) return { kind: 'unreadable', detail: 'not a JSON object' };
  const { version, subtasks } = data;
  if (version !== PRIMARY_FILE_VERSION) return { kind: 'unreadable', detail: `unknown version ${JSON.stringify(version) ?? 'missing'}` };
  if (!isObject(subtasks)) return { kind: 'unreadable', detail: '"subtasks" is not an object' };
  const read = new Map<string, string>();
  for (const [key, repo] of Object.entries(subtasks)) {
    if (typeof repo !== 'string') return { kind: 'unreadable', detail: `the repo of ${key} is not text` };
    if (repo.trim() === '') return { kind: 'unreadable', detail: `the repo of ${key} is empty` };
    read.set(key, repo);
  }
  return { kind: 'readable', repos: read };
}

/** The text of the file of the primary repos. */
export function formatPrimaryRepos(repos: PrimaryRepos): string {
  return `${JSON.stringify({ version: PRIMARY_FILE_VERSION, subtasks: Object.fromEntries(repos) }, null, 2)}\n`;
}

function primaryPath(storiesRoot: string): string {
  return `${storiesRoot}/${stateDir}/${PRIMARY_FILE}`;
}

/** The primary repos of the file in the state folder: a file that is not there is no entries; one that cannot be read gives the read notice. */
export type PrimaryReposFile = { kind: 'readable'; repos: Map<string, string> } | { kind: 'unreadable'; warning: Warning };

/** Reads the primary repos from the state folder (`storiesRoot/.ticketree`). It never writes: a file that cannot be read stays as it was. */
export async function readPrimaryRepos(disk: DiskPort, storiesRoot: string): Promise<PrimaryReposFile> {
  const path = primaryPath(storiesRoot);
  const reading = await disk.tryReadText(path);
  if (reading.kind === 'missing') return { kind: 'readable', repos: new Map() };
  const file: PrimaryReposReading = reading.kind === 'text' ? parsePrimaryRepos(reading.text) : { kind: 'unreadable', detail: reading.detail };
  if (file.kind === 'readable') return file;
  return { kind: 'unreadable', warning: { text: 'Could not read the primary repos.', button: SHOW_OUTPUT, outputLine: pathFailureLine(path, file.detail) } };
}

/** What saving the primary repo of a Sub-task came to: saved, kept because the Sub-task already had an entry, or the notice. */
export type PrimaryRepoSaving = { kind: 'saved' } | { kind: 'kept' } | { kind: 'failed'; warning: Warning };

/**
 * Sets the primary repo of the Sub-task in the file of the state folder when it has no entry yet: an entry that is there never changes. The file is read again first, so a
 * change by hand since the last reading is kept. A file that cannot be read gives the read notice and is never written; the folder and the file are only created for an
 * entry to save.
 */
export async function savePrimaryRepo(disk: DiskPort, storiesRoot: string, subtaskKey: string, repo: string): Promise<PrimaryRepoSaving> {
  const reading = await readPrimaryRepos(disk, storiesRoot);
  if (reading.kind === 'unreadable') return { kind: 'failed', warning: reading.warning };
  if (reading.repos.has(subtaskKey)) return { kind: 'kept' };
  const path = primaryPath(storiesRoot);
  return disk.writeText(path, formatPrimaryRepos(new Map(reading.repos).set(subtaskKey, repo))).then(
    (): PrimaryRepoSaving => ({ kind: 'saved' }),
    (error: unknown): PrimaryRepoSaving => ({
      kind: 'failed',
      warning: { text: `Could not save the primary repo of ${subtaskKey}.`, button: SHOW_OUTPUT, outputLine: pathFailureLine(path, firstLineOf(error)) },
    }),
  );
}

/**
 * Takes out again the entry `savePrimaryRepo` just put, and leaves the other entries as the file has them now. It hands back the line for the output channel when that
 * fails; a file that cannot be read any more is not written.
 */
export async function takeBackPrimaryRepo(disk: DiskPort, storiesRoot: string, subtaskKey: string): Promise<string | undefined> {
  const reading = await readPrimaryRepos(disk, storiesRoot);
  if (reading.kind === 'unreadable') return reading.warning.outputLine;
  const next = new Map(reading.repos);
  next.delete(subtaskKey);
  const path = primaryPath(storiesRoot);
  return disk.writeText(path, formatPrimaryRepos(next)).then(
    () => undefined,
    (error: unknown) => pathFailureLine(path, firstLineOf(error)),
  );
}
