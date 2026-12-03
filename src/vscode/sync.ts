import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { createSyncQueue, syncingText } from '../core/sync-queue.ts';
import { reposToSync, SYNC_ALL, SYNC_STORY, SYNC_SUBTASK, worktreesOfRepo, type SyncScope } from '../core/sync-repos.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { ReferenceViewApi } from './reference-view.ts';
import type { Ports } from './start.ts';

/** The views the Sync changes, which show the bar of progress during a round (DESIGN.md C2). `Where am I` is not one of them. */
const PROGRESS_VIEWS = ['ticketree.stories', 'ticketree.reference'];

/**
 * Registers the commands of the buttons `Sync this repo`, `Sync this Story` and `Sync all repos`. They hand the repos the core picks to the one queue of the window, and the queue
 * fetches them one at a time; a request in the middle of another only adds the repos that are not in the round yet. When a repo is done, the Reference and the worktrees of that repo are read again, so the screen changes repo by repo.
 * It decides nothing, and it asks for no confirmation: a Sync changes only what nobody edits. A fetch that fails shows no message: the repo has no access, the output channel gets one line, and the others go on. During a round, the item Busca of the status bar says where the round is, and the views
 * `Stories` and `Reference` show the bar of progress, from the start of the round to its end. Everything it creates goes to `context.subscriptions`.
 */
export function registerSync(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, references: ReferenceViewApi, noAccess: NoAccessStates): void {
  // The item exists only during a round. Its click is Sync all repos, which adds to the round only what is not in it yet.
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
  item.command = SYNC_ALL.command;
  // Set while a round goes on: calling it ends the bars of progress, which stay as long as the promise they wait for does.
  let endRound: (() => void) | undefined;

  const queue = createSyncQueue({
    git: ports.git,
    progress(progress) {
      if (!progress) {
        item.hide();
        endRound?.();
        endRound = undefined;
        return;
      }
      item.text = syncingText(progress);
      item.show();
      if (endRound) return;
      const round = new Promise<void>((resolve) => (endRound = resolve));
      // The round never rejects, so a bar that fails to open is the only thing to tell: it goes to the output channel and the Sync goes on.
      for (const viewId of PROGRESS_VIEWS) {
        void vscode.window.withProgress({ location: { viewId } }, () => round).then(undefined, (error: unknown) => output.appendLine(`${viewId}: ${error instanceof Error ? error.message : String(error)}`));
      }
    },
    log: (line) => output.appendLine(line),
    wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    async repoDone(repo, outcome) {
      // A fetch that failed puts the repo out of access, one that worked gives it back, and the rereading below shows it: the Reference, the Sub-tasks and the status bar.
      noAccess.fetched(repo, outcome.fetch);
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
    item,
    { dispose: () => endRound?.() },
    ofRow(SYNC_SUBTASK.command, 'subtask'),
    ofRow(SYNC_STORY.command, 'story'),
    // The button of the title and the palette hand over nothing: it is every repo.
    vscode.commands.registerCommand(SYNC_ALL.command, () => request({ kind: 'all' })),
  );
}
