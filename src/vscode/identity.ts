import * as vscode from 'vscode';
import { decorationKey, type StoriesIdentity } from '../core/file-identity.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { issueLinkContextFailureLine, storiesFolderReadingFailureLine, worktreesReadingFailureLine } from '../core/output-lines.ts';
import { ISSUE_URL_BASE_SETTING, ISSUE_URL_BASE_VALID_KEY, resolveIssueUrlBase } from '../core/issue-link.ts';
import type { DocLinks } from '../core/doc-links.ts';
import { INSTALL_COMMANDS_SETTING } from '../core/install.ts';
import { changedLabelColors } from '../core/row.ts';
import { loadStoriesView, rowsOf, type StoriesView, type WorktreeStatuses } from '../core/stories-view.ts';
import { createPrWatch, type PrReadings } from '../core/pr-watch.ts';
import { branchWorktrees, worktreePaths } from '../core/stories.ts';
import type { StoryColor } from '../core/story-colors.ts';
import { readsStoriesAgain, storiesWatchPattern, storyFolderNames, storyNamesFor, type StoryNamesRead, type WatchedChange } from '../core/stories-watch.ts';
import type { GitOpenRequests } from './git-open-requests.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import { QUIET_TIME_MS } from './quiet.ts';
import type { Ports } from './start.ts';
import { currentInstallCommands, currentSettings } from './stories-settings.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import type { UpdatePointStore } from './update-points.ts';
import { showWarning } from './warning.ts';
import { createWorktreeStates } from './worktree-states.ts';
import { watchWorktrees } from './worktree-watchers.ts';
import type { WorkspaceSettings } from './workspace-settings.ts';

/** The section of the settings of the plan: its folder and the markers a plan ticket is read by. */
const PLAN_SETTINGS = 'ticketree.plan';

/** The setting of the Stories folder. */
const STORIES_FOLDER_SETTING = 'ticketree.storiesFolder';

// A change comes in bursts: git writes many files to create a worktree. The Stories folder is read again once the burst is quiet.

/** What one reading of the Stories folder gave: the view of the tree, the identity that tells whose a file is, and the doc links read. */
export interface Reading {
  view: StoriesView;
  identity: StoriesIdentity;
  docLinks: DocLinks;
}

/** The only reader of the Stories folder: the tree and the decorations of the files both take what it read. */
export interface IdentityReader {
  /** The newest reading; while one is in progress, the one that follows it. */
  latest(): Promise<Reading>;
  /** Reads the Stories folder again at once, with no quiet time, and resolves when the tree has what was read: for a file the extension itself just wrote. */
  readAgain(): Promise<void>;
  /** Fires after each reading that a change of the Stories folder or the focus of the window asked for, and when what was read of a worktree, or gh said of its pull request, changed its rows. */
  onDidRead: vscode.Event<void>;
  /** What was last read of each worktree, by the path of its folder; a worktree not read yet is not in it. It changes in place, so ask again at each use. */
  statuses(): WorktreeStatuses;
  /** What gh last said of the pull requests of each worktree, by the path of its folder, as the rows show it. It changes in place, so ask again at each use. */
  prs(): PrReadings;
  /** Resolves when the newest reading of the Stories folder has the status of each worktree read and shown in its rows. */
  statusesRead(): Promise<void>;
  /** Reads these worktrees again, as they are in the list, and resolves when their rows show what was read. A path that is not in the list is not read. */
  readWorktrees(paths: readonly string[]): Promise<void>;
  /** Asks gh again for the pull request of these worktrees, whatever their rows show, without waiting for the answers: the rows change when they come. For the Sync the user asked for, and for the return of the focus to the window after the Create PR page was opened. */
  askPrs(paths: readonly string[]): void;
  /** Fires with the addresses of the rows whose label color changed, in a reading of the Stories folder or of a worktree (DESIGN.md principle 6). */
  onDidChangeLabelColors: vscode.Event<vscode.Uri[]>;
  /** Fires after a reading that changed what some file is decorated with. The first reading, at the start, is not a change. */
  onDidChangeDecorations: vscode.Event<undefined>;
  /** Fires with the folder of a worktree after a second of silence of its own, when a file of it changed on the disk, whether its status changed with it or not. */
  onDidChangeWorktreeFiles: vscode.Event<string>;
}

/**
 * Says the Stories folder may have changed when something in it that the tree reads changes and when the window gets the focus back, once per burst.
 * `storyNames` hands the names of the Story folders of the last reading of `storiesFolder` that gave a model, and nothing before the first one.
 * Everything it creates goes to `context.subscriptions`.
 */
function announceChanges(context: vscode.ExtensionContext, storyNames: (storiesFolder: string) => readonly string[] | undefined, onChange: () => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      onChange();
    }, QUIET_TIME_MS);
  };

  context.subscriptions.push({ dispose: () => clearTimeout(timer) });
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((state) => {
      if (state.focused) soon();
    }),
  );

  // The watcher hears the Stories folder of the settings: a new one takes the place of the watcher of the old one.
  // The plan folder is the one of the settings at each change the watcher hears, so a new one counts at once.
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) return;
  let watcher: vscode.Disposable | undefined;
  const watch = (): void => {
    watcher?.dispose();
    const { storiesFolder } = currentSettings();
    const created = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, storiesWatchPattern({ storiesFolder })));
    const heard =
      (change: WatchedChange) =>
      (uri: vscode.Uri): void => {
        if (readsStoriesAgain(folder.uri.path, uri.path, change, { storiesFolder, planFolder: currentSettings().planFolder }, storyNames(storiesFolder))) soon();
      };
    watcher = vscode.Disposable.from(created, created.onDidCreate(heard('created')), created.onDidChange(heard('changed')), created.onDidDelete(heard('deleted')));
  };
  watch();
  context.subscriptions.push(
    {
      dispose: () => {
        watcher?.dispose();
      },
    },
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(STORIES_FOLDER_SETTING)) watch();
    }),
  );
}

/**
 * Reads the issue URL base of the settings, writes to the output channel why it does not count when it is set and not valid, and sets the context key of `Open in Jira`.
 * Hands back the base when it is valid.
 */
function applyIssueUrlBase(output: vscode.OutputChannel): string | undefined {
  const resolved = resolveIssueUrlBase(vscode.workspace.getConfiguration('ticketree').get('issueUrlBase'));
  if (resolved.outputLine !== undefined) output.appendLine(resolved.outputLine);
  vscode.commands.executeCommand('setContext', ISSUE_URL_BASE_VALID_KEY, resolved.issueUrlBase !== undefined).then(undefined, (error: unknown) => {
    output.appendLine(issueLinkContextFailureLine(firstLineOfFailure(error)));
  });
  return resolved.issueUrlBase;
}

/**
 * Starts reading the Stories folder, hands each reading to `workspaceSettings` and the worktrees of each to `gitOpenRequests`, and reads it again at each change the watcher reports and each return of the focus, whether
 * the Stories view is open or not. Everything it creates goes to `context.subscriptions`.
 */
export function createIdentityReader(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  workspaceSettings: WorkspaceSettings,
  gitOpenRequests: GitOpenRequests,
  noAccess: NoAccessStates,
  running: RunningStates,
  unshallowing: UnshallowingStates,
  updatePoints: UpdatePointStore,
): IdentityReader {
  const read = new vscode.EventEmitter<void>();
  const decorationsChanged = new vscode.EventEmitter<undefined>();
  const labelColorsChanged = new vscode.EventEmitter<vscode.Uri[]>();
  let disposed = false;
  context.subscriptions.push(read, decorationsChanged, labelColorsChanged, { dispose: () => (disposed = true) });
  const states = createWorktreeStates(context, ports, output);
  const watch = watchWorktrees(context, ports, output, states);
  // What gh said of the pull request of each worktree: an answer changes the rows only, as a reading of a worktree does.
  const prs = createPrWatch({ gh: ports.gh, clock: ports.clock, changed: () => rebuildRows(), log: (line) => output.appendLine(line) });
  context.subscriptions.push({ dispose: () => prs.dispose() });
  /** Everything known of the worktrees, which the rows of the Sub-tasks show, with the install commands of the settings and the Update points as they are now. */
  const worktreesKnown = () => ({
    statuses: states.statuses(),
    noAccess: noAccess.all(),
    running: running.all(),
    unshallowing: unshallowing.all(),
    prs: prs.readings(),
    installCommands: currentInstallCommands(),
    updatePoints: updatePoints.all(),
  });
  const fireLabelColors = (before: Reading, after: Reading): void => {
    const changed = changedLabelColors(before.view.rows, after.view.rows);
    if (changed.length > 0) labelColorsChanged.fire(changed.map((address) => vscode.Uri.from(address)));
  };

  // The colors given in this window, so that a reading does not change one when saving it failed.
  let colorMemory: ReadonlyMap<string, StoryColor> = new Map();
  // Read when the extension turns on and at each change of the setting, and not at each reading, so that the line that says why it does not count goes out once per change.
  let issueUrlBase = applyIssueUrlBase(output);
  // The Story folders of the last reading that gave a model, with the Stories folder it read, for the watcher: a reading that failed does not change them.
  let storyNames: StoryNamesRead | undefined;

  const readOnce = async (): Promise<Reading> => {
    const settings = currentSettings();
    const loaded = await loadStoriesView(ports.disk, ports.git, vscode.workspace.workspaceFolders?.[0]?.uri.fsPath, settings, colorMemory, worktreesKnown(), issueUrlBase).then(
      (result) => {
        colorMemory = result.remembered;
        storyNames = { storiesFolder: settings.storiesFolder, names: storyFolderNames(result.identity.model) };
        // The worktrees are read without the view waiting for them: the rows show what was last read of each, and again when a reading arrives.
        const worktrees = worktreePaths(result.identity.model);
        gitOpenRequests.list(worktrees);
        states.readAll(worktrees).catch((error: unknown) => {
          output.appendLine(worktreesReadingFailureLine(firstLineOfFailure(error)));
        });
        // The pull requests are asked without the view waiting for them either: a worktree new, or on another branch, is asked at once.
        prs.worktrees(branchWorktrees(result.identity.model));
        return result;
      },
      (error: unknown) => {
        // A failure is not "no Stories": no rows and no empty message, and the detail goes to the output channel.
        output.appendLine(storiesFolderReadingFailureLine(settings.storiesFolder, firstLineOfFailure(error)));
        return undefined;
      },
    );
    const reading: Reading = loaded ?? {
      view: { rows: [], message: undefined, warnings: [], diagnostics: [], storyKeys: [], subtaskKeys: new Map() },
      identity: { model: { stories: [], otherFolders: [], diagnostics: [] }, colors: new Map() },
      docLinks: new Map(),
    };
    for (const line of reading.view.diagnostics) output.appendLine(line);
    for (const warning of reading.view.warnings) showWarning(warning, output);

    // A reading that failed shows no Story, and no Story would take every entry of the extension out: the entries wait for a good one.
    await workspaceSettings.storiesRead(loaded?.identity.model);
    return reading;
  };

  // Readings come one after the other, so that two of them never write the colors file at the same time.
  let latest = readOnce();
  const readAgain = (): void => {
    latest = latest.then(async (previous) => {
      const next = await readOnce();
      if (disposed) return next;
      fireLabelColors(previous, next);
      read.fire();
      if (decorationKey(next.identity) !== decorationKey(previous.identity)) decorationsChanged.fire(undefined);
      return next;
    });
  };
  announceChanges(context, (storiesFolder) => storyNamesFor(storyNames, storiesFolder), readAgain);
  // A new Stories folder, issue URL base, plan folder or marker of a plan ticket changes the rows at once: no quiet time, and no wait for the return of the focus.
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      const issueUrlBaseChanged = event.affectsConfiguration(ISSUE_URL_BASE_SETTING);
      if (!issueUrlBaseChanged && !event.affectsConfiguration(PLAN_SETTINGS) && !event.affectsConfiguration(STORIES_FOLDER_SETTING)) return;
      if (issueUrlBaseChanged) issueUrlBase = applyIssueUrlBase(output);
      readAgain();
    }),
  );

  // A reading of a worktree, a repo that lost or got back its access, a Sub-task that began or ended an action of its row, a repo that began or ended its Unshallow, or an answer of gh, changes its row only: the rows are built again from the same reading of the Stories folder.
  const rebuildRows = (): void => {
    latest = latest.then((current) => {
      if (disposed) return current;
      const rows = rowsOf(current.identity.model, current.identity.colors, worktreesKnown(), issueUrlBase, current.docLinks);
      // A status that shows nothing new is no change: the tree does not draw again for it.
      if (JSON.stringify(rows) === JSON.stringify(current.view.rows)) return current;
      const next: Reading = { ...current, view: { ...current.view, rows } };
      fireLabelColors(current, next);
      read.fire();
      return next;
    });
  };
  context.subscriptions.push(states.onDidChange(rebuildRows), noAccess.onDidChange(rebuildRows), running.onDidChange(rebuildRows), unshallowing.onDidChange(rebuildRows));
  // A new install command changes the button `Install` and its tooltip only: the rows are built again from the same readings, with no git asked.
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration(INSTALL_COMMANDS_SETTING)) rebuildRows();
    }),
  );

  const statusesRead = async (): Promise<void> => {
    // The readings of the worktrees are asked while the Stories folder is read; their results are put in the rows after them.
    await latest;
    await states.idle();
    await latest;
  };

  const readWorktrees = async (paths: readonly string[]): Promise<void> => {
    await states.read(paths);
    // A status that changed is put in the rows after the reading that is on: the rows are right when that is over.
    await latest;
  };

  return {
    latest: () => latest,
    readAgain: async () => {
      readAgain();
      await latest;
    },
    statuses: () => states.statuses(),
    prs: () => prs.readings(),
    statusesRead,
    readWorktrees,
    askPrs: (paths) => prs.sync(paths),
    onDidRead: read.event,
    onDidChangeLabelColors: labelColorsChanged.event,
    onDidChangeDecorations: decorationsChanged.event,
    onDidChangeWorktreeFiles: watch.onDidChangeFiles,
  };
}
