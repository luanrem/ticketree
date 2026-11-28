import * as vscode from 'vscode';
import type { Row } from '../core/row.ts';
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
}

/** Registers the `Stories` view. The tree shows what the reader last read, and asks for its rows again after each reading. */
export function registerStoriesView(context: vscode.ExtensionContext, reader: IdentityReader): StoriesTestApi {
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
  };

  treeView.current = vscode.window.createTreeView(VIEW_ID, { treeDataProvider: provider });
  context.subscriptions.push(treeView.current);
  return { storyKeys: async () => (await reader.latest()).view.storyKeys };
}
