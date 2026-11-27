import type * as vscode from 'vscode';
import { createNodeDisk } from './node/disk.ts';
import { createNodeGit } from './node/git.ts';
import { start } from './vscode/start.ts';

// The entry point VS Code calls. This is the only file that builds the real adapters
// (src/node) and hands them to the thin layer.

export function activate(context: vscode.ExtensionContext): void {
  start(context, { disk: createNodeDisk(), git: createNodeGit() });
}

export function deactivate(): void {
  // Everything is disposed through context.subscriptions.
}
