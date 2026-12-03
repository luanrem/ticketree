import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { createSyncQueue } from '../core/sync-queue.ts';
import { reposToSync, SYNC_ALL, SYNC_STORY, SYNC_SUBTASK, worktreesOfRepo, type SyncScope } from '../core/sync-repos.ts';
import type { IdentityReader } from './identity.ts';
import type { ReferenceViewApi } from './reference-view.ts';
import type { Ports } from './start.ts';

/**
 * Registers the commands of the buttons `Sync this repo`, `Sync this Story` and `Sync all repos`. They hand the repos the core picks to the one queue of the window, and the queue
 * fetches them one at a time; a request in the middle of another only adds the repos that are not in the round yet. When a repo is done, the Reference and the worktrees of that repo are read again, so the screen changes repo by repo.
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

  const request = async (scope: SyncScope): Promise<void> => {
    const [{ identity }, clones] = await Promise.all([reader.latest(), references.reader.latest()]);
    await queue.request(reposToSync(scope, identity.model, clones));
  };

  // A button of a row hands over the row, which says what to sync; one that is on a row of another kind has nothing to sync.
  const ofRow = (command: string, kind: SyncScope['kind']): vscode.Disposable =>
    vscode.commands.registerCommand(command, async (row?: Row) => {
      if (row?.sync?.kind === kind) await request(row.sync);
    });

  context.subscriptions.push(
    ofRow(SYNC_SUBTASK.command, 'subtask'),
    ofRow(SYNC_STORY.command, 'story'),
    // The button of the title and the palette hand over nothing: it is every repo.
    vscode.commands.registerCommand(SYNC_ALL.command, () => request({ kind: 'all' })),
  );
}
