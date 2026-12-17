import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { STORY_MORE, STORY_MORE_ITEMS } from '../core/story-more.ts';

/**
 * Registers the button `ellipsis` "More…" of the row `story` (DESIGN.md C4 and C14): a picker of one item, with no `ignoreFocusOut`, titled with the label of the row and with no help
 * text, whose items are the ones of the context menu of the Story. Choosing one runs its command with the same row, as the menu does; Esc and a click outside do nothing. A row that is
 * not a Story, or no row, does nothing. It decides nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerStoryMore(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(STORY_MORE.command, async (row?: Row) => {
      if (row?.kind !== 'story') return;
      const quickPick = vscode.window.createQuickPick();
      quickPick.title = row.label;
      quickPick.items = STORY_MORE_ITEMS.map(({ label }) => ({ label }));
      // The label of the item accepted, or undefined when the picker was hidden, by Esc, by a click outside or by VS Code.
      const answered = new Promise<string | undefined>((resolve) => {
        quickPick.onDidAccept(() => resolve(quickPick.selectedItems[0]?.label));
        // After an accept the promise is already resolved.
        quickPick.onDidHide(() => resolve(undefined));
      });
      quickPick.show();
      const label = await answered;
      // The picker closes before what was chosen opens.
      quickPick.dispose();
      const item = STORY_MORE_ITEMS.find((candidate) => candidate.label === label);
      if (item !== undefined) await vscode.commands.executeCommand(item.command, row);
    }),
  );
}
