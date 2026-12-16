import { firstLineOf } from './first-line.ts';
import type { DiskPort } from './ports.ts';
import { planReferenceLocks, READONLY_INCLUDE_SETTING } from './reference-locks.ts';
import type { ReferenceFindings } from './reference-repos.ts';
import { stateDir, type StoriesModel } from './stories.ts';
import { LABEL_PATTERNS_SETTING, planTabLabels } from './tab-labels.ts';
import { formatVscodeSettings, parseVscodeSettings, VSCODE_SETTINGS_FILE } from './vscode-settings-file.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** What the plan of the two settings starts from: the last reading of each side, and what the settings hold now. */
export interface WorkspaceSettingsInput {
  /** The last reading of the Stories folder; undefined when it failed or has not happened. */
  stories: StoriesModel | undefined;
  /** The last reading of the Reference list; undefined when it failed or has not happened. */
  references: ReferenceFindings | undefined;
  /** The name of the first folder of the workspace, which a relative pattern starts with. */
  workspaceName: string;
  /** The value of `ticketree.storiesFolder`. */
  storiesFolder: string;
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

/** What a run of the sync did: the notices, and whether the extension must now wait for the settings file to be saved. */
export interface SettingsSync {
  warnings: Warning[];
  waitsForSave: boolean;
}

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

/**
 * Gives each worktree and each Reference its entries in the two settings (tab labels and locks) and takes out the entries of what is
 * gone. The registry of the state folder (`storiesRoot/.ticketree`) holds both and is saved first, once, and the settings after, one
 * at a time, through `save`: if a setting fails, the next reading finds its entry registered and missing, and writes it again.
 * Nothing is written when it would not change. A registry the extension cannot read is left as it is, and so are both settings,
 * because it cannot tell which entries are its own. A side that was not read keeps the entries it had. With no Stories folder (missing,
 * or a file with its name) nothing is written, neither the state folder nor the settings, so the first run asks before the folder is
 * there; the settings keep what they hold, because without the registry it cannot tell which entries are its own. It never rejects:
 * what fails comes back as notices.
 *
 * A setting that is refused while the settings file of the workspace is open with unsaved changes is not a failure of its own: it is one
 * notice for both settings, the other setting is not tried, and the result says to wait for the file to be saved.
 */
export async function syncWorkspaceSettings(disk: DiskPort, storiesRoot: string, input: WorkspaceSettingsInput, save: SettingsSaver): Promise<SettingsSync> {
  // With nothing read, every entry stays as it is: there is nothing to plan, and the file need not be read.
  if (input.stories === undefined && input.references === undefined) return { warnings: [], waitsForSave: false };
  const path = `${storiesRoot}/${stateDir}/${VSCODE_SETTINGS_FILE}`;

  try {
    const reading = await disk.tryReadText(path);
    if (reading.kind === 'failed') return { warnings: notRead(path, reading.detail), waitsForSave: false };
    const file = reading.kind === 'text' ? parseVscodeSettings(reading.text) : { kind: 'readable' as const, customLabels: new Map<string, string>(), readonlyInclude: new Map<string, boolean>() };
    if (file.kind === 'unreadable') return { warnings: notRead(path, file.detail), waitsForSave: false };
    // The Stories folder can only be missing when the registry is.
    if (reading.kind === 'missing' && !(await disk.isDirectory(storiesRoot))) return { warnings: [], waitsForSave: false };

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
    if (labels.registryChanged || locks.registryChanged) {
      try {
        await disk.writeText(path, formatVscodeSettings(labels.registry, locks.registry));
      } catch (error) {
        if (labels.registryChanged) {
          warnings.push(notSavedLabels(path, error));
          saveLabels = false;
        }
        if (locks.registryChanged) {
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
        if (unsaved !== undefined) return { warnings: [...warnings, unsavedSettings(unsaved)], waitsForSave: true };
        warnings.push(notSavedLabels(LABEL_PATTERNS_SETTING, error));
      }
    }
    if (saveLocks) {
      try {
        await save.saveLocks(locks.readonlyInclude);
      } catch (error) {
        const unsaved = save.unsavedSettingsFile();
        if (unsaved !== undefined) return { warnings: [...warnings, unsavedSettings(unsaved)], waitsForSave: true };
        warnings.push(notSavedLocks(READONLY_INCLUDE_SETTING, error));
      }
    }
    return { warnings, waitsForSave: false };
  } catch (error) {
    // Nothing above is expected to throw; if it does, the user hears of it instead of the reading going down with it.
    return { warnings: [notSavedLabels(path, error), notSavedLocks(path, error)], waitsForSave: false };
  }
}
