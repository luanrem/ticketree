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
}

function firstLine(error: unknown): string {
  return (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '';
}

const notRead = (path: string, detail: string): Warning[] => [
  { text: 'Could not read the tab labels.', button: SHOW_OUTPUT, outputLine: `${path}: ${detail}` },
  { text: 'Could not read the Reference locks.', button: SHOW_OUTPUT, outputLine: `${path}: ${detail}` },
];

const notSavedLabels = (what: string, error: unknown): Warning => ({ text: 'Could not save the tab labels.', button: SHOW_OUTPUT, outputLine: `${what}: ${firstLine(error)}` });
const notSavedLocks = (what: string, error: unknown): Warning => ({ text: 'Could not save the Reference locks.', button: SHOW_OUTPUT, outputLine: `${what}: ${firstLine(error)}` });

/**
 * Gives each worktree and each Reference its entries in the two settings (tab labels and locks) and takes out the entries of what is
 * gone. The registry of the state folder (`storiesRoot/.ticketree`) holds both and is saved first, once, and the settings after, one
 * at a time, through `save`: if a setting fails, the next reading finds its entry registered and missing, and writes it again.
 * Nothing is written when it would not change. A registry the extension cannot read is left as it is, and so are both settings,
 * because it cannot tell which entries are its own. A side that was not read keeps the entries it had. With no Stories folder, the
 * state folder is created for the registry. It never rejects: what fails comes back as notices.
 */
export async function syncWorkspaceSettings(disk: DiskPort, storiesRoot: string, input: WorkspaceSettingsInput, save: SettingsSaver): Promise<Warning[]> {
  // With nothing read, every entry stays as it is: there is nothing to plan, and the file need not be read.
  if (input.stories === undefined && input.references === undefined) return [];
  const path = `${storiesRoot}/${stateDir}/${VSCODE_SETTINGS_FILE}`;

  try {
    const reading = await disk.tryReadText(path);
    if (reading.kind === 'failed') return notRead(path, reading.detail);
    const file = reading.kind === 'text' ? parseVscodeSettings(reading.text) : { kind: 'readable' as const, customLabels: new Map<string, string>(), readonlyInclude: new Map<string, boolean>() };
    if (file.kind === 'unreadable') return notRead(path, file.detail);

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
        warnings.push(notSavedLabels(LABEL_PATTERNS_SETTING, error));
      }
    }
    if (saveLocks) {
      try {
        await save.saveLocks(locks.readonlyInclude);
      } catch (error) {
        warnings.push(notSavedLocks(READONLY_INCLUDE_SETTING, error));
      }
    }
    return warnings;
  } catch (error) {
    // Nothing above is expected to throw; if it does, the user hears of it instead of the reading going down with it.
    return [notSavedLabels(path, error), notSavedLocks(path, error)];
  }
}
