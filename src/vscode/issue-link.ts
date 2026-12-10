import * as vscode from 'vscode';
import { OPEN_IN_JIRA, OPEN_LINK } from '../core/issue-link.ts';
import type { Row } from '../core/row.ts';

/**
 * Registers the command of the click on the row Jira of a Story and the one of `Open in Jira` of a Sub-task (DESIGN.md C4 and C14). Each opens, outside VS Code, the address the
 * core put on the row; a row with none, or no row, opens nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerIssueLink(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(OPEN_LINK.command, async (row?: Row) => {
      if (row?.link !== undefined) await vscode.env.openExternal(vscode.Uri.parse(row.link));
    }),
    // The item only shows on the rows of a Sub-task, but a command can be run with any row.
    vscode.commands.registerCommand(OPEN_IN_JIRA.command, async (row?: Row) => {
      if (row?.jira !== undefined) await vscode.env.openExternal(vscode.Uri.parse(row.jira));
    }),
  );
}
