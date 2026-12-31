import * as vscode from 'vscode';
import type { DiskPort } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import { readTitles, saveTitle, SET_TITLE, titleBox } from '../core/titles.ts';
import type { IdentityReader } from './identity.ts';
import { currentSettings } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/**
 * Registers `Set title…`, the item of the menu of the rows `story` and `subtask` (DESIGN.md C4, C12 and C14): a box asks the title, the core saves it in the state folder as the
 * typed title of the key, and the tree reads it again at once. Esc in the box saves nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerSetTitle(context: vscode.ExtensionContext, disk: DiskPort, output: vscode.OutputChannel, reader: IdentityReader): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(SET_TITLE.command, async (row?: Row) => {
      const target = row?.setTitle;
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (target === undefined || folder === undefined) return;
      const storiesRoot = `${folder.uri.fsPath}/${currentSettings().storiesFolder}`;
      // The file is read now, and not taken from the tree: an unreadable one is never written, so the box would be typed for nothing.
      const reading = await readTitles(disk, storiesRoot);
      if (reading.kind === 'unreadable') {
        showWarning(reading.warning, output);
        return;
      }
      const text = await vscode.window.showInputBox(titleBox(target, reading.titles.get(target.key)));
      if (text === undefined) return;
      const failure = await saveTitle(disk, storiesRoot, target.key, text);
      // What could not be saved is not shown: the row would lose it at the next window.
      if (failure !== undefined) showWarning(failure, output);
      else await reader.readAgain();
    }),
  );
}
