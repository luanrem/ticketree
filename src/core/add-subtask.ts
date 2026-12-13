import { readTypedKey, storyOfSubtask } from './add-story.ts';
import { firstLineOf } from './first-line.ts';
import { parseIssueKey } from './issue-key.ts';
import type { DiskPort } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Add existing Sub-task…` of the row `story`, which stays out of the command palette (DESIGN.md C3 and C4). */
export const ADD_EXISTING_SUBTASK = { command: 'ticketree.addExistingSubtask', title: 'Add existing Sub-task…' } as const;

/** The box of `Add existing Sub-task…` for the Story of this whole key (DESIGN.md C12): it opens empty, with no placeholder. */
export function addSubtaskBox(storyKey: string): { title: string; prompt: string; value: string } {
  return { title: `Add existing Sub-task to ${parseIssueKey(storyKey)?.shortKey ?? storyKey}`, prompt: 'Sub-task key or pull request URL', value: '' };
}

/** What the text typed in the box comes to: nothing (empty or only spaces), a text the box refuses, or the key, without the spaces around it and in capitals. */
export type SubtaskEntry = { kind: 'empty' } | { kind: 'invalid' } | { kind: 'key'; key: string };

/** Reads the text typed in the box of `Add existing Sub-task…`: ` acme-302 ` is the key `ACME-302`. */
export function readSubtaskEntry(text: string): SubtaskEntry {
  const typed = readTypedKey(text);
  return typed.kind === 'notAKey' ? { kind: 'invalid' } : typed;
}

/** What the box takes and the extension registers. */
export type SubtaskChoice = { kind: 'key'; key: string };

/** What is taken where a Sub-task would be registered, as known when the box opens. */
export interface SubtaskTaken {
  /** The whole key of each Story of the last reading of the tree. */
  storyKeys: readonly string[];
  /** The whole keys of the Sub-tasks of each Story of the last reading, by the whole key of the Story, in the order of the tree. */
  subtaskKeys: ReadonlyMap<string, readonly string[]>;
  /** The names of the folders of `Other folders` in the last reading, as on the disk. */
  otherFolders: readonly string[];
  /** The names of the folders inside the folder of the Story the box is for, as on the disk: a hidden one, whose issue file names another parent, is only seen here. */
  storyFolders: readonly string[];
}

/** Why the key cannot be registered in this Story, or undefined when it can: the first rule that holds, in the order of DESIGN.md C12. Capitals do not count. */
export function subtaskKeyError(key: string, storyKey: string, taken: SubtaskTaken): string | undefined {
  const same = (name: string): boolean => name.toUpperCase() === key;
  if (same(storyKey)) return `${key} is the Story itself.`;
  if (taken.subtaskKeys.get(storyKey)?.some(same) === true) return `${key} is already in this Story.`;
  const otherStory = storyOfSubtask(key, taken.subtaskKeys);
  if (otherStory !== undefined) return `${key} is already in Story ${parseIssueKey(otherStory)?.shortKey ?? otherStory}.`;
  if (taken.storyKeys.some(same)) return `${key} is a Story.`;
  if (taken.otherFolders.some(same)) return `${key} already exists in Other folders.`;
  if (taken.storyFolders.some(same)) return `${key} already has a folder in this Story.`;
  return undefined;
}

/** What the last reading of the tree knows is taken: all of `SubtaskTaken` but the folders inside the Story, which are listed when the box opens. */
export type LastReadingTaken = Omit<SubtaskTaken, 'storyFolders'>;

/**
 * What is taken where a Sub-task of this Story would be registered: the last reading of the tree, and the folders inside the folder of the Story, listed now. A listing
 * that fails leaves the last reading alone to refuse by, and hands back the line for the output channel: the creation still fails on a name already there.
 */
export async function readSubtaskTaken(disk: DiskPort, storiesRoot: string, storyKey: string, last: LastReadingTaken): Promise<{ taken: SubtaskTaken; outputLine: string | undefined }> {
  const path = `${storiesRoot}/${storyKey}`;
  return disk.list(path).then(
    (entries) => ({ taken: { ...last, storyFolders: entries.filter((entry) => entry.kind === 'directory').map((entry) => entry.name) }, outputLine: undefined }),
    (error: unknown) => ({ taken: { ...last, storyFolders: [] }, outputLine: `${path}: ${firstLineOf(error)}` }),
  );
}

/** Why the box of `Add existing Sub-task…` refuses this text, or undefined when it takes it. Nothing typed is taken: it closes the box as Esc does. */
export function addSubtaskError(text: string, storyKey: string, taken: SubtaskTaken): string | undefined {
  const entry = readSubtaskEntry(text);
  if (entry.kind === 'invalid') return 'Type an issue key or a pull request URL.';
  return entry.kind === 'key' ? subtaskKeyError(entry.key, storyKey, taken) : undefined;
}

/** What to register for the answer of the box, or undefined to register nothing: Esc (undefined), nothing typed, or a text the box refuses. */
export function subtaskToAdd(answer: string | undefined): SubtaskChoice | undefined {
  if (answer === undefined) return undefined;
  const entry = readSubtaskEntry(answer);
  return entry.kind === 'key' ? entry : undefined;
}

/** What registering a Sub-task came to: its folder created, or the notice to show (DESIGN.md C11). */
export type AddSubtaskResult = { kind: 'created'; key: string } | { kind: 'warning'; warning: Warning };

/**
 * Registers the Sub-task in the Story: creates its empty folder inside the folder of the Story. A name already there fails, and so does a folder of the Story that is
 * gone: it is never created again, so nothing half done is left.
 */
export async function addExistingSubtask(disk: DiskPort, storiesRoot: string, storyKey: string, choice: SubtaskChoice): Promise<AddSubtaskResult> {
  const path = `${storiesRoot}/${storyKey}/${choice.key}`;
  return disk.createFolder(path, { parents: false }).then(
    (): AddSubtaskResult => ({ kind: 'created', key: choice.key }),
    (error: unknown): AddSubtaskResult => ({
      kind: 'warning',
      warning: { text: `Could not create the folder of ${choice.key}.`, button: SHOW_OUTPUT, outputLine: `${path}: ${firstLineOf(error)}` },
    }),
  );
}
