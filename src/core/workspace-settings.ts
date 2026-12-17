import { firstLineOf } from './first-line.ts';
import type { DiskPort } from './ports.ts';
import { planReferenceLocks, READONLY_INCLUDE_SETTING } from './reference-locks.ts';
import type { ReferenceFindings } from './reference-repos.ts';
import { stateDir, type StoriesModel } from './stories.ts';
import { LABEL_PATTERNS_SETTING, planTabLabels } from './tab-labels.ts';
import { formatVscodeSettings, parseVscodeSettings, VSCODE_SETTINGS_FILE, type VscodeSettingsReading } from './vscode-settings-file.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** What the plan of the two settings starts from: the last reading of each side, and what the settings hold now. */
export interface WorkspaceSettingsInput {
  /** The last reading of the Stories folder; undefined when it failed or has not happened. */
  stories: StoriesModel | undefined;
  /** The last reading of the Reference list; undefined when it failed or has not happened. */
  references: ReferenceFindings | undefined;
  /** The name of the first folder of the workspace, which a relative pattern starts with. */
  workspaceName: string;
  /** The value of `ticketree.storiesFolder`, relative to the root of the workspace. */
  storiesFolder: string;
  /** The Stories folder whose registry the extension used last, as `storiesFolder` was then; undefined when it never kept one. */
  ownedEntriesFolder: string | undefined;
  /** The value of `workbench.editor.customLabels.patterns` at the level of the workspace, as it is. */
  labels: unknown;
  /** The value of `files.readonlyInclude` at the level of the workspace, as it is. */
  locks: unknown;
}

/** How the two settings are written, at the level of the workspace. undefined clears the setting. */
export interface SettingsSaver {
  saveLabels(patterns: Record<string, unknown> | undefined): Promise<void>;
  saveLocks(entries: Record<string, unknown> | undefined): Promise<void>;
  /**
   * Asked right after a setting was refused: the absolute path of the settings file of the workspace when it is open with unsaved
   * changes, and undefined otherwise. The text of the error does not say it: VS Code gives it in the language of the user.
   */
  unsavedSettingsFile(): string | undefined;
}

/** What a run of the sync did: the notices, whether the extension must now wait for the settings file to be saved, and the folder of the registry to keep from now on. */
export interface SettingsSync {
  warnings: Warning[];
  waitsForSave: boolean;
  ownedEntriesFolder: string | undefined;
}

/** The key of the `workspaceState` that keeps the Stories folder whose registry the extension uses. */
export const OWNED_ENTRIES_FOLDER_KEY = 'ticketree.ownedEntriesFolder';

/** What asks for a write of the settings: a reading of the Stories folder or of the Reference, or the save of the settings file. */
export type SettingsTrigger = 'reading' | 'file saved';

/**
 * Whether the settings are written now. While it waits for the settings file to be saved nothing is written, not even the registry,
 * until the file is saved, or until a reading finds it is no longer unsaved (closed without saving, changes undone). Outside the wait,
 * a reading writes and the save of the file has nothing to try again.
 */
export function shouldWriteSettings(state: { waiting: boolean; trigger: SettingsTrigger; fileUnsaved: boolean }): boolean {
  if (state.trigger === 'file saved') return state.waiting;
  return !(state.waiting && state.fileUnsaved);
}

const notRead = (path: string, detail: string): Warning[] => [
  { text: 'Could not read the tab labels.', button: SHOW_OUTPUT, outputLine: `${path}: ${detail}` },
  { text: 'Could not read the Reference locks.', button: SHOW_OUTPUT, outputLine: `${path}: ${detail}` },
];

const unsavedSettings = (file: string): Warning => ({ text: 'Could not save the workspace settings. Save .vscode/settings.json and Ticketree tries again.', button: SHOW_OUTPUT, outputLine: `${file}: unsaved changes` });

const notSavedLabels = (what: string, error: unknown): Warning => ({ text: 'Could not save the tab labels.', button: SHOW_OUTPUT, outputLine: `${what}: ${firstLineOf(error)}` });
const notSavedLocks = (what: string, error: unknown): Warning => ({ text: 'Could not save the Reference locks.', button: SHOW_OUTPUT, outputLine: `${what}: ${firstLineOf(error)}` });

/** The registry of a folder as it is on the disk: what it holds, missing, or why it cannot be read (one line). */
type RegistryReading = VscodeSettingsReading | { kind: 'missing' };

async function readRegistry(disk: DiskPort, path: string): Promise<RegistryReading> {
  const reading = await disk.tryReadText(path);
  if (reading.kind === 'failed') return { kind: 'unreadable', detail: reading.detail };
  if (reading.kind === 'missing') return { kind: 'missing' };
  return parseVscodeSettings(reading.text);
}

const registryPath = (folder: string): string => `${folder}/${stateDir}/${VSCODE_SETTINGS_FILE}`;

/**
 * Gives each worktree and each Reference its entries in the two settings (tab labels and locks) and takes out the entries of what is
 * gone. The registry of the state folder (`{Stories folder}/.ticketree`) holds both and is saved first, once, and the settings after, one
 * at a time, through `save`: if a setting fails, the next reading finds its entry registered and missing, and writes it again.
 * Nothing is written when it would not change. A registry the extension cannot read is left as it is, and so are both settings,
 * because it cannot tell which entries are its own. A side that was not read keeps the entries it had. With no Stories folder (missing,
 * or a file with its name) nothing is written, neither the state folder nor the settings, so the first run asks before the folder is
 * there; the settings keep what they hold, because without the registry it cannot tell which entries are its own. It never rejects:
 * what fails comes back as notices.
 *
 * The registry follows the Stories folder. When the folder the extension kept (`ownedEntriesFolder`) is another than the Stories folder
 * now, the registry of the kept folder is joined to the one of the folder now, the kept one winning where both have the same pattern, and
 * the join is saved in the folder now even when the plan does not change it; the file of the kept folder is never written. The folder
 * to keep from now on becomes the folder now only once its registry is right: saved, or with nothing to save. Carrying the registry is
 * quiet; only what fails gives notices.
 *
 * A setting that is refused while the settings file of the workspace is open with unsaved changes is not a failure of its own: it is one
 * notice for both settings, the other setting is not tried, and the result says to wait for the file to be saved.
 */
export async function syncWorkspaceSettings(disk: DiskPort, workspaceRoot: string, input: WorkspaceSettingsInput, save: SettingsSaver): Promise<SettingsSync> {
  const kept = input.ownedEntriesFolder;
  const unchanged = (warnings: Warning[]): SettingsSync => ({ warnings, waitsForSave: false, ownedEntriesFolder: kept });
  // With nothing read, every entry stays as it is: there is nothing to plan, and the file need not be read.
  if (input.stories === undefined && input.references === undefined) return unchanged([]);
  const storiesRoot = `${workspaceRoot}/${input.storiesFolder}`;
  const path = registryPath(storiesRoot);

  try {
    const reading = await readRegistry(disk, path);
    if (reading.kind === 'unreadable') return unchanged(notRead(path, reading.detail));
    // The Stories folder can only be missing when the registry is.
    if (reading.kind === 'missing' && !(await disk.isDirectory(storiesRoot))) return unchanged([]);
    let file = reading.kind === 'readable' ? reading : { customLabels: new Map<string, string>(), readonlyInclude: new Map<string, boolean>() };

    // With nothing kept there is nothing to carry: what a change before this one left behind is not looked for.
    let carried = false;
    if (kept !== undefined && kept !== input.storiesFolder) {
      const previousPath = registryPath(`${workspaceRoot}/${kept}`);
      const previous = await readRegistry(disk, previousPath);
      if (previous.kind === 'unreadable') return unchanged(notRead(previousPath, previous.detail));
      if (previous.kind === 'readable') {
        file = {
          customLabels: new Map([...file.customLabels, ...previous.customLabels]),
          readonlyInclude: new Map([...file.readonlyInclude, ...previous.readonlyInclude]),
        };
        carried = true;
      }
    }

    const labels = planTabLabels({
      model: input.stories,
      references: input.references,
      workspaceName: input.workspaceName,
      storiesFolder: input.storiesFolder,
      current: input.labels,
      registered: file.customLabels,
    });
    const locks = planReferenceLocks({ references: input.references, current: input.locks, registered: file.readonlyInclude });

    const warnings: Warning[] = [];
    // Without the registry, an entry written to a setting would count as the user's at the next reading.
    let saveLabels = labels.settingsChanged;
    let saveLocks = locks.settingsChanged;
    let ownedEntriesFolder: string | undefined = input.storiesFolder;
    if (carried || labels.registryChanged || locks.registryChanged) {
      try {
        await disk.writeText(path, formatVscodeSettings(labels.registry, locks.registry));
      } catch (error) {
        // The next reading carries the registry again.
        ownedEntriesFolder = kept;
        if (carried || labels.registryChanged) {
          warnings.push(notSavedLabels(path, error));
          saveLabels = false;
        }
        if (carried || locks.registryChanged) {
          warnings.push(notSavedLocks(path, error));
          saveLocks = false;
        }
      }
    }
    // One at a time: the settings file is one, and two writes at once could lose one of them.
    if (saveLabels) {
      try {
        await save.saveLabels(labels.patterns);
      } catch (error) {
        const unsaved = save.unsavedSettingsFile();
        if (unsaved !== undefined) return { warnings: [...warnings, unsavedSettings(unsaved)], waitsForSave: true, ownedEntriesFolder };
        warnings.push(notSavedLabels(LABEL_PATTERNS_SETTING, error));
      }
    }
    if (saveLocks) {
      try {
        await save.saveLocks(locks.readonlyInclude);
      } catch (error) {
        const unsaved = save.unsavedSettingsFile();
        if (unsaved !== undefined) return { warnings: [...warnings, unsavedSettings(unsaved)], waitsForSave: true, ownedEntriesFolder };
        warnings.push(notSavedLocks(READONLY_INCLUDE_SETTING, error));
      }
    }
    return { warnings, waitsForSave: false, ownedEntriesFolder };
  } catch (error) {
    // Nothing above is expected to throw; if it does, the user hears of it instead of the reading going down with it.
    return unchanged([notSavedLabels(path, error), notSavedLocks(path, error)]);
  }
}
