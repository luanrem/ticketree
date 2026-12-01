import * as vscode from 'vscode';
import type { FileAddress } from '../core/file-identity.ts';

/** The file a tab shows, as an address; undefined for a tab that shows none, such as a terminal or a web page. A comparison gives its right side. */
export function addressOf(tab: vscode.Tab | undefined): FileAddress | undefined {
  const input = tab?.input;
  let uri: vscode.Uri | undefined;
  if (input instanceof vscode.TabInputTextDiff || input instanceof vscode.TabInputNotebookDiff) uri = input.modified;
  else if (input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputNotebook) uri = input.uri;
  return uri && { scheme: uri.scheme, path: uri.fsPath };
}

/** The file of the active tab of the active group, as an address; undefined when there is none. */
export function activeFile(): FileAddress | undefined {
  return addressOf(vscode.window.tabGroups.activeTabGroup.activeTab);
}
