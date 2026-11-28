import * as vscode from 'vscode';
import { referenceRepos, type ReferenceFindings } from '../core/reference-repos.ts';
import { loadReferenceView, type ReferenceView } from '../core/reference-view.ts';
import { referenceWatchPattern } from '../core/reference-watch.ts';
import { changedLabelColors, labelColorAt, ROW_SCHEME, type Row } from '../core/row.ts';
import { quietly } from './quiet.ts';
import type { Ports } from './start.ts';
import { toTreeItem } from './tree-item.ts';
import { showWarning } from './warning.ts';
import type { WorkspaceSettings } from './workspace-settings.ts';

const VIEW_ID = 'ticketree.reference';
const SETTING = 'ticketree.referenceRepos';

const EMPTY: ReferenceView = { rows: [], header: undefined, badge: undefined, warnings: [] };

/**
 * Registers the `Reference` view. It reads the Reference of `ticketree.referenceRepos` when the extension starts, and again after a
 * change inside a Reference, after the window gets the focus back and after the list changes, and shows what it read: the rows, the
 * summary beside the name of the view and the counter of the icon, and an error notice for each Reference that git could not read.
 * A row has no command. Each reading is also handed to `workspaceSettings`, which gives the Reference their lock and their tab label.
 * Everything it creates goes to `context.subscriptions`. It returns a function that resolves when the newest reading has its entries written,
 * only for the test inside VS Code.
 */
export function registerReferenceView(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, workspaceSettings: WorkspaceSettings): () => Promise<void> {
  const read = new vscode.EventEmitter<void>();
  const decorationsChanged = new vscode.EventEmitter<vscode.Uri[]>();
  let disposed = false;
  context.subscriptions.push(read, decorationsChanged, { dispose: () => (disposed = true) });

  /** What one reading found: the view, and the findings for the settings; undefined when the reading failed, so that it finds nothing out. */
  interface Reading {
    view: ReferenceView;
    findings: ReferenceFindings | undefined;
  }

  const readOnce = (): Promise<Reading> => {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const list = vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos');
    return loadReferenceView(ports.git, root, list).then(
      (loaded): Reading => ({ view: loaded, findings: loaded.findings }),
      (error: unknown): Reading => {
        // A failed reading shows no Reference and no empty text; the detail goes to the output channel (DESIGN.md C11).
        output.appendLine(`Could not read the Reference repos: ${error instanceof Error ? error.message : String(error)}`);
        return { view: EMPTY, findings: undefined };
      },
    );
  };

  const treeView: vscode.TreeView<Row> = vscode.window.createTreeView(VIEW_ID, {
    treeDataProvider: {
      onDidChangeTreeData: read.event,
      getTreeItem: toTreeItem,
      getChildren: async (row) => (row ? row.children : (await latest).rows),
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
  let latest = readOnce().then(async ({ view, findings }) => {
    show(view);
    await workspaceSettings.referencesRead(findings);
    return view;
  });

  // Readings come one after the other, so that git is never asked about two Reference at once. A reading does not write in the repo
  // (git is asked with no lock on the index), so it does not wake the watcher it comes from.
  const readAgain = (): void => {
    latest = latest.then(async (previous) => {
      const { view, findings } = await readOnce();
      if (disposed) return view;
      show(view);
      const changed = changedLabelColors(previous.rows, view.rows);
      if (changed.length > 0) decorationsChanged.fire(changed.map((address) => vscode.Uri.from(address)));
      read.fire();
      // A reading that failed found nothing out: the entries of the Reference wait for a good one.
      await workspaceSettings.referencesRead(findings);
      return view;
    });
  };
  const soon = quietly(context, readAgain);

  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((state) => {
      if (state.focused) soon();
    }),
  );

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
        const color = labelColorAt((await latest).rows, { scheme: uri.scheme, path: uri.path });
        return color === undefined ? undefined : new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor(color));
      },
    }),
  );

  return async () => {
    await latest;
  };
}
