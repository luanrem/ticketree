import * as vscode from 'vscode';
import { ADD_EXISTING_SUBTASK, addExistingSubtask, addSubtaskBox, addSubtaskError, readSubtaskTaken, subtaskToAdd } from '../core/add-subtask.ts';
import type { DiskPort } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import { subtaskRowOf } from '../core/stories-view.ts';
import type { IdentityReader } from './identity.ts';
import { currentSettings } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/**
 * Registers `Add existing Sub-task…`, the button of the row `story` (DESIGN.md C4 and C12): a box asks the key, the core creates the empty folder of the Sub-task inside
 * the folder of the Story, the tree reads it again at once and reveals the new row, selected and with the focus, which opens the Story. Esc creates nothing, and neither
 * does a key taken: the box refuses it by the last reading of the tree and the folders inside the Story, listed when it opens. Everything it creates goes to `context.subscriptions`.
 */
export function registerAddSubtask(context: vscode.ExtensionContext, disk: DiskPort, output: vscode.OutputChannel, reader: IdentityReader, treeView: vscode.TreeView<Row>): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(ADD_EXISTING_SUBTASK.command, async (row?: Row) => {
      const storyKey = row?.addSubtaskStory;
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (storyKey === undefined || folder === undefined) return;
      const storiesRoot = `${folder.uri.fsPath}/${currentSettings().storiesFolder}`;
      const { view, identity } = await reader.latest();
      const last = { storyKeys: view.storyKeys, subtaskKeys: view.subtaskKeys, otherFolders: identity.model.otherFolders.map((other) => other.name) };
      const { taken, outputLine } = await readSubtaskTaken(disk, storiesRoot, storyKey, last);
      if (outputLine !== undefined) output.appendLine(outputLine);
      const choice = subtaskToAdd(await vscode.window.showInputBox({ ...addSubtaskBox(storyKey), validateInput: (text) => addSubtaskError(text, storyKey, taken) }));
      if (choice === undefined) return;
      const result = await addExistingSubtask(disk, storiesRoot, storyKey, choice);
      if (result.kind === 'warning') {
        showWarning(result.warning, output);
        return;
      }
      await reader.readAgain();
      const added = subtaskRowOf((await reader.latest()).view.rows, storyKey, result.key);
      if (added !== undefined) await treeView.reveal(added, { select: true, focus: true });
    }),
  );
}
