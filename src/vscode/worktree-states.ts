import * as vscode from 'vscode';
import { withoutSecret } from '../core/no-access.ts';
import { worktreeFailureLine } from '../core/output-lines.ts';
import { createRememberedPreviews } from '../core/remembered-previews.ts';
import { readWorktreeState, type WorktreeState } from '../core/worktree-state.ts';
import type { Ports } from './start.ts';

/** How many worktrees are read at the same time. Each reading starts a few `git` processes. */
const MAX_READINGS = 4;

/** What `git` last said about each worktree, and the telling of it when that changes. */
export interface WorktreeStates {
  /** The last status read of each worktree, with the preview of a conflict that came with it, by the path of its folder. A worktree that was not read yet is not here. */
  statuses(): ReadonlyMap<string, WorktreeState>;
  /**
   * Reads these worktrees, at most `MAX_READINGS` at a time. A worktree that is not listed loses its status. Resolves when all are read.
   * A worktree is never read twice at once: a reading that is asked while another of the same worktree goes on comes after it.
   */
  readAll(paths: readonly string[]): Promise<void>;
  /**
   * Reads these worktrees again, with the same limit and the same order as `readAll`, and leaves the list of worktrees as it is: a path
   * that is not in the list is not read. A reading already asked and not started yet is the same reading, so a burst of asks is one reading
   * after the one that goes on. Resolves when they are read.
   */
  read(paths: readonly string[]): Promise<void>;
  /** The worktrees now in the list, by the path of their folders. */
  paths(): readonly string[];
  /** Fires with the worktrees in the list when it changed, and at its first reading. A list with the same worktrees is no change. */
  onDidChangeWorktrees: vscode.Event<readonly string[]>;
  /** Resolves when every reading asked so far is done. */
  idle(): Promise<void>;
  /** Fires when the status of some worktree changed, or one was taken away. */
  onDidChange: vscode.Event<void>;
}

/**
 * Keeps the status of every worktree, with its preview of a conflict, both from one reading, so that whoever listens gets them in one change. It decides nothing: the core says
 * what the statuses show, and when the preview is worth asking. A reading that failed is a status,
 * and its detail goes to the output channel, one line for each reading, while it lasts; so does the failure of the calculation of a preview, both with no secret in them. Everything it creates goes to `context.subscriptions`.
 */
export function createWorktreeStates(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): WorktreeStates {
  const changed = new vscode.EventEmitter<void>();
  const listChanged = new vscode.EventEmitter<readonly string[]>();
  const statuses = new Map<string, WorktreeState>();
  // What the window worked out for each pair of commits: a reading of a worktree whose commits did not move does not ask git for the preview again. A new window remembers nothing.
  const previews = createRememberedPreviews();
  let tracked = new Set<string>();
  let listed = false;
  let disposed = false;
  context.subscriptions.push(changed, listChanged, { dispose: () => (disposed = true) });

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

  // The reading of each worktree that is asked and has not started: asking again before it starts is asking for the same reading.
  const notStarted = new Map<string, Promise<void>>();

  const readOne = (path: string): Promise<void> => {
    const waiting = notStarted.get(path);
    if (waiting) return waiting;
    // The one before may have thrown; this one reads all the same, and the throw is told by whoever asked for that one.
    const run = async (): Promise<void> => {
      notStarted.delete(path);
      await acquire();
      let state: WorktreeState;
      let previewFailure: string | undefined;
      try {
        ({ state, previewFailure } = await readWorktreeState(ports.git, path, previews));
      } finally {
        release();
      }
      // A worktree that left the Stories folder while it was read has no status to give.
      if (disposed || !tracked.has(path)) return;
      if (state.status.kind === 'failed') output.appendLine(worktreeFailureLine(path, withoutSecret(state.status.detail)));
      // The preview that failed is no warning: the row is only without it, and this line is for whoever wants to know why. A remote may be named in the error with its user and password, in the reading as in the preview.
      if (previewFailure !== undefined) output.appendLine(worktreeFailureLine(path, withoutSecret(previewFailure)));
      const before = statuses.get(path);
      statuses.set(path, state);
      if (JSON.stringify(before) !== JSON.stringify(state)) changed.fire();
    };
    const next = (queues.get(path) ?? Promise.resolve()).then(run, run);
    queues.set(path, next);
    notStarted.set(path, next);
    // A reading that throws is told by whoever asked for it; the cleanup must not make a rejection of its own.
    const forget = (): void => {
      if (queues.get(path) === next) queues.delete(path);
    };
    void next.then(forget, forget);
    return next;
  };

  return {
    statuses: () => statuses,
    paths: () => [...tracked],
    onDidChange: changed.event,
    onDidChangeWorktrees: listChanged.event,
    idle: async () => {
      await Promise.all(queues.values());
    },
    async read(paths) {
      await Promise.all(paths.filter((path) => tracked.has(path)).map(readOne));
    },
    async readAll(paths) {
      const before = tracked;
      tracked = new Set(paths);
      const gone = [...statuses.keys()].filter((path) => !tracked.has(path));
      for (const path of gone) statuses.delete(path);
      if (gone.length > 0) changed.fire();
      // The first list is a change even when it is empty, so that whoever listens learns there is nothing to watch.
      const same = listed && before.size === tracked.size && [...tracked].every((path) => before.has(path));
      listed = true;
      if (!same) listChanged.fire([...tracked]);
      await Promise.all(paths.map(readOne));
    },
  };
}
