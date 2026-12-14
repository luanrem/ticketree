import * as vscode from 'vscode';
import { RESTRICTED_MODE_COMMANDS, RESTRICTED_MODE_NOTICE } from '../core/restricted-mode.ts';

/**
 * Registers, while the workspace is not trusted, the commands VS Code still shows, so that a click gives the notice of Restricted Mode (DESIGN.md C11) and not the
 * error of a command not found. Each click shows the notice again; the button opens the trust screen. Nothing else: no port, no output channel, no state.
 * Disposing it takes the commands away, so that the features can register theirs with the same ids once the trust is granted.
 */
export function registerRestrictedModeNotices(): vscode.Disposable {
  return vscode.Disposable.from(...RESTRICTED_MODE_COMMANDS.map((command) => vscode.commands.registerCommand(command, showNotice)));
}

async function showNotice(): Promise<void> {
  let choice: string | undefined;
  try {
    choice = await vscode.window.showInformationMessage(RESTRICTED_MODE_NOTICE.text, RESTRICTED_MODE_NOTICE.button);
  } catch {
    // In Restricted Mode nothing is created, not even the output channel where the failure would go; the notice not shown changes nothing on the screen.
    return;
  }
  if (choice === RESTRICTED_MODE_NOTICE.button) await vscode.commands.executeCommand(RESTRICTED_MODE_NOTICE.buttonCommand);
}
