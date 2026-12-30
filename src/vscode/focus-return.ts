import * as vscode from 'vscode';
import { createFocusReturn } from '../core/focus-return.ts';

/**
 * Calls `listener` each time the window gets the focus back: it reads `window.state.focused` now, as the starting point, and the core says, for each state the window announces, whether it
 * is a return. A notice that only changes the activity, with the window already focused, calls nothing. It decides nothing. What it creates goes to `context.subscriptions`.
 */
export function onFocusReturn(context: vscode.ExtensionContext, listener: () => void): void {
  const watch = createFocusReturn(vscode.window.state.focused);
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((state) => {
      if (watch.returned(state.focused)) listener();
    }),
  );
}
