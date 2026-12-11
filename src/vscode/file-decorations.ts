import * as vscode from 'vscode';
import { decorateFile } from '../core/file-identity.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { decorationFailureLine } from '../core/output-lines.ts';
import type { IdentityReader } from './identity.ts';
import type { Ports } from './start.ts';

/**
 * Gives the files of the worktrees their badge, in the color of the Story, on the tabs and in the Explorer (DESIGN.md C7).
 * It decides nothing: the core says which files get what. It does not carry the badge up to the folders (`propagate`).
 */
export function registerFileDecorations(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader): void {
  const provider: vscode.FileDecorationProvider = {
    onDidChangeFileDecorations: reader.onDidChangeDecorations,
    async provideFileDecoration(uri) {
      const { identity } = await reader.latest();
      const address = { scheme: uri.scheme, path: uri.fsPath };
      const decoration = await decorateFile(ports.disk, identity, address).catch((error: unknown) => {
        output.appendLine(decorationFailureLine(address.path, firstLineOfFailure(error)));
        return undefined;
      });
      if (!decoration) return undefined;
      return new vscode.FileDecoration(decoration.badge, decoration.tooltip, decoration.colorId === undefined ? undefined : new vscode.ThemeColor(decoration.colorId));
    },
  };
  context.subscriptions.push(vscode.window.registerFileDecorationProvider(provider));
}
