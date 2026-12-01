import * as vscode from 'vscode';
import type { DiskPort, GitPort } from '../core/ports.ts';
import { registerFileDecorations } from './file-decorations.ts';
import { registerFileStatusBar } from './file-status-bar.ts';
import { createIdentityReader } from './identity.ts';
import { registerOpenCopy } from './open-copy.ts';
import { registerOpenDiff } from './open-diff.ts';
import { registerReferenceView } from './reference-view.ts';
import { registerStoriesView, type StoriesTestApi } from './stories-view.ts';
import { registerWhereAmIView } from './where-am-i-view.ts';
import { createWorkspaceSettings } from './workspace-settings.ts';

/** What `activate` hands back, only for the test inside VS Code. It is not a command and not a screen. */
export interface TestApi extends StoriesTestApi {
  /** Resolves when the newest reading of the Reference has its lock and tab label entries written to the workspace. */
  referencesWritten(): Promise<void>;
}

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
  // The readings of the Stories folder and of the Reference both feed the entries of the two settings of the workspace.
  const workspaceSettings = createWorkspaceSettings(context, ports, output);
  // One reading of the Stories folder feeds the tree and the decorations of the files.
  const reader = createIdentityReader(context, ports, output, workspaceSettings);
  registerFileDecorations(context, ports, output, reader);
  const api = registerStoriesView(context, reader);
  const references = registerReferenceView(context, ports, output, workspaceSettings);
  registerFileStatusBar(context, output, reader, references.reader);
  const whereAmI = registerWhereAmIView(context, ports, output, reader, references.reader);
  registerOpenDiff(context, ports.git, output);
  registerOpenCopy(context, whereAmI.editorCopies);
  return { ...api, referencesWritten: references.written };
}
