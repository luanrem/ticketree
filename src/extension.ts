import type * as vscode from 'vscode';
import { createNodeClaudeCli } from './node/claude-cli.ts';
import { createSystemClock } from './node/clock.ts';
import { createNodeDisk } from './node/disk.ts';
import { createNodeGh } from './node/gh.ts';
import { createNodeGit } from './node/git.ts';
import { createNodeInstall } from './node/install.ts';
import { ownLoginEnvironment } from './vscode/own-github-login.ts';
import { start, type TestApi } from './vscode/start.ts';

// The entry point VS Code calls. This is the only file that builds the real adapters
// (src/node) and hands them to the thin layer.

// It returns what the test inside VS Code reads (test-in-vscode/); VS Code ignores it.
export function activate(context: vscode.ExtensionContext): TestApi {
  // Git and gh get the same source of the environment of each call: the install and the Claude CLI keep the environment as it comes (docs/features/33-own-github-login.md).
  const environment = ownLoginEnvironment(process.env);
  const git = createNodeGit({ environment });
  const gh = createNodeGh({ environment });
  return start(context, { disk: createNodeDisk(), git, gh, install: createNodeInstall(), claudeCli: createNodeClaudeCli(), clock: createSystemClock() });
}

export function deactivate(): void {
  // Everything is disposed through context.subscriptions.
}
