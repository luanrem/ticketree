import * as vscode from 'vscode';
import { decorationKey, type StoriesIdentity } from '../core/file-identity.ts';
import { resolveStoriesSettings, type StoriesSettings } from '../core/settings.ts';
import { loadStoriesView, type StoriesView, type Warning } from '../core/stories-view.ts';
import type { StoryColor } from '../core/story-colors.ts';
import { storiesWatchPattern } from '../core/stories-watch.ts';
import type { Ports } from './start.ts';
import { syncTabLabelEntries } from './tab-labels.ts';

// A change comes in bursts: git writes many files to create a worktree. The Stories folder is read again once the burst is quiet.
const QUIET_TIME_MS = 300;

/** What one reading of the Stories folder gave: the view of the tree, and the identity that tells whose a file is. */
export interface Reading {
  view: StoriesView;
  identity: StoriesIdentity;
}

/** The only reader of the Stories folder: the tree and the decorations of the files both take what it read. */
export interface IdentityReader {
  /** The newest reading; while one is in progress, the one that follows it. */
  latest(): Promise<Reading>;
  /** Fires after each reading that a change of the Stories folder or the focus of the window asked for. */
  onDidRead: vscode.Event<void>;
  /** Fires after a reading that changed what some file is decorated with. The first reading, at the start, is not a change. */
  onDidChangeDecorations: vscode.Event<undefined>;
}

/** Reads the settings the Stories folder depends on, with the value they have now. */
function currentSettings(): StoriesSettings {
  const settings = vscode.workspace.getConfiguration('ticketree');
  return resolveStoriesSettings({
    storiesFolder: settings.get('storiesFolder'),
    storyIssueTypes: settings.get('storyIssueTypes'),
    planFolder: settings.get('plan.folder'),
    repoMarker: settings.get('plan.repoMarker'),
  });
}

/** Writes the detail to the output channel and shows the notice; the button, if picked, takes the user to the detail. */
function showWarning(warning: Warning, output: vscode.OutputChannel): void {
  output.appendLine(warning.outputLine);
  // Not awaited: the notice stays until the user answers, and the reading must not wait for that.
  vscode.window.showErrorMessage(warning.text, warning.button).then(
    (choice) => {
      if (choice === warning.button) output.show();
    },
    (error: unknown) => output.appendLine(`Could not show a notice: ${error instanceof Error ? error.message : String(error)}`),
  );
}

/**
 * Says the Stories folder may have changed when something in it changes and when the window gets the focus back, once per burst.
 * Everything it creates goes to `context.subscriptions`.
 */
function announceChanges(context: vscode.ExtensionContext, onChange: () => void): void {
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

  // A new setting for the Stories folder is not watched until the window is loaded again; the reading already follows it at the next focus.
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (folder) {
    const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, storiesWatchPattern(currentSettings())));
    context.subscriptions.push(watcher, watcher.onDidCreate(soon), watcher.onDidChange(soon), watcher.onDidDelete(soon));
  }
}

/**
 * Starts reading the Stories folder, and reads it again at each change the watcher reports and each return of the focus, whether
 * the Stories view is open or not. Everything it creates goes to `context.subscriptions`.
 */
export function createIdentityReader(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): IdentityReader {
  const read = new vscode.EventEmitter<void>();
  const decorationsChanged = new vscode.EventEmitter<undefined>();
  let disposed = false;
  context.subscriptions.push(read, decorationsChanged, { dispose: () => (disposed = true) });

  // The colors given in this window, so that a reading does not change one when saving it failed.
  let colorMemory: ReadonlyMap<string, StoryColor> = new Map();

  const readOnce = async (): Promise<Reading> => {
    const settings = currentSettings();
    const loaded = await loadStoriesView(ports.disk, ports.git, vscode.workspace.workspaceFolders?.[0]?.uri.fsPath, settings, colorMemory).then(
      (result) => {
        colorMemory = result.remembered;
        return result;
      },
      (error: unknown) => {
        // A failure is not "no Stories": no rows and no empty message, and the detail goes to the output channel.
        output.appendLine(`Could not read ${settings.storiesFolder}: ${error instanceof Error ? error.message : String(error)}`);
        return undefined;
      },
    );
    const reading: Reading = loaded ?? {
      view: { rows: [], message: undefined, warnings: [], diagnostics: [], storyKeys: [] },
      identity: { model: { stories: [], otherFolders: [], diagnostics: [] }, colors: new Map() },
    };
    for (const line of reading.view.diagnostics) output.appendLine(line);
    for (const warning of reading.view.warnings) showWarning(warning, output);

    // A reading that failed shows no Story, and no Story would take every entry of the extension out: the labels wait for a good one.
    const folder = vscode.workspace.workspaceFolders?.[0];
    if (loaded && folder) {
      const labelWarnings = await syncTabLabelEntries(ports, folder, settings, loaded.identity).catch((error: unknown) => {
        output.appendLine(`Could not update the tab labels: ${error instanceof Error ? error.message : String(error)}`);
        return [];
      });
      for (const warning of labelWarnings) showWarning(warning, output);
    }
    return reading;
  };

  // Readings come one after the other, so that two of them never write the colors file at the same time.
  let latest = readOnce();
  const readAgain = (): void => {
    latest = latest.then(async (previous) => {
      const next = await readOnce();
      if (disposed) return next;
      read.fire();
      if (decorationKey(next.identity) !== decorationKey(previous.identity)) decorationsChanged.fire(undefined);
      return next;
    });
  };
  announceChanges(context, readAgain);

  return { latest: () => latest, onDidRead: read.event, onDidChangeDecorations: decorationsChanged.event };
}
