import type { DiskPort } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The colors of a Story, in the order the table "Próprias" of DESIGN.md gives them. */
export const STORY_COLORS = ['blue', 'purple', 'teal', 'pink'] as const;
export type StoryColor = (typeof STORY_COLORS)[number];

const COLOR_IDS: Record<StoryColor, string> = {
  blue: 'ticketree.storyBlue',
  purple: 'ticketree.storyPurple',
  teal: 'ticketree.storyTeal',
  pink: 'ticketree.storyPink',
};

/** The id of the theme color that `contributes.colors` of the manifest declares for a Story color. */
export function storyColorId(color: StoryColor): string {
  return COLOR_IDS[color];
}

/** The file of the colors, inside the state folder. */
const COLORS_FILE = 'story-colors.json';
const COLORS_FILE_VERSION = 1;

function isStoryColor(value: unknown): value is StoryColor {
  return STORY_COLORS.some((color) => color === value);
}

/**
 * The color of each Story of the reading. A Story with a color in `known` keeps it, whatever the other Stories have.
 * A Story without one gets, in the order of `storyKeys`, the first color no Story of the reading uses; with the four in use,
 * the least used, and the first of the table among those that tie. Only the Stories of the reading count and come back.
 */
export function giveStoryColors(storyKeys: readonly string[], known: ReadonlyMap<string, StoryColor>): Map<string, StoryColor> {
  const colors = new Map<string, StoryColor>();
  const uses = new Map<StoryColor, number>(STORY_COLORS.map((color) => [color, 0]));
  for (const key of storyKeys) {
    const color = known.get(key);
    if (color !== undefined) {
      colors.set(key, color);
      uses.set(color, (uses.get(color) ?? 0) + 1);
    }
  }
  for (const key of storyKeys) {
    if (colors.has(key)) continue;
    const least = Math.min(...uses.values());
    // Free colors have 0 uses, so the least used is the first free one while there is one.
    const color = STORY_COLORS.find((candidate) => uses.get(candidate) === least) ?? STORY_COLORS[0];
    colors.set(key, color);
    uses.set(color, (uses.get(color) ?? 0) + 1);
  }
  return colors;
}

/** What the text of the file of colors says: its colors, or why it cannot be read (one line). */
export type StoryColorsReading = { kind: 'readable'; colors: Map<string, StoryColor> } | { kind: 'unreadable'; detail: string };

/** Reads the text of the file of colors. A file the extension does not understand is unreadable, never partly read. */
export function parseStoryColors(text: string): StoryColorsReading {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: 'unreadable', detail: `not valid JSON: ${(error instanceof Error ? error.message : String(error)).split('\n')[0]}` };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { kind: 'unreadable', detail: 'not a JSON object' };
  const { version, colors } = data as { version?: unknown; colors?: unknown };
  if (version !== COLORS_FILE_VERSION) return { kind: 'unreadable', detail: `unknown version ${JSON.stringify(version) ?? 'missing'}` };
  if (typeof colors !== 'object' || colors === null || Array.isArray(colors)) return { kind: 'unreadable', detail: '"colors" is not an object' };
  const read = new Map<string, StoryColor>();
  for (const [key, color] of Object.entries(colors)) {
    if (!isStoryColor(color)) return { kind: 'unreadable', detail: `the color of ${key} is not one of ${STORY_COLORS.join(', ')}` };
    read.set(key, color);
  }
  return { kind: 'readable', colors: read };
}

/** The text of the file of colors. */
export function formatStoryColors(colors: ReadonlyMap<string, StoryColor>): string {
  return `${JSON.stringify({ version: COLORS_FILE_VERSION, colors: Object.fromEntries(colors) }, null, 2)}\n`;
}

/** The result of reading and giving the colors of the Stories. */
export interface ResolvedColors {
  /** The color of each Story of the reading. */
  colors: Map<string, StoryColor>;
  /** The colors given so far in this window, for the next reading: they hold when the file cannot be saved or read. */
  remembered: Map<string, StoryColor>;
  warnings: Warning[];
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '';
}

/**
 * Gives the Stories their colors from the file in the state folder (`storiesRoot/.ticketree`), `remembered` and the table, and saves
 * what is new. The file and its folder are only created when there is a color to save; a file that cannot be read is never
 * written, so what it holds stays as it was.
 */
export async function resolveStoryColors(disk: DiskPort, storiesRoot: string, storyKeys: readonly string[], remembered: ReadonlyMap<string, StoryColor>): Promise<ResolvedColors> {
  if (storyKeys.length === 0) return { colors: new Map(), remembered: new Map(remembered), warnings: [] };

  const path = `${storiesRoot}/.ticketree/${COLORS_FILE}`;
  const warnings: Warning[] = [];
  const reading = await disk.tryReadText(path);
  let file: StoryColorsReading = { kind: 'readable', colors: new Map() };
  if (reading.kind === 'text') file = parseStoryColors(reading.text);
  else if (reading.kind === 'failed') file = { kind: 'unreadable', detail: reading.detail };
  if (file.kind === 'unreadable') warnings.push({ text: 'Could not read the Story colors.', button: SHOW_OUTPUT, outputLine: `${path}: ${file.detail}` });

  const saved = file.kind === 'readable' ? file.colors : new Map<string, StoryColor>();
  // The file says what was saved; what this window gave and could not save fills in what the file lacks.
  const colors = giveStoryColors(storyKeys, new Map([...remembered, ...saved]));
  const next = new Map([...remembered, ...colors]);

  if (file.kind === 'readable') {
    const toSave = new Map([...saved, ...colors]);
    if (toSave.size > saved.size) {
      await disk.writeText(path, formatStoryColors(toSave)).catch((error: unknown) => {
        warnings.push({ text: 'Could not save the Story colors.', button: SHOW_OUTPUT, outputLine: `${path}: ${firstLine(error)}` });
      });
    }
  }
  return { colors, remembered: next, warnings };
}
