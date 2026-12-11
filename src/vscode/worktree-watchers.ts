import * as vscode from 'vscode';
import { firstLineOf, firstLineOfFailure } from '../core/first-line.ts';
import { withoutSecret } from '../core/no-access.ts';
import { worktreeFailureLine, worktreeReadingFailureLine, worktreesWatchingFailureLine } from '../core/output-lines.ts';
import { worktreesOfFile, worktreesToRead, worktreeWatchTargets, type WorktreeFolders } from '../core/worktree-watch.ts';
import { quietlyEach, WORKTREE_QUIET_TIME_MS } from './quiet.ts';
import type { Ports } from './start.ts';
import type { WorktreeStates } from './worktree-states.ts';

/** What `watchWorktrees` hands back. */
export interface WorktreeWatch {
  /**
   * Fires with the folder of a worktree after a second of silence of its own, when a file of it was created, changed or deleted, whether
   * the status of the worktree changed with it or not: saving again a file that was already changed leaves the `●` as it was.
   */
  onDidChangeFiles: vscode.Event<string>;
}

/**
 * Reads a worktree again when something in it changes: a file of it, or what git writes in its own folder or in the refs its clone
 * shares when something is committed, pushed or fetched, even from a terminal. It only listens; the readings it asks for write nothing in
 * the folders it watches, so they do not wake it. Each worktree waits for a second of silence of its own before it is read.
 *
 * The watchers follow the list of worktrees: a worktree that came is heard, one that left is not. The clone of a worktree can be anywhere,
 * outside the workspace too, so the watchers are made with a `RelativePattern` on each folder. Everything it creates goes to
 * `context.subscriptions`. It also says when a file of a worktree changed, for whoever shows what is in the files.
 */
export function watchWorktrees(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, states: WorktreeStates): WorktreeWatch {
  const filesChanged = new vscode.EventEmitter<string>();
  context.subscriptions.push(filesChanged);
  let known: WorktreeFolders[] = [];
  let watchers: vscode.Disposable[] = [];
  let disposed = false;
  // What git said about each worktree, so that it is asked once for each one that stays in the list.
  const told = new Map<string, WorktreeFolders>();
  // The newest list wins: a list that was asked while an older one waits for git makes the older one give up.
  let generation = 0;

  const readLater = quietlyEach(
    context,
    (path) => {
      states.read([path]).catch((error: unknown) => {
        output.appendLine(worktreeReadingFailureLine(path, firstLineOfFailure(error)));
      });
    },
    WORKTREE_QUIET_TIME_MS,
  );

  // The same silence as the reading of the status, with a wait of its own for each worktree.
  const tellFilesLater = quietlyEach(context, (path) => filesChanged.fire(path), WORKTREE_QUIET_TIME_MS);

  const heard = (uri: vscode.Uri): void => {
    for (const path of worktreesToRead(uri.fsPath, known)) readLater(path);
    for (const path of worktreesOfFile(uri.fsPath, known)) tellFilesLater(path);
  };

  const foldersOf = async (path: string): Promise<WorktreeFolders> => {
    const cached = told.get(path);
    if (cached) return cached;
    const reading = await ports.git.worktreeGitFolders(path).catch((error: unknown) => ({ kind: 'failed' as const, detail: firstLineOf(error) }));
    if (reading.kind === 'failed') {
      // The worktree is still heard for its own files; its git folders are asked again when the list changes.
      output.appendLine(worktreeFailureLine(path, withoutSecret(reading.detail)));
      return { path, gitDir: undefined, commonDir: undefined };
    }
    const folders = { path, gitDir: reading.gitDir, commonDir: reading.commonDir };
    told.set(path, folders);
    return folders;
  };

  const follow = async (paths: readonly string[]): Promise<void> => {
    const mine = ++generation;
    for (const path of [...told.keys()]) if (!paths.includes(path)) told.delete(path);
    const list = await Promise.all(paths.map(foldersOf));
    if (disposed || mine !== generation) return;
    for (const watcher of watchers) watcher.dispose();
    known = list;
    watchers = worktreeWatchTargets(known).map(({ base, pattern }) => {
      const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(base), pattern));
      return vscode.Disposable.from(watcher, watcher.onDidCreate(heard), watcher.onDidChange(heard), watcher.onDidDelete(heard));
    });
  };

  context.subscriptions.push(
    states.onDidChangeWorktrees((paths) => {
      follow(paths).catch((error: unknown) => {
        output.appendLine(worktreesWatchingFailureLine(firstLineOfFailure(error)));
      });
    }),
    {
      dispose: () => {
        disposed = true;
        for (const watcher of watchers) watcher.dispose();
        watchers = [];
      },
    },
  );

  return { onDidChangeFiles: filesChanged.event };
}
