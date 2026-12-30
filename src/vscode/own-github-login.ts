import * as vscode from 'vscode';
import { callEnvironment, ownGitHubLoginIsOn, type CallEnvironmentSource, type Environment } from '../core/call-environment.ts';

/**
 * Reads `ticketree.useOwnGitHubLogin` as it is now. Only the value of the user settings counts, never the one of the workspace or of the folder: VS Code still reads the `settings.json` of a
 * workspace that carries the key, and a file of a project must not turn on the use of the whole login of the user by itself. `inspect` throws when VS Code cannot read the settings.
 */
export function readUseOwnGitHubLogin(): boolean {
  return ownGitHubLoginIsOn(vscode.workspace.getConfiguration('ticketree').inspect<unknown>('useOwnGitHubLogin')?.globalValue);
}

/** The source of the environment of each call to git and to gh: the setting is read at each call, so that a change counts from the next one. `environment` is the one of the process. */
export function ownLoginEnvironment(environment: Environment): CallEnvironmentSource {
  return () => callEnvironment(environment, readUseOwnGitHubLogin());
}
