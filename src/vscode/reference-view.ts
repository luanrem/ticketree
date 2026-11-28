import * as vscode from 'vscode';
import { referenceRepos } from '../core/reference-repos.ts';
import { loadReferenceView, type ReferenceView } from '../core/reference-view.ts';
import { referenceWatchPattern } from '../core/reference-watch.ts';
import { changedLabelColors, labelColorAt, ROW_SCHEME, type Row } from '../core/row.ts';
import { quietly } from './quiet.ts';
import type { Ports } from './start.ts';
import { toTreeItem } from './tree-item.ts';
import { showWarning } from './warning.ts';

const VIEW_ID = 'ticketree.reference';
const SETTING = 'ticketree.referenceRepos';

const EMPTY: ReferenceView = { rows: [], header: undefined, badge: undefined, warnings: [] };

/**
 * Registers the `Reference` view. It reads the Reference of `ticketree.referenceRepos` when the extension starts, and again after a
 * change inside a Reference, after the window gets the focus back and after the list changes, and shows what it read: the rows, the
 * summary beside the name of the view and the counter of the icon, and an error notice for each Reference that git could not read.
 * A row has no command. Everything it creates goes to `context.subscriptions`.
 */
export function registerReferenceView(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel): void {
  const read = new vscode.EventEmitter<void>();
  const decorationsChanged = new vscode.EventEmitter<vscode.Uri[]>();
  let disposed = false;
  context.subscriptions.push(read, decorationsChanged, { dispose: () => (disposed = true) });

  const readOnce = (): Promise<ReferenceView> => {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const list = vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos');
    return loadReferenceView(ports.git, root, list).catch((error: unknown) => {
      // A failed reading shows no Reference and no empty text; the detail goes to the output channel (DESIGN.md C11).
      output.appendLine(`Could not read the Reference repos: ${error instanceof Error ? error.message : String(error)}`);
      return EMPTY;
    });
  };

  // The newest reading; while one is in progress, the one that follows it.
  let latest = readOnce();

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
  void latest.then(show);

  // Readings come one after the other, so that git is never asked about two Reference at once. A reading does not write in the repo
  // (git is asked with no lock on the index), so it does not wake the watcher it comes from.
  const readAgain = (): void => {
    latest = latest.then(async (previous) => {
      const next = await readOnce();
      if (disposed) return next;
      show(next);
      const changed = changedLabelColors(previous.rows, next.rows);
      if (changed.length > 0) decorationsChanged.fire(changed.map((address) => vscode.Uri.from(address)));
      read.fire();
      return next;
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
}
