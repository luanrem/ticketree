import type * as vscode from 'vscode';
import { start } from './vscode/start.ts';

// The entry point VS Code calls. This is the only file that builds the real adapters
// (src/node) and hands them to the thin layer.

export function activate(context: vscode.ExtensionContext): void {
  start(context);
}

export function deactivate(): void {
  // Everything is disposed through context.subscriptions.
}
