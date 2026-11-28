import type * as vscode from 'vscode';

/** A change comes in bursts: git writes many files at once. What reads again waits for this much silence. */
export const QUIET_TIME_MS = 300;

/**
 * Wraps the action so that a call only runs it once the calls have been quiet for `QUIET_TIME_MS`: a burst runs it once.
 * A call after the extension is disposed does nothing. The timer goes to `context.subscriptions`.
 */
export function quietly(context: vscode.ExtensionContext, action: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  context.subscriptions.push({
    dispose: () => {
      disposed = true;
      clearTimeout(timer);
    },
  });
  return () => {
    if (disposed) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      action();
    }, QUIET_TIME_MS);
  };
}
