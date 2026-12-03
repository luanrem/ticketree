import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { createSyncQueue } from '../core/sync-queue.ts';
import { reposToSync, SYNC_SUBTASK, worktreesOfRepo } from '../core/sync-repos.ts';
import type { IdentityReader } from './identity.ts';
import type { ReferenceViewApi } from './reference-view.ts';
import type { Ports } from './start.ts';

/**
 * Registers the command of the button `Sync this repo`. It hands the repos the core picks to the one queue of the window, and the queue
 * fetches them one at a time. When a repo is done, the Reference and the worktrees of that repo are read again, so the screen changes repo by repo.
 * It decides nothing, and it asks for no confirmation: a Sync changes only what nobody edits. Everything it creates goes to `context.subscriptions`.
 */
export function registerSync(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, references: ReferenceViewApi): void {
  const queue = createSyncQueue({
    git: ports.git,
    log: (line) => output.appendLine(line),
    async repoDone(repo) {
      // The worktrees are listed from the newest reading of the Stories folder, so one made since the window opened is read too.
      const { identity } = await reader.latest();
      // A repo fetched through a worktree has no row in the Reference view: there is nothing there to read again.
      await Promise.all([repo.advance ? references.reread() : undefined, reader.readWorktrees(worktreesOfRepo(identity.model, repo.name))]);
    },
  });

  context.subscriptions.push(
    vscode.commands.registerCommand(SYNC_SUBTASK.command, async (row: Row) => {
      // The button is only on a Sub-task with a worktree; the command has nothing to sync for a row that has no scope.
      if (row.sync === undefined) return;
      const [{ identity }, clones] = await Promise.all([reader.latest(), references.reader.latest()]);
      await queue.request(reposToSync(row.sync, identity.model, clones));
    }),
  );
}
