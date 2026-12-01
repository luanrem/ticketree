import * as vscode from 'vscode';
import { buildCopiesView, nextStretch, type ActiveFileStretch, type CopiesView } from '../core/copies-view.ts';
import { readFileCopies } from '../core/file-copies.ts';
import { activeFile } from './active-file.ts';
import type { IdentityReader } from './identity.ts';
import type { ReferenceReader } from './reference-view.ts';
import type { Ports } from './start.ts';
import { toTreeItem } from './tree-item.ts';
import type { Row } from '../core/row.ts';

const VIEW_ID = 'ticketree.whereAmI';

// A view that could not be read shows no rows and no empty text, as the Stories view does: the detail goes to the output channel.
const UNREAD: CopiesView = { rows: [], header: undefined, message: undefined };

/**
 * Registers the `Where am I` view (DESIGN.md C4): the file of the active tab and its copies. The core says what the rows, the summary beside
 * the name of the view and the text of an empty view are; this only moves that to the tree. It reads the copies again at each change of
 * tab and after each reading of the Stories folder and of the Reference, and asks for the rows again when what they show changed. Everything it creates goes to `context.subscriptions`.
 */
export function registerWhereAmIView(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, references: ReferenceReader): void {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(changed);

  // The readings come one after the other, so this is the stretch of the reading before the one under way.
  let stretch: ActiveFileStretch | undefined;

  const readOnce = async (): Promise<CopiesView> => {
    try {
      const [{ identity }, clones] = await Promise.all([reader.latest(), references.latest()]);
      // The tab is read after the readings, not before: the one that changed while the readers worked is the one that counts.
      const copies = await readFileCopies(ports.disk, identity.model, clones, activeFile());
      stretch = nextStretch(stretch, copies?.file);
      return buildCopiesView(copies, identity.colors, stretch.stretch);
    } catch (error: unknown) {
      output.appendLine(`Could not read the copies of the active file: ${error instanceof Error ? error.message : String(error)}`);
      return UNREAD;
    }
  };

  // The newest reading. Readings come one after the other, and the view keeps showing the last one until the next arrives.
  let latest = readOnce();
  let queued = false;
  let disposed = false;
  context.subscriptions.push({ dispose: () => (disposed = true) });
  const refresh = (): void => {
    // A burst of changes (a tab change comes as several events) is read once: the reading starts after all of them.
    if (queued) return;
    queued = true;
    latest = latest.then(async (previous) => {
      queued = false;
      const next = await readOnce();
      // A reading that shows nothing new is no change: the tree does not draw again for it.
      if (!disposed && JSON.stringify(next) !== JSON.stringify(previous)) changed.fire();
      return next;
    });
  };

  const treeView = vscode.window.createTreeView<Row>(VIEW_ID, {
    treeDataProvider: {
      onDidChangeTreeData: changed.event,
      getTreeItem: toTreeItem,
      async getChildren(row) {
        if (row) return row.children;
        const view = await latest;
        // Only on a change: setting the message or the description makes the view draw again, and that asks for the rows again.
        if (treeView.message !== view.message) treeView.message = view.message;
        if (treeView.description !== view.header) treeView.description = view.header;
        return view.rows;
      },
    },
  });

  context.subscriptions.push(
    treeView,
    vscode.window.tabGroups.onDidChangeTabs(refresh),
    vscode.window.tabGroups.onDidChangeTabGroups(refresh),
    reader.onDidRead(refresh),
    references.onDidRead(refresh),
  );
}
