import * as vscode from 'vscode';
import type { StoriesIdentity } from '../core/file-identity.ts';
import type { StoriesSettings } from '../core/settings.ts';
import { syncTabLabels } from '../core/tab-labels.ts';
import type { Warning } from '../core/warning.ts';
import type { Ports } from './start.ts';

/**
 * Gives each worktree its entry in `workbench.editor.customLabels.patterns`, at the level of the workspace (DESIGN.md C7), and takes
 * out the entries of the worktrees that are gone. The core decides which entries there are; this reads the setting, saves it and
 * hands back the notices. It does not touch `workbench.editor.customLabels.enabled`.
 */
export async function syncTabLabelEntries(ports: Ports, folder: vscode.WorkspaceFolder, settings: StoriesSettings, identity: StoriesIdentity): Promise<Warning[]> {
  const labels = vscode.workspace.getConfiguration('workbench.editor.customLabels');
  // The value of the workspace level, never the merged one: an entry of the user settings must not be copied into the workspace.
  const current = labels.inspect<unknown>('patterns')?.workspaceValue;
  return syncTabLabels(
    ports.disk,
    `${folder.uri.fsPath}/${settings.storiesFolder}`,
    { model: identity.model, workspaceName: folder.name, storiesFolder: settings.storiesFolder, current },
    async (patterns) => {
      await labels.update('patterns', patterns, vscode.ConfigurationTarget.Workspace);
    },
  );
}
