import * as vscode from 'vscode';
import type { WorktreeStatus } from '../core/ports.ts';
import type { Ports } from './start.ts';

/** How many worktrees are read at the same time. Each reading starts a few `git` processes. */
const MAX_READINGS = 4;

/** What `git` last said about each worktree, and the telling of it when that changes. */
export interface WorktreeStates {
  /** The last status read of each worktree, by the path of its folder. A worktree that was not read yet is not here. */
  statuses(): ReadonlyMap<string, WorktreeStatus>;
  /**
   * Reads these worktrees, at most `MAX_READINGS` at a time. A worktree that is not listed loses its status. Resolves when all are read.
   * A worktree is never read twice at once: a reading that is asked while another of the same worktree goes on comes after it.
   */
  readAll(paths: readonly string[]): Promise<void>;
  /** Resolves when every reading asked so far is done. */
  idle(): Promise<void>;
  /** Fires when the status of some worktree changed, or one was taken away. */
  onDidChange: vscode.Event<void>;
}

/**
 * Keeps the status of every worktree. It decides nothing: the core says what the statuses show. A reading that failed is a status,
 * and its detail goes to the output channel, one line for each reading, while it lasts. Everything it creates goes to `context.subscriptions`.
 */
export function createWorktreeStates(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): WorktreeStates {
  const changed = new vscode.EventEmitter<void>();
  const statuses = new Map<string, WorktreeStatus>();
  let tracked = new Set<string>();
  let disposed = false;
  context.subscriptions.push(changed, { dispose: () => (disposed = true) });

  // The slots of the readings. A slot that is freed goes straight to the one that waits, so that there are never more than MAX_READINGS.
  let busy = 0;
  const waiting: (() => void)[] = [];
  const acquire = async (): Promise<void> => {
    if (busy < MAX_READINGS) {
      busy++;
      return;
    }
    await new Promise<void>((resolve) => waiting.push(resolve));
  };
  const release = (): void => {
    const next = waiting.shift();
    if (next) next();
    else busy--;
  };

  // The last reading asked of each worktree: the next one of the same worktree starts when it is done, so the newest answer is the last to arrive.
  const queues = new Map<string, Promise<void>>();

  const readOne = (path: string): Promise<void> => {
    const next = (queues.get(path) ?? Promise.resolve()).then(async () => {
      await acquire();
      let status: WorktreeStatus;
      try {
        status = await ports.git.readWorktreeStatus(path);
      } catch (error) {
        status = { kind: 'failed', detail: error instanceof Error ? error.message : String(error) };
      } finally {
        release();
      }
      // A worktree that left the Stories folder while it was read has no status to give.
      if (disposed || !tracked.has(path)) return;
      if (status.kind === 'failed') output.appendLine(`${path}: ${status.detail}`);
      const before = statuses.get(path);
      statuses.set(path, status);
      if (JSON.stringify(before) !== JSON.stringify(status)) changed.fire();
    });
    queues.set(path, next);
    void next.then(() => {
      if (queues.get(path) === next) queues.delete(path);
    });
    return next;
  };

  return {
    statuses: () => statuses,
    onDidChange: changed.event,
    idle: async () => {
      await Promise.all(queues.values());
    },
    async readAll(paths) {
      tracked = new Set(paths);
      const gone = [...statuses.keys()].filter((path) => !tracked.has(path));
      for (const path of gone) statuses.delete(path);
      if (gone.length > 0) changed.fire();
      await Promise.all(paths.map(readOne));
    },
  };
}
