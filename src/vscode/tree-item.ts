import * as vscode from 'vscode';
import { OPEN_COPY } from '../core/copy-target.ts';
import { SET_DOC_LINK } from '../core/doc-links.ts';
import { OPEN_DIFF } from '../core/file-diff.ts';
import { OPEN_LINK } from '../core/issue-link.ts';
import { OPEN_NOTE } from '../core/notes.ts';
import { contextValueOf, rowAddress, type Row } from '../core/row.ts';

const COLLAPSIBLE_STATES = {
  none: vscode.TreeItemCollapsibleState.None,
  collapsed: vscode.TreeItemCollapsibleState.Collapsed,
  expanded: vscode.TreeItemCollapsibleState.Expanded,
} as const;

/** Converts a row of the core into a TreeItem. It decides nothing. */
export function toTreeItem(row: Row): vscode.TreeItem {
  const item = new vscode.TreeItem({ label: row.label, highlights: row.highlights }, COLLAPSIBLE_STATES[row.initialState]);
  item.id = row.id;
  item.description = row.description;
  item.iconPath = row.file === undefined ? new vscode.ThemeIcon(row.icon, row.iconColor === undefined ? undefined : new vscode.ThemeColor(row.iconColor)) : vscode.ThemeIcon.File;
  item.tooltip = row.tooltip;
  item.contextValue = contextValueOf(row);
  // The color of a label comes from a file decoration, which VS Code asks for by address: a row with a colored label has one.
  if (row.labelColor !== undefined) item.resourceUri = vscode.Uri.from(rowAddress(row));
  // A row that points to a file gets the icon of the theme and the decorations of the file from VS Code, by that address.
  if (row.file !== undefined) item.resourceUri = vscode.Uri.file(row.file);
  // The click does what the button does, and the command takes the row, as the button's does.
  if (row.diff !== undefined) item.command = { ...OPEN_DIFF, arguments: [row] };
  // A click on a copy does what the button `Open` does.
  if (row.copy !== undefined) item.command = { ...OPEN_COPY, arguments: [row] };
  // A click on a link opens its address outside VS Code.
  if (row.link !== undefined) item.command = { ...OPEN_LINK, arguments: [row] };
  // A click on the row Doc with no link does what its button `Set doc link…` does.
  else if (row.docLinkStory !== undefined) item.command = { ...SET_DOC_LINK, arguments: [row] };
  // A click on a note opens it as a single click in the Explorer does: in the active column, as a preview, in the editor of its kind of file.
  if (row.kind === 'noteFile' && row.file !== undefined) {
    item.command = { ...OPEN_NOTE, arguments: [vscode.Uri.file(row.file), { viewColumn: vscode.ViewColumn.Active, preview: true }] };
  }
  return item;
}
