import * as vscode from 'vscode';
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
