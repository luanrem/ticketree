/** The file of what the extension wrote in the settings of VS Code, inside the state folder. */
export const VSCODE_SETTINGS_FILE = 'vscode-settings.json';
const FILE_VERSION = 1;

/** What the text of the file says: the label entries the extension wrote, or why it cannot be read (one line). */
export type VscodeSettingsReading = { kind: 'readable'; customLabels: Map<string, string> } | { kind: 'unreadable'; detail: string };

/** Reads the text of the file. A file the extension does not understand is unreadable, never partly read. */
export function parseVscodeSettings(text: string): VscodeSettingsReading {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return { kind: 'unreadable', detail: `not valid JSON: ${((error instanceof Error ? error.message : String(error)).split('\n')[0]) ?? ''}` };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { kind: 'unreadable', detail: 'not a JSON object' };
  const { version, customLabels } = data as { version?: unknown; customLabels?: unknown };
  if (version !== FILE_VERSION) return { kind: 'unreadable', detail: `unknown version ${JSON.stringify(version) ?? 'missing'}` };
  if (typeof customLabels !== 'object' || customLabels === null || Array.isArray(customLabels)) return { kind: 'unreadable', detail: '"customLabels" is not an object' };
  const read = new Map<string, string>();
  for (const [pattern, value] of Object.entries(customLabels)) {
    if (typeof value !== 'string') return { kind: 'unreadable', detail: `the value of ${pattern} is not text` };
    read.set(pattern, value);
  }
  return { kind: 'readable', customLabels: read };
}

/** The text of the file. */
export function formatVscodeSettings(customLabels: ReadonlyMap<string, string>): string {
  return `${JSON.stringify({ version: FILE_VERSION, customLabels: Object.fromEntries(customLabels) }, null, 2)}\n`;
}
