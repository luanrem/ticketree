import { firstLineOf } from './first-line.ts';
import { isObject } from './is-object.ts';
import { pathFailureLine } from './output-lines.ts';
import type { DiskPort } from './ports.ts';
import { stateDir } from './state-dir.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The typed titles read, by the whole key of the Story or of the Sub-task. A title that is `""` is kept, and counts as no title. */
export type Titles = ReadonlyMap<string, string>;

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
