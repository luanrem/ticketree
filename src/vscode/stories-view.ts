import * as vscode from 'vscode';
import { labelColorAt, parentRow, ROW_SCHEME, type Row } from '../core/row.ts';
import type { IdentityReader } from './identity.ts';
import { toTreeItem } from './tree-item.ts';

const VIEW_ID = 'ticketree.stories';

/**
 * The part of what `activate` hands back, only for the test inside VS Code, that is about the Stories. It is not a command and not a screen.
 * The test reads the Stories from here because VS Code gives no way to read the rows of a native tree.
 */
export interface StoriesTestApi {
  /** The whole key of each Story the view shows at its first level, read the same way the view reads them. */
  storyKeys(): Promise<string[]>;
  /** Resolves when the newest reading of the Stories folder has the status of each worktree read and shown in its rows. */
  statusesRead(): Promise<void>;
}

/** The `Stories` view as it was registered: its tree, for the commands that reveal a row of it, and what the test inside VS Code reads of it. */
export interface RegisteredStoriesView {
  treeView: vscode.TreeView<Row>;
  api: StoriesTestApi;
}

/** Registers the `Stories` view. The tree shows what the reader last read, and asks for its rows again after each reading. */
export function registerStoriesView(context: vscode.ExtensionContext, reader: IdentityReader): RegisteredStoriesView {
  const treeView: { current?: vscode.TreeView<Row> } = {};

  const provider: vscode.TreeDataProvider<Row> = {
    onDidChangeTreeData: reader.onDidRead,
    getTreeItem: toTreeItem,
    async getChildren(row) {
      if (row) return row.children;
      const { view } = await reader.latest();
      // Only on a change: setting the message makes the view draw again, and that asks for the rows again.
      if (treeView.current && treeView.current.message !== view.message) treeView.current.message = view.message;
      return view.rows;
    },
    // `TreeView.reveal` asks for it.
    async getParent(row) {
      return parentRow((await reader.latest()).view.rows, row);
    },
  };

  treeView.current = vscode.window.createTreeView(VIEW_ID, { treeDataProvider: provider });
  context.subscriptions.push(treeView.current);

  // The label of a row is colored by the decoration of its address, because a native tree cannot color a label by itself.
  context.subscriptions.push(
    vscode.window.registerFileDecorationProvider({
      onDidChangeFileDecorations: reader.onDidChangeLabelColors,
      async provideFileDecoration(uri) {
        if (uri.scheme !== ROW_SCHEME) return undefined;
        const color = labelColorAt((await reader.latest()).view.rows, { scheme: uri.scheme, path: uri.path });
        return color === undefined ? undefined : new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor(color));
      },
    }),
  );
  return { treeView: treeView.current, api: { storyKeys: async () => (await reader.latest()).view.storyKeys, statusesRead: () => reader.statusesRead() } };
}
