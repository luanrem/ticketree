import { firstLineOf } from './first-line.ts';
import { isObject } from './is-object.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskPort } from './ports.ts';
import { stateDir } from './state-dir.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The typed titles read, by the whole key of the Story or of the Sub-task. A title that is `""` is kept, and counts as no title. */
export type Titles = ReadonlyMap<string, string>;

/** The command of the item `Set title…` of the menu of the rows `story` and `subtask`; it takes the row, and is not in the palette (DESIGN.md C4 and C14). */
export const SET_TITLE = { command: 'ticketree.setTitle', title: 'Set title…' } as const;

/** What `Set title…` of a row needs: the whole key the title is saved under, and the short key the box is titled with. */
export interface SetTitleTarget {
  key: string;
  shortKey: string;
}

/** The file of the typed titles, inside the state folder. */
const TITLES_FILE = 'titles.json';
const TITLES_FILE_VERSION = 1;

/** What the text of the file of the titles says: its titles, or why it cannot be read (one line). */
export type TitlesReading = { kind: 'readable'; titles: Map<string, string> } | { kind: 'unreadable'; detail: string };

/** Reads the text of the file of the titles. A file the extension does not understand is unreadable, never partly read. */
export function parseTitles(text: string): TitlesReading {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: 'unreadable', detail: `not valid JSON: ${firstLineOf(error)}` };
  }
  if (!isObject(data)) return { kind: 'unreadable', detail: 'not a JSON object' };
  const { version, titles } = data;
  if (version !== TITLES_FILE_VERSION) return { kind: 'unreadable', detail: `unknown version ${JSON.stringify(version) ?? 'missing'}` };
  if (!isObject(titles)) return { kind: 'unreadable', detail: '"titles" is not an object' };
  const read = new Map<string, string>();
  for (const [key, title] of Object.entries(titles)) {
    if (typeof title !== 'string') return { kind: 'unreadable', detail: `the title of ${key} is not text` };
    // Kept without the spaces around it, as the box of `Set title…` saves it, so a file edited by hand shows the same title.
    read.set(key, title.trim());
  }
  return { kind: 'readable', titles: read };
}

/** The text of the file of the titles. */
export function formatTitles(titles: Titles): string {
  return `${JSON.stringify({ version: TITLES_FILE_VERSION, titles: Object.fromEntries(titles) }, null, 2)}\n`;
}

/** The titles of the file in the state folder: a file that is not there is no titles; one that cannot be read gives the read notice. */
export type TitlesFile = { kind: 'readable'; titles: Map<string, string> } | { kind: 'unreadable'; warning: Warning };

function titlesPath(storiesRoot: string): string {
  return `${storiesRoot}/${stateDir}/${TITLES_FILE}`;
}

/** Reads the typed titles from the state folder (`storiesRoot/.ticketree`). It never writes: a file that cannot be read stays as it was. */
export async function readTitles(disk: DiskPort, storiesRoot: string): Promise<TitlesFile> {
  const path = titlesPath(storiesRoot);
  const reading = await disk.tryReadText(path);
  if (reading.kind === 'missing') return { kind: 'readable', titles: new Map() };
  const file: TitlesReading = reading.kind === 'text' ? parseTitles(reading.text) : { kind: 'unreadable', detail: reading.detail };
  if (file.kind === 'readable') return file;
  return { kind: 'unreadable', warning: { text: 'Could not read the titles.', button: SHOW_OUTPUT, outputLine: pathFailureLine(path, file.detail) } };
}

/** What the box of `Set title…` shows (DESIGN.md C12). There is no placeholder: it comes empty, with no hint, when the key has no typed title. */
export interface TitleBox {
  title: string;
  prompt: string;
  value: string;
}

/** The box of `Set title…` of this Story or Sub-task, filled with the typed title it has. */
export function titleBox(target: SetTitleTarget, current: string | undefined): TitleBox {
  return { title: `Set title of ${target.shortKey}`, prompt: `Title shown for ${target.key}. Empty removes it.`, value: current ?? '' };
}

/**
 * Saves what the box of `Set title…` took as the typed title of the key, without the spaces around it, and removes it when nothing is left; it hands back the notice when that fails.
 * The file is read again first, so a change by hand since the last reading is kept, and only the key of the click changes: the other entries are written as the reading gave them,
 * those of folders that are gone too. A file that cannot be read gives the read notice and is never written; the folder and the file are only created for a title to save.
 */
export async function saveTitle(disk: DiskPort, storiesRoot: string, key: string, text: string): Promise<Warning | undefined> {
  const reading = await readTitles(disk, storiesRoot);
  if (reading.kind === 'unreadable') return reading.warning;
  const title = text.trim();
  // Removing a title the file does not have changes nothing, so a missing file is not created for it.
  if (title === '' && !reading.titles.has(key)) return undefined;
  const next = new Map(reading.titles);
  if (title === '') next.delete(key);
  else next.set(key, title);
  const path = titlesPath(storiesRoot);
  return disk.writeText(path, formatTitles(next)).then(
    () => undefined,
    (error: unknown): Warning => ({ text: 'Could not save the title.', button: SHOW_OUTPUT, outputLine: pathFailureLine(path, firstLineOf(error)) }),
  );
}
