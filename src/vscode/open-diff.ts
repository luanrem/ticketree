import * as vscode from 'vscode';
import { leftAddress, leftOf, LEFT_SCHEME, OPEN_DIFF, rightAddress, unreadableDiff } from '../core/file-diff.ts';
import type { GitPort } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import { showWarning } from './warning.ts';

/**
 * The file system of the left side of a diff, which also gives the right side of a deleted file. VS Code reads a side by its address, and the
 * address says what to read (`leftOf`): a file of the last commit of a worktree, or nothing. The bytes come as git stores them, which a provider of text would scramble for a binary file.
 */
function createLeftFileSystem(git: GitPort): vscode.FileSystemProvider {
  const read = async (uri: vscode.Uri): Promise<Uint8Array> => {
    const asked = leftOf({ scheme: uri.scheme, path: uri.path, query: uri.query });
    if (asked === undefined) throw vscode.FileSystemError.Unavailable(`Not an address of a file of the last commit: ${uri.toString()}`);
    if (asked.kind === 'empty') return new Uint8Array();
    const reading = await git.readCommittedFile(asked.worktree, asked.path);
    if (reading.kind === 'failed') throw vscode.FileSystemError.Unavailable(reading.detail);
    return reading.bytes;
  };
  const refuse = (): never => {
    throw vscode.FileSystemError.NoPermissions('The last commit is read-only');
  };
  return {
    // The last commit does not change under an address while the diff is open: nothing fires.
    onDidChangeFile: new vscode.EventEmitter<vscode.FileChangeEvent[]>().event,
    watch: () => new vscode.Disposable(() => undefined),
    // The size is the bytes that `readFile` gives, so the answer is the read itself.
    stat: async (uri) => ({ type: vscode.FileType.File, ctime: 0, mtime: 0, size: (await read(uri)).length }),
    readDirectory: () => [],
    readFile: read,
    createDirectory: refuse,
    writeFile: refuse,
    delete: refuse,
    rename: refuse,
  };
}

/**
 * Registers the command of the button `Open diff` and of the click on a changed file row, and the read-only file system of the left side of the
 * diff. The command opens nothing but the diff, and writes nothing in the worktree nor in its git folder.
 */
export function registerOpenDiff(context: vscode.ExtensionContext, git: GitPort, output: vscode.OutputChannel): void {
  context.subscriptions.push(
    vscode.workspace.registerFileSystemProvider(LEFT_SCHEME, createLeftFileSystem(git), { isReadonly: true }),
    vscode.commands.registerCommand(OPEN_DIFF.command, async (row: Row) => {
      // The button also shows on a row that has no diff yet (a file in conflict): there is nothing to open.
      const { diff } = row;
      if (diff === undefined) return;
      // The last commit is read before the diff is asked, so a failure is known here and not only inside the editor.
      if (diff.left.kind === 'lastCommit') {
        const reading = await git.readCommittedFile(diff.worktree, diff.left.path);
        if (reading.kind === 'failed') {
          showWarning(unreadableDiff(diff, reading.detail), output);
          return;
        }
      }
      const right = rightAddress(diff);
      await vscode.commands.executeCommand('vscode.diff', vscode.Uri.from(leftAddress(diff)), right.kind === 'disk' ? vscode.Uri.file(right.path) : vscode.Uri.from(right.address), diff.title, {
        preview: true,
      });
    }),
  );
}
