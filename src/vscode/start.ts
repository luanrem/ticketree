import * as vscode from 'vscode';
import type { DiskPort, GitPort } from '../core/ports.ts';
import { registerStoriesView } from './stories-view.ts';

/** What the thin layer asks the outside world for. `src/extension.ts` builds the real ones, the simulator builds examples. */
export interface Ports {
  disk: DiskPort;
  git: GitPort;
}

/**
 * Wires the extension to VS Code. Features register their views, commands and items here.
 *
 * It takes everything it needs as arguments, so the simulator can call it with example data
 * and the imitation of vscode.
 */
export function start(context: vscode.ExtensionContext, ports: Ports): void {
  // The detail of what fails goes here; the screen only gets a sentence (DESIGN.md C11).
  const output = vscode.window.createOutputChannel('Ticketree');
  context.subscriptions.push(output);
  registerStoriesView(context, ports, output);
}
