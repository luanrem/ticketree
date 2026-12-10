import * as vscode from 'vscode';
import { addressAnswer, docLinkAddressError, docLinkBoxes, namedDocLink, readDocLinks, saveDocLink, SET_DOC_LINK, type DocLink } from '../core/doc-links.ts';
import type { DiskPort } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import { currentSettings } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/**
 * Registers `Set doc link…`, the button of the row Doc and the click on that row with no link (DESIGN.md C4 and C12): two boxes ask the address and the name, the core saves the
 * link in the state folder, and the tree reads it again at once. Esc in either box saves nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerDocLink(context: vscode.ExtensionContext, disk: DiskPort, output: vscode.OutputChannel, reader: IdentityReader): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(SET_DOC_LINK.command, async (row?: Row) => {
      const storyKey = row?.docLinkStory;
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (storyKey === undefined || folder === undefined) return;
      const storiesRoot = `${folder.uri.fsPath}/${currentSettings().storiesFolder}`;
      // The file is read now, and not taken from the tree: an unreadable one is never written, so the boxes would be typed for nothing.
      const reading = await readDocLinks(disk, storiesRoot);
      if (reading.kind === 'unreadable') {
        showWarning(reading.warning, output);
        return;
      }
      const boxes = docLinkBoxes(storyKey, reading.links.get(storyKey));
      const address = await vscode.window.showInputBox({ ...boxes.address, validateInput: docLinkAddressError });
      if (address === undefined) return;
      const answer = addressAnswer(address);
      let link: DocLink | undefined;
      if (answer.kind === 'askName') {
        const name = await vscode.window.showInputBox(boxes.name);
        if (name === undefined) return;
        link = namedDocLink(answer.url, name);
      }
      const failure = await saveDocLink(disk, storiesRoot, storyKey, link);
      // What could not be saved is not shown: the row would lose it at the next window.
      if (failure !== undefined) showWarning(failure, output);
      else await reader.readAgain();
    }),
  );
}
