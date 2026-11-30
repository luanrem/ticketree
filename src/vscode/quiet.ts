import type * as vscode from 'vscode';

/** A change comes in bursts: git writes many files at once. What reads again waits for this much silence. */
export const QUIET_TIME_MS = 300;

/** What the reading of a worktree waits for after a notice of its own: a build or a checkout writes for longer than git does, and each reading starts a few `git` processes. */
export const WORKTREE_QUIET_TIME_MS = 1000;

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

/**
 * Like `quietly`, with a wait of its own for each key: a call with a key runs the action for that key once the calls with that key have been
 * quiet for `waitMs`, whatever the calls with other keys do. All the timers go to `context.subscriptions` as one.
 */
export function quietlyEach(context: vscode.ExtensionContext, action: (key: string) => void, waitMs: number): (key: string) => void {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let disposed = false;
  context.subscriptions.push({
    dispose: () => {
      disposed = true;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    },
  });
  return (key) => {
    if (disposed) return;
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        action(key);
      }, waitMs),
    );
  };
}
