import * as vscode from 'vscode';
import { createAwaitingPr } from '../core/awaiting-pr.ts';
import { CREATE_PR, createPr } from '../core/create-pr.ts';
import type { Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import type { Ports } from './start.ts';
import { showNotice, showWarning } from './warning.ts';

/**
 * Registers the command of the button `Create PR`. It reads the worktree of the row again, which is also when its row takes the reading, and asks the core to open, outside VS Code, the
 * page that compares the branch on GitHub, or to say that the branch has to be pushed first. It shows the notice the core gives, the error notice with its button or the simple one, and
 * nothing when the page was opened or the user refused to open the site. It decides nothing, and it creates nothing on GitHub: the user does that on the page. The first time the window gets the focus back
 * after a page was opened, it asks gh about the pull request of that worktree, as the Sync does, once; the core says which worktrees to ask. Everything it creates goes to `context.subscriptions`.
 */
export function registerCreatePr(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader): void {
  const awaiting = createAwaitingPr();
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((state) => {
      if (state.focused) reader.askPrs(awaiting.windowReturned());
    }),
    // A row that has no Create PR, or no row, does nothing.
    vscode.commands.registerCommand(CREATE_PR.command, async (row?: Row) => {
      if (row?.createPr === undefined) return;
      const target = row.createPr;
      const outcome = await createPr(
        {
          gh: ports.gh,
          async read() {
            await reader.readWorktrees([target.worktree]);
            return reader.statuses().get(target.worktree);
          },
          openExternal: (address) => Promise.resolve(vscode.env.openExternal(vscode.Uri.parse(address))),
          awaiting,
        },
        target,
      );
      // A notice with a button is the error notice; the other is the notice to push the branch first.
      if (outcome !== undefined && 'button' in outcome) showWarning(outcome, output);
      else if (outcome !== undefined) showNotice(outcome, output);
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
