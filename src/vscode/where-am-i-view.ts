import * as vscode from 'vscode';
import { buildCopiesView, hasEditorCopies, nextStretch, type ActiveFileStretch, type CopiesView } from '../core/copies-view.ts';
import { REFERENCE_COPY_KEY } from '../core/copy-target.ts';
import { readFileCopies } from '../core/file-copies.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { copiesReadingFailureLine, editorButtonsContextFailureLine } from '../core/output-lines.ts';
import { changedLabelColors, labelColorAt, ROW_SCHEME, type Row } from '../core/row.ts';
import { activeFile } from './active-file.ts';
import type { IdentityReader } from './identity.ts';
import type { ReferenceReader } from './reference-view.ts';
import type { Ports } from './start.ts';
import { toTreeItem } from './tree-item.ts';

const VIEW_ID = 'ticketree.whereAmI';

// A view that could not be read shows no rows and no empty text, as the Stories view does: the detail goes to the output channel.
const UNREAD: CopiesView = { rows: [], header: undefined, message: undefined, outputLines: [], editorCopies: undefined };

/**
 * Registers the `Where am I` view (DESIGN.md C4): the file of the active tab and its copies. The core says what the rows, the summary beside
 * the name of the view and the text of an empty view are; this only moves that to the tree. It reads the copies again at each change of
 * tab, after each reading of the Stories folder and of the Reference and after a file of a worktree changed on the disk, and asks for the rows again
 * when what they show changed. The label of the Reference in alert is colored by the decoration of its address, because a native tree cannot color
 * a label by itself. A copy that cannot be read is a line of the output channel at each reading, never a notice. At each reading it also sets the context key
 * that says whether the buttons at the top of the editor show (DESIGN.md C7). Everything it creates goes to `context.subscriptions`.
 * It gives the rows those buttons act on, from the newest reading.
 */
export function registerWhereAmIView(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  references: ReferenceReader,
): { editorCopies: () => Promise<CopiesView['editorCopies']>; treeView: vscode.TreeView<Row> } {
  const changed = new vscode.EventEmitter<void>();
  const decorationsChanged = new vscode.EventEmitter<vscode.Uri[]>();
  context.subscriptions.push(changed, decorationsChanged);

  // The readings come one after the other, so this is the stretch of the reading before the one under way.
  let stretch: ActiveFileStretch | undefined;

  // What the context key is, so that it is set when it changes and not at each reading.
  let keyValue: boolean | undefined;
  const setKey = async (view: CopiesView): Promise<void> => {
    const value = hasEditorCopies(view);
    if (value === keyValue) return;
    try {
      await vscode.commands.executeCommand('setContext', REFERENCE_COPY_KEY, value);
      keyValue = value;
    } catch (error: unknown) {
      // The next reading tries again, because the value was not kept.
      output.appendLine(editorButtonsContextFailureLine(firstLineOfFailure(error)));
    }
  };

  const readOnce = async (): Promise<CopiesView> => {
    const view = await readCopies();
    await setKey(view);
    return view;
  };

  const readCopies = async (): Promise<CopiesView> => {
    try {
      const [{ identity }, clones] = await Promise.all([reader.latest(), references.latest()]);
      // The tab is read after the readings, not before: the one that changed while the readers worked is the one that counts.
      const copies = await readFileCopies(ports.disk, identity.model, clones, activeFile());
      stretch = nextStretch(stretch, copies?.file);
      const view = buildCopiesView(copies, identity.colors, stretch.stretch);
      for (const line of view.outputLines) output.appendLine(line);
      return view;
    } catch (error: unknown) {
      output.appendLine(copiesReadingFailureLine(firstLineOfFailure(error)));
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
      // A reading that comes to its turn with the extension off reads nothing and sets no key.
      if (disposed) return previous;
      const next = await readOnce();
      // A reading that shows nothing new is no change: the tree does not draw again for it.
      if (!disposed && JSON.stringify(next) !== JSON.stringify(previous)) {
        const colors = changedLabelColors(previous.rows, next.rows);
        if (colors.length > 0) decorationsChanged.fire(colors.map((address) => vscode.Uri.from(address)));
        changed.fire();
      }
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
    reader.onDidChangeWorktreeFiles(refresh),
    references.onDidRead(refresh),
    vscode.window.registerFileDecorationProvider({
      onDidChangeFileDecorations: decorationsChanged.event,
      async provideFileDecoration(uri) {
        if (uri.scheme !== ROW_SCHEME) return undefined;
        const color = labelColorAt((await latest).rows, { scheme: uri.scheme, path: uri.path });
        return color === undefined ? undefined : new vscode.FileDecoration(undefined, undefined, new vscode.ThemeColor(color));
      },
    }),
  );

  return { editorCopies: async () => (await latest).editorCopies, treeView };
}
