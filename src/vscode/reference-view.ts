import * as vscode from 'vscode';
import { firstLineOfFailure } from '../core/first-line.ts';
import { referenceReposReadingFailureLine } from '../core/output-lines.ts';
import { referenceRepos, type ReferenceFindings } from '../core/reference-repos.ts';
import { buildReferenceView, loadReferenceView, type ReferenceClone, type ReferenceItem, type ReferenceView } from '../core/reference-view.ts';
import { referenceWatchPattern } from '../core/reference-watch.ts';
import { changedLabelColors, labelColorAt, ROW_SCHEME, type Row } from '../core/row.ts';
import { onFocusReturn } from './focus-return.ts';
import type { NoAccessStates } from './no-access.ts';
import { quietly } from './quiet.ts';
import type { Ports } from './start.ts';
import { toTreeItem } from './tree-item.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { showWarning } from './warning.ts';
import type { WorkspaceSettings } from './workspace-settings.ts';

const VIEW_ID = 'ticketree.reference';
const SETTING = 'ticketree.referenceRepos';

const EMPTY: ReferenceView = { rows: [], header: undefined, badge: undefined, warnings: [] };

/** What the file item of the status bar takes from the readings of the Reference. */
export interface ReferenceReader {
  /** The clones of the newest reading; while one is in progress, the one that follows it. Empty when the reading failed. */
  latest(): Promise<readonly ReferenceClone[]>;
  /** The clones and what was found out about each Reference of the list, of the same reading as `latest`. */
  latestReading(): Promise<{ clones: readonly ReferenceClone[]; items: readonly ReferenceItem[] }>;
  /** Fires after each reading that a change inside a Reference, the focus of the window or the list asked for. */
  onDidRead: vscode.Event<void>;
}

/** What `registerReferenceView` hands back. */
export interface ReferenceViewApi {
  reader: ReferenceReader;
  /** Resolves when the newest reading has its entries written, only for the test inside VS Code. */
  written: () => Promise<void>;
  /** Reads the Reference again now, without waiting for a change or for the focus, and resolves when the view shows what was read. */
  reread: () => Promise<void>;
  /** The view itself, for the First run, which starts when it becomes visible. */
  treeView: vscode.TreeView<Row>;
}

/**
 * Registers the `Reference` view. It reads the Reference of `ticketree.referenceRepos` when the extension starts, and again after a
 * change inside a Reference, after the window gets the focus back and after the list changes, and shows what it read: the rows, the
 * summary beside the name of the view and the counter of the icon, and an error notice for each Reference that git could not read.
 * A row has no command. Each reading is also handed to `workspaceSettings`, which gives the Reference their lock and their tab label.
 * A Reference whose repo has no access, after its last fetch, says so. A Reference whose Unshallow runs or waits says `unshallowing…`: the rows are built again, with no git, each time a repo
 * enters `unshallowing` or leaves it. Everything it creates goes to `context.subscriptions`. It hands back the reader of the clones that the status bar follows.
 */
export function registerReferenceView(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  workspaceSettings: WorkspaceSettings,
  noAccess: NoAccessStates,
  unshallowing: UnshallowingStates,
): ReferenceViewApi {
  const read = new vscode.EventEmitter<void>();
  // The rows changed: after each reading, and when a repo enters or leaves `unshallowing`, which is no reading and is not told to who follows the readings.
  const rowsChanged = new vscode.EventEmitter<void>();
  const decorationsChanged = new vscode.EventEmitter<vscode.Uri[]>();
  let disposed = false;
  context.subscriptions.push(read, rowsChanged, decorationsChanged, { dispose: () => (disposed = true) });

  /** What one reading found: the view, and the findings for the settings; undefined when the reading failed, so that it finds nothing out. */
  interface Reading {
    view: ReferenceView;
    findings: ReferenceFindings | undefined;
    clones: ReferenceClone[];
    items: ReferenceItem[];
  }

  const readOnce = (): Promise<Reading> => {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const list = vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos');
    return loadReferenceView(ports.git, root, list, noAccess.all(), unshallowing.all()).then(
      (loaded): Reading => ({ view: loaded, findings: loaded.findings, clones: loaded.clones, items: loaded.items }),
      (error: unknown): Reading => {
        // A failed reading shows no Reference and no empty text; the detail goes to the output channel (DESIGN.md C11).
        output.appendLine(referenceReposReadingFailureLine(firstLineOfFailure(error)));
        return { view: EMPTY, findings: undefined, clones: [], items: [] };
      },
    );
  };

  const treeView: vscode.TreeView<Row> = vscode.window.createTreeView(VIEW_ID, {
    treeDataProvider: {
      onDidChangeTreeData: rowsChanged.event,
      getTreeItem: toTreeItem,
      getChildren: async (row) => (row ? row.children : (await latest).view.rows),
    },
  });
  context.subscriptions.push(treeView);

  const show = (view: ReferenceView): void => {
    treeView.description = view.header;
    treeView.badge = view.badge;
    for (const warning of view.warnings) showWarning(warning, output);
  };

  // The entries of the settings are written after the view is shown, so that the view never waits for the Stories folder or the disk.
  // The newest reading, with its entries written; while one is in progress, the one that follows it.
  let latest = readOnce().then(async ({ view, findings, clones, items }) => {
    show(view);
    await workspaceSettings.referencesRead(findings);
    return { view, clones, items };
  });

  /** Tells the tree, and the decorations of the labels, that the rows of the reading are now those of `next`. */
  const changeRows = (previous: ReferenceView, next: ReferenceView): void => {
    const changed = changedLabelColors(previous.rows, next.rows);
    if (changed.length > 0) decorationsChanged.fire(changed.map((address) => vscode.Uri.from(address)));
    rowsChanged.fire();
  };

  // Readings come one after the other, so that git is never asked about two Reference at once. A reading does not write in the repo
  // (git is asked with no lock on the index), so it does not wake the watcher it comes from.
  const readAgain = (): void => {
    latest = latest.then(async (previous) => {
      // A reading that comes to its turn with the extension off reads nothing.
      if (disposed) return previous;
      const { view, findings, clones, items } = await readOnce();
      if (disposed) return { view, clones, items };
      show(view);
      changeRows(previous.view, view);
      read.fire();
      // A reading that failed found nothing out: the entries of the Reference wait for a good one.
      await workspaceSettings.referencesRead(findings);
      return { view, clones, items };
    });
  };

  // A repo that entered `unshallowing` or left it changes its row only: the rows are built again from the same reading, after the one that is on, and its notices are not shown again.
  const rebuildRows = (): void => {
    latest = latest.then((current) => {
      if (disposed) return current;
      const view = buildReferenceView(current.items, [], unshallowing.all());
      if (JSON.stringify(view.rows) === JSON.stringify(current.view.rows)) return current;
      changeRows(current.view, view);
      return { ...current, view: { ...current.view, rows: view.rows } };
    });
  };
  context.subscriptions.push(unshallowing.onDidChange(rebuildRows));
  const soon = quietly(context, readAgain);

  onFocusReturn(context, soon);

  // The watcher follows the list: a new list gets a new watcher, so a repo that left it stops being heard and one that came is.
  let watcher: vscode.Disposable | undefined;
  const watch = (): void => {
    watcher?.dispose();
    watcher = undefined;
    const folder = vscode.workspace.workspaceFolders?.[0];
    const pattern = referenceWatchPattern(referenceRepos(vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos')));
    if (!folder || pattern === undefined) return;
    const files = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, pattern));
    const listeners = [files.onDidCreate(soon), files.onDidChange(soon), files.onDidDelete(soon)];
    watcher = {
      dispose: () => {
        for (const item of [files, ...listeners]) item.dispose();
      },
    };
  };
  watch();
  context.subscriptions.push(
    {
      dispose: () => {
        watcher?.dispose();
      },
    },
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration(SETTING)) return;
      watch();
      soon();
    }),
  );

  // The label of a row in alert is colored by the decoration of its address, because a native tree cannot color a label by itself.
  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider({
      onDidChangeFileDecorations: decorationsChanged.event,
      async provideFileDecoration(uri) {
        if (uri.scheme !== ROW_SCHEME) return undefined;
        const color = labelColorAt((await latest).view.rows, { scheme: uri.scheme, path: uri.path });
        return color === undefined ? undefined : new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor(color));
      },
    }),
  );

  return {
    treeView,
    reader: {
      latest: async () => (await latest).clones,
      latestReading: async () => {
        const { clones, items } = await latest;
        return { clones, items };
      },
      onDidRead: read.event,
    },
    written: async () => {
      await latest;
    },
    reread: async () => {
      readAgain();
      await latest;
    },
  };
}
