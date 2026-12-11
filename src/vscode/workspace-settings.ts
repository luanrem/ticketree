import * as vscode from 'vscode';
import { firstLineOfFailure } from '../core/first-line.ts';
import { workspaceSettingsFailureLine } from '../core/output-lines.ts';
import type { ReferenceFindings } from '../core/reference-repos.ts';
import type { StoriesModel } from '../core/stories.ts';
import { shouldWriteSettings, syncWorkspaceSettings, type SettingsTrigger } from '../core/workspace-settings.ts';
import { currentSettings } from './stories-settings.ts';
import type { Ports } from './start.ts';
import { showWarning } from './warning.ts';

/**
 * Keeps the entries of the extension in the two settings of the workspace that follow what the readings find: the tab labels
 * (`workbench.editor.customLabels.patterns`, DESIGN.md C7) and the locks (`files.readonlyInclude`) of the Reference.
 */
export interface WorkspaceSettings {
  /** Hands over what the reading of the Stories folder found, or undefined when it failed, and writes the entries. Resolves when they are written. */
  storiesRead(model: StoriesModel | undefined): Promise<void>;
  /** Hands over what the reading of the Reference list found, or undefined when it failed, and writes the entries. Resolves when they are written. */
  referencesRead(findings: ReferenceFindings | undefined): Promise<void>;
}

/** The settings file of the workspace: `.vscode/settings.json` in its first folder. */
const settingsFilePath = (folder: vscode.WorkspaceFolder): string => `${folder.uri.fsPath}/.vscode/settings.json`;

/**
 * After each reading, of the Stories folder or of the Reference, plans the two settings with the last reading of each side and writes
 * what changed. The writes of two readings come one after the other, and the two settings are written one at a time, so that no two
 * writes of the settings file are ever in flight. A side that has not been read yet keeps its entries. A write does not start a reading.
 * When VS Code refuses a write because the settings file is open with unsaved changes, nothing is written until the file is saved, and the save
 * writes again with the last reading of each side; the extension never saves or reverts a document. Everything it creates goes to
 * `context.subscriptions`.
 */
export function createWorkspaceSettings(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): WorkspaceSettings {
  let stories: StoriesModel | undefined;
  let references: ReferenceFindings | undefined;
  let disposed = false;
  // Whether the last write was refused with the settings file unsaved, and the next one waits for it to be saved. The core says when.
  let waiting = false;
  context.subscriptions.push({ dispose: () => (disposed = true) });

  /** The path of the settings file of the workspace when a document of it is open with unsaved changes. */
  const unsavedSettingsFile = (folder: vscode.WorkspaceFolder): string | undefined => {
    const path = settingsFilePath(folder);
    const document = vscode.workspace.textDocuments.find((candidate) => candidate.uri.scheme === 'file' && candidate.uri.fsPath === path);
    return document?.isDirty ? path : undefined;
  };

  const write = async (trigger: SettingsTrigger): Promise<void> => {
    try {
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (!folder || disposed) return;
      if (!shouldWriteSettings({ waiting, trigger, fileUnsaved: unsavedSettingsFile(folder) !== undefined })) return;
      const { storiesFolder } = currentSettings();
      const labels = vscode.workspace.getConfiguration('workbench.editor.customLabels');
      const files = vscode.workspace.getConfiguration('files');
      const result = await syncWorkspaceSettings(
        ports.disk,
        `${folder.uri.fsPath}/${storiesFolder}`,
        {
          stories,
          references,
          workspaceName: folder.name,
          storiesFolder,
          // The value of the workspace level, never the merged one: an entry of the user settings must not be copied into the workspace.
          labels: labels.inspect<unknown>('patterns')?.workspaceValue,
          locks: files.inspect<unknown>('readonlyInclude')?.workspaceValue,
        },
        {
          saveLabels: (patterns) => Promise.resolve(labels.update('patterns', patterns, vscode.ConfigurationTarget.Workspace)),
          saveLocks: (entries) => Promise.resolve(files.update('readonlyInclude', entries, vscode.ConfigurationTarget.Workspace)),
          unsavedSettingsFile: () => unsavedSettingsFile(folder),
        },
      );
      waiting = result.waitsForSave;
      for (const warning of result.warnings) showWarning(warning, output);
    } catch (error) {
      // The core hands back what it expects to fail; this is what it did not expect, and the reading must go on.
      output.appendLine(workspaceSettingsFailureLine(firstLineOfFailure(error)));
    }
  };

  // Each reading waits for the one before it to be written, so that the plan of the second starts from what the first left.
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (trigger: SettingsTrigger): Promise<void> => (queue = queue.then(() => write(trigger)));

  // The write that was refused waits in the same queue as the others, and starts from the last reading of each side: the tree is not read again.
  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument((document) => {
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (folder && document.uri.scheme === 'file' && document.uri.fsPath === settingsFilePath(folder)) void enqueue('file saved');
    }),
  );

  return {
    storiesRead(model) {
      stories = model;
      return enqueue('reading');
    },
    referencesRead(findings) {
      references = findings;
      return enqueue('reading');
    },
  };
}
