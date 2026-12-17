import * as vscode from 'vscode';
import { INSTALL_COMMANDS_SETTING } from '../core/install.ts';
import { resolveStoriesSettings, type StoriesSettings } from '../core/settings.ts';

/** Reads the settings the Stories folder depends on, with the value they have now. */
export function currentSettings(): StoriesSettings {
  const settings = vscode.workspace.getConfiguration('ticketree');
  return resolveStoriesSettings({
    storiesFolder: settings.get('storiesFolder'),
    storyIssueTypes: settings.get('storyIssueTypes'),
    planFolder: settings.get('plan.folder'),
    repoMarker: settings.get('plan.repoMarker'),
    doneMarker: settings.get('plan.doneMarker'),
    blockedByMarker: settings.get('plan.blockedByMarker'),
  });
}

/** Reads the value of `ticketree.installCommands` as it is now, whatever its type: the core takes what counts of it. */
export function currentInstallCommands(): unknown {
  return vscode.workspace.getConfiguration().get<unknown>(INSTALL_COMMANDS_SETTING);
}

/** Reads the value of `ticketree.commitMessageTemplate` as it is now, whatever its type: the core takes what counts of it. */
export function currentCommitMessageTemplate(): unknown {
  return vscode.workspace.getConfiguration('ticketree').get<unknown>('commitMessageTemplate');
}
