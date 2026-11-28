import type { DiskPort } from './ports.ts';
import { stateDir, type StoriesModel } from './stories.ts';
import { formatVscodeSettings, parseVscodeSettings, VSCODE_SETTINGS_FILE } from './vscode-settings-file.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The setting that holds the label entries; the notices name it in the output channel. */
export const LABEL_PATTERNS_SETTING = 'workbench.editor.customLabels.patterns';

/** What the plan of the label entries starts from. */
export interface TabLabelsInput {
  model: StoriesModel;
  /** The name of the first folder of the workspace, which a relative pattern starts with. */
  workspaceName: string;
  /** The value of `ticketree.storiesFolder`. */
  storiesFolder: string;
  /** The value of the setting at the level of the workspace, as it is; undefined when the workspace does not set it. */
  current: unknown;
  /** The entries the extension wrote and has not seen changed: the pattern and the value it wrote. */
  registered: ReadonlyMap<string, string>;
}

/** What to write, and whether it is worth writing. */
export interface TabLabelsPlan {
  /** The new value of the setting at the level of the workspace; undefined when no entry is left, which clears the setting. Only to be written when `settingsChanged`. */
  patterns: Record<string, unknown> | undefined;
  /** The entries of the extension after the reading. */
  registry: Map<string, string>;
  settingsChanged: boolean;
  registryChanged: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sameEntries(a: ReadonlyMap<string, unknown>, b: ReadonlyMap<string, unknown>): boolean {
  return a.size === b.size && [...a].every(([key, value]) => b.has(key) && Object.is(b.get(key), value));
}

/** The entry each worktree should have: the pattern for every file inside it, and the label that gives. */
function wantedEntries(input: TabLabelsInput): Map<string, string> {
  const wanted = new Map<string, string>();
  for (const story of input.model.stories) {
    for (const subtask of story.subtasks) {
      if (!subtask.worktree) continue;
      const pattern = `${input.workspaceName}/${input.storiesFolder}/${story.key.key}/${subtask.key.key}/${subtask.worktree.name}/**`;
      wanted.set(pattern, `\${filename}.\${extname} · ${subtask.key.shortKey}`);
    }
  }
  return wanted;
}

/**
 * The label entries after this reading. An entry is the extension's only while the setting has the value the extension wrote; one
 * changed by hand becomes the user's and is forgotten, and the user's entries, even for the folder of a worktree, are never touched.
 */
export function planTabLabels(input: TabLabelsInput): TabLabelsPlan {
  // A value that is not an object is not something the extension can add to without losing it.
  if (input.current !== undefined && !isPlainObject(input.current)) {
    return { patterns: undefined, registry: new Map(input.registered), settingsChanged: false, registryChanged: false };
  }
  const base = input.current ?? {};
  const wanted = wantedEntries(input);
  const next: Record<string, unknown> = { ...base };
  const registry = new Map<string, string>();

  for (const [pattern, written] of input.registered) {
    const want = wanted.get(pattern);
    if (!Object.hasOwn(next, pattern)) {
      // Deleted by hand while the worktree is there: it comes back. With the worktree gone, there is nothing to take out.
      if (want !== undefined) {
        next[pattern] = want;
        registry.set(pattern, want);
      }
    } else if (next[pattern] === written) {
      if (want === undefined) delete next[pattern];
      else {
        next[pattern] = want;
        registry.set(pattern, want);
      }
    }
    // Any other value was put there by the user: the entry is theirs and the extension forgets it.
  }
  for (const [pattern, want] of wanted) {
    if (input.registered.has(pattern) || Object.hasOwn(next, pattern)) continue;
    next[pattern] = want;
    registry.set(pattern, want);
  }

  const settingsChanged = !sameEntries(new Map(Object.entries(base)), new Map(Object.entries(next)));
  return {
    patterns: Object.keys(next).length === 0 ? undefined : next,
    registry,
    settingsChanged,
    registryChanged: !sameEntries(input.registered, registry),
  };
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '';
}

/**
 * Gives each worktree its label entry and takes out the entries of the worktrees that are gone. The registry of the state folder
 * (`storiesRoot/.ticketree`) is saved first and the setting after, through `saveSettings`: if the second fails, the next reading
 * finds an entry registered and missing, and writes it again. Neither is written when it would not change. A registry the extension
 * cannot read is left as it is, and so is the setting, because it cannot tell which entries are its own. It never rejects: what
 * fails comes back as a notice.
 */
export async function syncTabLabels(disk: DiskPort, storiesRoot: string, input: Omit<TabLabelsInput, 'registered'>, saveSettings: (patterns: Record<string, unknown> | undefined) => Promise<void>): Promise<Warning[]> {
  const path = `${storiesRoot}/${stateDir}/${VSCODE_SETTINGS_FILE}`;
  const notRead = (detail: string): Warning[] => [{ text: 'Could not read the tab labels.', button: SHOW_OUTPUT, outputLine: `${path}: ${detail}` }];
  const notSaved = (what: string, error: unknown): Warning[] => [{ text: 'Could not save the tab labels.', button: SHOW_OUTPUT, outputLine: `${what}: ${firstLine(error)}` }];

  try {
    const reading = await disk.tryReadText(path);
    if (reading.kind === 'failed') return notRead(reading.detail);
    const file = reading.kind === 'text' ? parseVscodeSettings(reading.text) : { kind: 'readable' as const, customLabels: new Map<string, string>() };
    if (file.kind === 'unreadable') return notRead(file.detail);

    const plan = planTabLabels({ ...input, registered: file.customLabels });
    if (plan.registryChanged) {
      // Without the registry, an entry written to the setting would count as the user's at the next reading.
      try {
        await disk.writeText(path, formatVscodeSettings(plan.registry));
      } catch (error) {
        return notSaved(path, error);
      }
    }
    if (plan.settingsChanged) {
      try {
        await saveSettings(plan.patterns);
      } catch (error) {
        return notSaved(LABEL_PATTERNS_SETTING, error);
      }
    }
    return [];
  } catch (error) {
    // Nothing above is expected to throw; if it does, the user hears of it instead of the reading going down with it.
    return notSaved(path, error);
  }
}
