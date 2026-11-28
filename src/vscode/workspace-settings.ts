import * as vscode from 'vscode';
import type { ReferenceFindings } from '../core/reference-repos.ts';
import type { StoriesModel } from '../core/stories.ts';
import { syncWorkspaceSettings } from '../core/workspace-settings.ts';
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

/**
 * After each reading, of the Stories folder or of the Reference, plans the two settings with the last reading of each side and writes
 * what changed. The writes of two readings come one after the other, and the two settings are written one at a time, so that no two
 * writes of the settings file are ever in flight. A side that has not been read yet keeps its entries. A write does not start a reading. Everything it creates goes to
 * `context.subscriptions`.
 */
export function createWorkspaceSettings(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): WorkspaceSettings {
  let stories: StoriesModel | undefined;
  let references: ReferenceFindings | undefined;
  let disposed = false;
  context.subscriptions.push({ dispose: () => (disposed = true) });

  const write = async (): Promise<void> => {
    try {
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (!folder || disposed) return;
      const { storiesFolder } = currentSettings();
      const labels = vscode.workspace.getConfiguration('workbench.editor.customLabels');
      const files = vscode.workspace.getConfiguration('files');
      const warnings = await syncWorkspaceSettings(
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
        },
      );
      for (const warning of warnings) showWarning(warning, output);
    } catch (error) {
      // The core hands back what it expects to fail; this is what it did not expect, and the reading must go on.
      output.appendLine(`Could not update the settings of the workspace: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  // Each reading waits for the one before it to be written, so that the plan of the second starts from what the first left.
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (): Promise<void> => (queue = queue.then(write));

  return {
    storiesRead(model) {
      stories = model;
      return enqueue();
    },
    referencesRead(findings) {
      references = findings;
      return enqueue();
    },
  };
}
