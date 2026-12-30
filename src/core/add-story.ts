import { firstLineOf } from './first-line.ts';
import { parseIssueKey } from './issue-key.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskEntry, DiskPort } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Add a Story…` in the title of the view `Stories`, which the command palette offers too (DESIGN.md C2 and C3). */
export const ADD_STORY = { command: 'ticketree.addStory', title: 'Add a Story…' } as const;

/** The box of `Add a Story…` (DESIGN.md C12): it opens empty, with no placeholder. */
export const ADD_STORY_BOX = { title: 'Add a Story', prompt: 'Story key, like ACME-400', value: '' } as const;

/** What the text typed in a box comes to, without the spaces around it and in capitals: nothing, a text that is no issue key, or the key. */
export type TypedKey = { kind: 'empty' } | { kind: 'notAKey' } | { kind: 'key'; key: string };

/** Reads the text typed in a box as an issue key: ` acme-400 ` is `ACME-400`. */
export function readTypedKey(text: string): TypedKey {
  const typed = text.trim().toUpperCase();
  if (typed === '') return { kind: 'empty' };
  const key = parseIssueKey(typed);
  return key === undefined ? { kind: 'notAKey' } : { kind: 'key', key: key.key };
}

/** What is taken where a Story would be added, as known when the box opens. */
export interface TakenNames {
  /** The first level of the Stories folder, folders and files; undefined when it could not be listed. */
  entries: readonly DiskEntry[] | undefined;
  /** The whole key of each Story of the last reading of the tree. */
  storyKeys: readonly string[];
  /** The whole keys of the Sub-tasks of each Story of the last reading, by the whole key of the Story, in the order of the tree. */
  subtaskKeys: ReadonlyMap<string, readonly string[]>;
}

/** The whole key of the Story this key is a Sub-task of, the first in the order of the tree; undefined when it is no Sub-task. */
export function storyOfSubtask(key: string, subtaskKeys: ReadonlyMap<string, readonly string[]>): string | undefined {
  for (const [storyKey, keys] of subtaskKeys) if (keys.includes(key)) return storyKey;
  return undefined;
}

/** Why the key is taken, or undefined when it is free: the first rule that holds of a Story, a file, another folder and a Sub-task, in this order (DESIGN.md C12). */
function takenError(key: string, taken: TakenNames): string | undefined {
  // With no listing, the Stories of the last reading are all the first level known.
  const entries = taken.entries ?? taken.storyKeys.map((name): DiskEntry => ({ name, kind: 'directory', link: false }));
  // A name in other capitals counts too: on the disk of a Mac it is the same folder.
  const same = entries.filter((entry) => entry.name.toUpperCase() === key);
  if (same.some((entry) => entry.kind === 'directory' && taken.storyKeys.includes(entry.name))) return `${key} already exists.`;
  const sameFile = same.find((entry) => entry.kind === 'file');
  if (sameFile !== undefined) return `${sameFile.name} already exists.`;
  const sameFolder = same.find((entry) => entry.kind === 'directory');
  if (sameFolder !== undefined) return `${sameFolder.name} already exists in Other folders.`;
  const storyKey = storyOfSubtask(key, taken.subtaskKeys);
  return storyKey === undefined ? undefined : `${key} is already in Story ${parseIssueKey(storyKey)?.shortKey ?? storyKey}.`;
}

/** Why the box of `Add a Story…` refuses this text, or undefined when it takes it: a text that is no key, or a key taken. An empty text is taken: it closes the box and adds nothing. */
export function addStoryError(text: string, taken: TakenNames): string | undefined {
  const typed = readTypedKey(text);
  if (typed.kind === 'notAKey') return 'Not an issue key. Example: ACME-400.';
  return typed.kind === 'key' ? takenError(typed.key, taken) : undefined;
}

/** The key of the Story to add for the answer of the box, or undefined to add nothing: Esc (undefined), an empty text, or a text that is no key. */
export function storyToAdd(answer: string | undefined): string | undefined {
  if (answer === undefined) return undefined;
  const typed = readTypedKey(answer);
  return typed.kind === 'key' ? typed.key : undefined;
}

/**
 * Creates the empty folder of the Story in the Stories folder, and the Stories folder when it is not there, and hands back the notice when that fails (DESIGN.md C11).
 * A name already there, folder or file, fails too: what another program created between the box and the Enter is never taken over.
 */
export async function createStory(disk: DiskPort, storiesRoot: string, key: string): Promise<Warning | undefined> {
  const path = `${storiesRoot}/${key}`;
  return disk.createFolder(path).then(
    () => undefined,
    (error: unknown): Warning => ({ text: `Could not create the Story ${key}.`, button: SHOW_OUTPUT, outputLine: pathFailureLine(path, firstLineOf(error)) }),
  );
}
