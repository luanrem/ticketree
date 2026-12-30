import * as vscode from 'vscode';
import { firstLineOfFailure } from '../core/first-line.ts';
import type { Row } from '../core/row.ts';
import { fetchItemOf, type FetchItemState } from '../core/fetch-item.ts';
import { lastFetchStoringFailureLine, progressFailureLine, syncProgressFailureLine } from '../core/output-lines.ts';
import { createBackgroundRefresh } from '../core/background-refresh.ts';
import { LAST_FETCH_KEY } from '../core/workspace-state-keys.ts';
import { createSyncQueue, type SyncQueue } from '../core/sync-queue.ts';
import { reposToSync, SYNC_ALL, SYNC_STORY, SYNC_SUBTASK, worktreesOfRepo, type SyncRepo, type SyncScope } from '../core/sync-repos.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { ReferenceViewApi } from './reference-view.ts';
import type { Ports } from './start.ts';

/** The views the Sync changes, which show the bar of progress during a round (DESIGN.md C2). `Where am I` is not one of them. */
const PROGRESS_VIEWS = ['ticketree.stories', 'ticketree.reference'];

/**
 * Registers the commands of the buttons `Sync this repo`, `Sync this Story` and `Sync all repos`. They hand the repos the core picks to the one queue of the window, and the queue
 * fetches them one at a time; a request in the middle of another only adds the repos that are not in the round yet. When a repo is done, the Reference and the worktrees of that repo are read again, so the screen changes repo by repo.
 * It decides nothing, and it asks for no confirmation: a Sync changes only what nobody edits. A fetch that fails shows no message: the repo has no access, the output channel gets one line, and the others go on. During a round, the fetch item of the status bar says where the round is, and goes on saying it until the time is read after the end of the round, and the views
 * `Stories` and `Reference` show the bar of progress from the first request of a click in the round to its end: a round that only the automatic fetch started has none. Out of a round, the item says how long ago the last fetch was, which the core reads from the repos again at the start, every minute and at the end of each round. The time that counted last is kept in the `workspaceState`, for the item to show when no repo reaches the remote, also after the window is opened again.
 * Everything it creates goes to `context.subscriptions`. It hands back the Unshallow of the one queue of the window, which the command of the Unshallow shares: it waits its turn, and counts in no round.
 */
export function registerSync(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  references: ReferenceViewApi,
  noAccess: NoAccessStates,
): Pick<SyncQueue, 'requestUnshallow'> {
  // The item is there out of a round too, and hidden while there is no repo to fetch. Its click is Sync all repos, which adds to the round only what is not in it yet.
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right);
  item.command = SYNC_ALL.command;
  // The item is touched only when what it shows changes: each touch makes the window draw again, and a reading of the time often says what the one before did.
  let shownNow = '';
  const showItem = (state: FetchItemState): void => {
    const shown = fetchItemOf(state, ports.clock.now());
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
    // An undefined time deletes the key.
    store: (time) => void context.workspaceState.update(LAST_FETCH_KEY, time).then(undefined, (error: unknown) => output.appendLine(lastFetchStoringFailureLine(firstLineOfFailure(error)))),
    // What the item shows, the round and the time together, is the core's: it holds the end of a round until the time is read again.
    changed: showItem,
    log: (line) => output.appendLine(line),
    // The queue is made below, with the end of the round told to this.
    queue: {
      get busy() {
        return queue.busy;
      },
      request: (repos, origin) => queue.request(repos, origin),
    },
  });

  /** The worktrees of the repo, from the newest reading of the Stories folder. */
  const worktreesOf = async (repo: SyncRepo): Promise<ReturnType<typeof worktreesOfRepo>> => worktreesOfRepo((await reader.latest()).identity.model, repo.name);

  const queue = createSyncQueue({
    git: ports.git,
    progress(next) {
      // The end of a round reads the time again, and the item goes back to it when that reading is told.
      refresh.progress(next);
      if (!next) {
        endRound?.();
        endRound = undefined;
      }
    },
    clicked() {
      // The first request of a click in the round, which may be the one that started it: the bar of progress is there from now on, and a round that only the clock asked for has none.
      if (endRound) return;
      const round = new Promise<void>((resolve) => (endRound = resolve));
      // The round never rejects, so a bar that fails is the only thing to tell, and it goes to the output channel. Each view asks for its bar alone: one that VS Code
      // refuses at the request gives the line of the Sync, one line for each view, and the other view still asks for its own; one that VS Code takes and fails later gives the line of the view. The Sync goes on.
      for (const viewId of PROGRESS_VIEWS) {
        try {
          void vscode.window.withProgress({ location: { viewId } }, () => round).then(undefined, (error: unknown) => output.appendLine(progressFailureLine(viewId, firstLineOfFailure(error))));
        } catch (error) {
          output.appendLine(syncProgressFailureLine(firstLineOfFailure(error)));
        }
      }
    },
    log: (line) => output.appendLine(line),
    wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    async repoDone(repo, outcome, askedByClick) {
      // A fetch that failed puts the repo out of access, one that worked gives it back, and the rereading below shows it: the Reference, the Sub-tasks and the status bar.
      noAccess.fetched(repo, outcome.fetch);
      // The worktrees are listed from the newest reading of the Stories folder, so one made since the window opened is read too.
      const worktrees = await worktreesOf(repo);
      // A repo a click asked for has the pull request of each of its worktrees asked again, whether the fetch went well or not; the step does not wait for the answers, nor does the bar of progress. The automatic fetch asks nothing.
      if (askedByClick) reader.askPrs(worktrees);
      // A repo fetched through a worktree has no row in the Reference view: there is nothing there to read again.
      await Promise.all([repo.advance ? references.reread() : undefined, reader.readWorktrees(worktrees)]);
    },
    async clickedDone(repo) {
      // The queue does not fetch again a repo whose fetch is over in the round: its pull requests are asked again now. A failure goes to the queue, which logs it.
      reader.askPrs(await worktreesOf(repo));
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
    // The list of repos changes with the Reference list and with the worktrees: the item appears or goes away, and the time is the one of the repos now. Every notice goes to the core, which knows if a round goes on.
    reader.onDidRead(() => void refresh.reread()),
    references.reader.onDidRead(() => void refresh.reread()),
    ofRow(SYNC_SUBTASK.command, 'subtask'),
    ofRow(SYNC_STORY.command, 'story'),
    // The button of the title and the palette hand over nothing: it is every repo.
    vscode.commands.registerCommand(SYNC_ALL.command, () => request({ kind: 'all' })),
  );
  return { requestUnshallow: (repo, unshallowed) => queue.requestUnshallow(repo, unshallowed) };
}
