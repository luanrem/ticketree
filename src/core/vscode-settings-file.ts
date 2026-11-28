/** The file of what the extension wrote in the settings of VS Code, inside the state folder. */
export const VSCODE_SETTINGS_FILE = 'vscode-settings.json';
const FILE_VERSION = 1;

/**
 * What the text of the file says: the label entries and the lock entries the extension wrote, or why it cannot be read (one line).
 * A file with no `readonlyInclude`, as the tab labels wrote it before the locks, has no lock registered.
 */
export type VscodeSettingsReading =
  | { kind: 'readable'; customLabels: Map<string, string>; readonlyInclude: Map<string, boolean> }
  | { kind: 'unreadable'; detail: string };

/** Reads the text of the file. A file the extension does not understand is unreadable, never partly read. */
export function parseVscodeSettings(text: string): VscodeSettingsReading {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: 'unreadable', detail: `not valid JSON: ${((error instanceof Error ? error.message : String(error)).split('\n')[0]) ?? ''}` };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { kind: 'unreadable', detail: 'not a JSON object' };
  const { version, customLabels, readonlyInclude } = data as { version?: unknown; customLabels?: unknown; readonlyInclude?: unknown };
  if (version !== FILE_VERSION) return { kind: 'unreadable', detail: `unknown version ${JSON.stringify(version) ?? 'missing'}` };
  if (typeof customLabels !== 'object' || customLabels === null || Array.isArray(customLabels)) return { kind: 'unreadable', detail: '"customLabels" is not an object' };
  const read = new Map<string, string>();
  for (const [pattern, value] of Object.entries(customLabels)) {
    if (typeof value !== 'string') return { kind: 'unreadable', detail: `the value of ${pattern} is not text` };
    read.set(pattern, value);
  }
  const locks = new Map<string, boolean>();
  if (readonlyInclude !== undefined) {
    if (typeof readonlyInclude !== 'object' || readonlyInclude === null || Array.isArray(readonlyInclude)) return { kind: 'unreadable', detail: '"readonlyInclude" is not an object' };
    for (const [pattern, value] of Object.entries(readonlyInclude)) {
      if (typeof value !== 'boolean') return { kind: 'unreadable', detail: `the value of ${pattern} is not true or false` };
      locks.set(pattern, value);
    }
  }
  return { kind: 'readable', customLabels: read, readonlyInclude: locks };
}

/** The text of the file. */
export function formatVscodeSettings(customLabels: ReadonlyMap<string, string>, readonlyInclude: ReadonlyMap<string, boolean>): string {
  const data = { version: FILE_VERSION, customLabels: Object.fromEntries(customLabels), readonlyInclude: Object.fromEntries(readonlyInclude) };
  return `${JSON.stringify(data, null, 2)}\n`;
}
