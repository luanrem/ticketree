import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
import { fetchItemOf } from '../core/fetch-item.ts';
import { createBackgroundRefresh } from '../core/background-refresh.ts';
import type { LastFetchState } from '../core/last-fetch-watch.ts';
import { createSyncQueue, type SyncProgress } from '../core/sync-queue.ts';
import { reposToSync, SYNC_ALL, SYNC_STORY, SYNC_SUBTASK, worktreesOfRepo, type SyncScope } from '../core/sync-repos.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { ReferenceViewApi } from './reference-view.ts';
import type { Ports } from './start.ts';

/** The views the Sync changes, which show the bar of progress during a round (DESIGN.md C2). `Where am I` is not one of them. */
const PROGRESS_VIEWS = ['ticketree.stories', 'ticketree.reference'];

/** Where the workspaceState keeps the time of the last fetch that counted, in milliseconds since 1970: it is what the item shows when no repo reaches the remote. */
const LAST_FETCH_KEY = 'ticketree.lastFetch';

/**
 * Registers the commands of the buttons `Sync this repo`, `Sync this Story` and `Sync all repos`. They hand the repos the core picks to the one queue of the window, and the queue
 * fetches them one at a time; a request in the middle of another only adds the repos that are not in the round yet. When a repo is done, the Reference and the worktrees of that repo are read again, so the screen changes repo by repo.
 * It decides nothing, and it asks for no confirmation: a Sync changes only what nobody edits. A fetch that fails shows no message: the repo has no access, the output channel gets one line, and the others go on. During a round, the item Busca of the status bar says where the round is, and the views
 * `Stories` and `Reference` show the bar of progress from the first request of a click in the round to its end: a round that only the automatic fetch started has none. Out of a round, the item says how long ago the last fetch was, which the core reads from the repos again at the start, every minute and at the end of each round. The time that counted last is kept in the `workspaceState`, for the item to show when no repo reaches the remote, also after the window is opened again.
 * Everything it creates goes to `context.subscriptions`.
 */
export function registerSync(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, references: ReferenceViewApi, noAccess: NoAccessStates): void {
  // The item is there out of a round too, and hidden while there is no repo to fetch. Its click is Sync all repos, which adds to the round only what is not in it yet.
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
  item.command = SYNC_ALL.command;
  // What the item shows is the core's answer for these two, and for the time.
  let progress: SyncProgress | undefined;
  let reading: LastFetchState = { repos: 0, lastFetch: { kind: 'noRepoCounts' } };
  // The item is touched only when what it shows changes: each touch makes the window draw again, and a reading of the time often says what the one before did.
  let shownNow = '';
  const showItem = (): void => {
    const shown = fetchItemOf({ ...reading, progress }, ports.clock.now());
    const key = JSON.stringify(shown);
    if (key === shownNow) return;
    shownNow = key;
    if (shown.kind === 'hidden') {
      item.hide();
      return;
    }
    item.text = shown.text;
    item.tooltip = shown.kind === 'resting' ? shown.tooltip : undefined;
    item.show();
  };
  // Set while a round goes on: calling it ends the bars of progress, which stay as long as the promise they wait for does, and which a round has only from its first click.
  let endRound: (() => void) | undefined;

  /** The repos a Sync of the scope fetches, from the newest readings of the Stories folder and of the Reference list. */
  const reposOf = async (scope: SyncScope): Promise<ReturnType<typeof reposToSync>> => {
    const [{ identity }, clones] = await Promise.all([reader.latest(), references.reader.latest()]);
    return reposToSync(scope, identity.model, clones);
  };

  // The time of the last fetch of the repos, and the automatic fetch that it decides: the Sync of all repos when the time is 15 minutes old, whether the window has focus or not.
  const refresh = createBackgroundRefresh({
    clock: ports.clock,
    git: ports.git,
    repos: () => reposOf({ kind: 'all' }),
    noAccess: () => new Set(noAccess.all().keys()),
    // The core says which time to keep and when; this only hands it to the workspaceState, and gives it back when the window is turned on.
    stored: context.workspaceState.get<number>(LAST_FETCH_KEY),
    store: (time) => void context.workspaceState.update(LAST_FETCH_KEY, time).then(undefined, (error: unknown) => output.appendLine(`${LAST_FETCH_KEY}: ${error instanceof Error ? error.message : String(error)}`)),
    changed(state) {
      reading = state;
      showItem();
    },
    log: (line) => output.appendLine(line),
    // The queue is made below, with the end of the round told to this.
    queue: {
      get busy() {
        return queue.busy;
      },
      request: (repos, origin) => queue.request(repos, origin),
    },
  });

  const queue = createSyncQueue({
    git: ports.git,
    progress(next) {
      progress = next;
      showItem();
      if (!next) {
        endRound?.();
        endRound = undefined;
        // The fetches of the round changed the time of the repos, and the item that shows the time is back.
        refresh.roundEnded();
      }
    },
    clicked() {
      // The first request of a click in the round, which may be the one that started it: the bar of progress is there from now on, and a round that only the clock asked for has none.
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
    await queue.request(await reposOf(scope));
  };

  // A button of a row hands over the row, which says what to sync; one that is on a row of another kind has nothing to sync.
  const ofRow = (command: string, kind: SyncScope['kind']): vscode.Disposable =>
    vscode.commands.registerCommand(command, async (row?: Row) => {
      if (row?.sync?.kind === kind) await request(row.sync);
    });

  context.subscriptions.push(
    item,
    refresh,
    { dispose: () => endRound?.() },
    // The list of repos changes with the Reference list and with the worktrees: the item appears or goes away, and the time is the one of the repos now.
    // A reading in the middle of a round is not told: the item shows the round, and the end of the round reads.
    reader.onDidRead(() => !progress && void refresh.reread()),
    references.reader.onDidRead(() => !progress && void refresh.reread()),
    ofRow(SYNC_SUBTASK.command, 'subtask'),
    ofRow(SYNC_STORY.command, 'story'),
    // The button of the title and the palette hand over nothing: it is every repo.
    vscode.commands.registerCommand(SYNC_ALL.command, () => request({ kind: 'all' })),
  );
}
