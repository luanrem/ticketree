import { firstLineOf } from './first-line.ts';
import { parseIssueKey } from './issue-key.ts';
import type { DiskPort } from './ports.ts';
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

/** Why the box of `Add a Story…` refuses this text, or undefined when it takes it. An empty text is taken: it closes the box and adds nothing. */
export function addStoryError(text: string): string | undefined {
  return readTypedKey(text).kind === 'notAKey' ? 'Not an issue key. Example: ACME-400.' : undefined;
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
    (error: unknown): Warning => ({ text: `Could not create the Story ${key}.`, button: SHOW_OUTPUT, outputLine: `${path}: ${firstLineOf(error)}` }),
  );
}
