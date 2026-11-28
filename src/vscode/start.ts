import * as vscode from 'vscode';
import type { DiskPort, GitPort } from '../core/ports.ts';
import { registerFileDecorations } from './file-decorations.ts';
import { registerFileStatusBar } from './file-status-bar.ts';
import { createIdentityReader } from './identity.ts';
import { registerReferenceView } from './reference-view.ts';
import { registerStoriesView, type TestApi } from './stories-view.ts';

export type { TestApi };

/** What the thin layer asks the outside world for. `src/extension.ts` builds the real ones, the simulator builds examples. */
export interface Ports {
  disk: DiskPort;
  git: GitPort;
}

/**
 * Wires the extension to VS Code. Features register their views, commands and items here.
 *
 * It takes everything it needs as arguments, so the simulator can call it with example data
 * and the imitation of vscode. It returns what only the test inside VS Code uses.
 */
export function start(context: vscode.ExtensionContext, ports: Ports): TestApi {
  // The detail of what fails goes here; the screen only gets a sentence (DESIGN.md C11).
  const output = vscode.window.createOutputChannel('Ticketree');
  context.subscriptions.push(output);
  // One reading of the Stories folder feeds the tree and the decorations of the files.
  const reader = createIdentityReader(context, ports, output);
  registerFileDecorations(context, ports, output, reader);
  registerFileStatusBar(context, output, reader);
  const api = registerStoriesView(context, reader);
  registerReferenceView(context, ports, output);
  return api;
}
