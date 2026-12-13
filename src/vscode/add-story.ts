import * as vscode from 'vscode';
import { ADD_STORY, ADD_STORY_BOX, addStoryError, createStory, storyToAdd } from '../core/add-story.ts';
import type { DiskPort } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import { storyRowOf } from '../core/stories-view.ts';
import type { IdentityReader } from './identity.ts';
import { currentSettings } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/**
 * Registers `Add a Story…`, the button in the title of the view `Stories` and the command of the palette (DESIGN.md C2, C3 and C12): a box asks the key, the core creates
 * the empty folder of the Story, the tree reads it again at once and reveals the new row, selected and with the focus. Esc creates nothing. Everything it creates goes to
 * `context.subscriptions`.
 */
export function registerAddStory(context: vscode.ExtensionContext, disk: DiskPort, output: vscode.OutputChannel, reader: IdentityReader, treeView: vscode.TreeView<Row>): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(ADD_STORY.command, async () => {
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (folder === undefined) return;
      const key = storyToAdd(await vscode.window.showInputBox({ ...ADD_STORY_BOX, validateInput: addStoryError }));
      if (key === undefined) return;
      const failure = await createStory(disk, `${folder.uri.fsPath}/${currentSettings().storiesFolder}`, key);
      if (failure !== undefined) {
        showWarning(failure, output);
        return;
      }
      await reader.readAgain();
      const row = storyRowOf((await reader.latest()).view.rows, key);
      if (row !== undefined) await treeView.reveal(row, { select: true, focus: true });
    }),
  );
}
