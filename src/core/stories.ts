import { compareNames, parseIssueKey, type IssueKey } from './issue-key.ts';
import { readIssueFile, type IssueFile } from './issue-file.ts';
import type { DiskPort } from './ports.ts';
import type { StoriesSettings } from './settings.ts';

/** The state folder, inside the Stories folder. It holds the extension's own data and is never shown. */
export const STATE_FOLDER = '.ticketree';

const ISSUE_FILE = 'ticket.md';

export interface Story {
  key: IssueKey;
  /** What the issue file says; undefined when the folder has no issue file yet. */
  issue: IssueFile | undefined;
}

/** A folder of the Stories folder that is not a Story. It is only listed. */
export interface OtherFolder {
  name: string;
}

export interface StoriesModel {
  /** In ascending order of number. */
  stories: Story[];
  /** In the order of the Explorer. */
  otherFolders: OtherFolder[];
}

/** A folder has its own plan when the plan folder is directly inside it and holds at least one plan ticket. */
async function hasOwnPlan(disk: DiskPort, folder: string, planFolder: string): Promise<boolean> {
  const entries = await disk.list(`${folder}/${planFolder}`);
  return entries.some((entry) => entry.kind === 'file' && entry.name.toLowerCase().endsWith('.md'));
}

/** Reads the Stories folder: which folders are Stories and which are not. */
export async function readStoriesFolder(disk: DiskPort, workspaceRoot: string, settings: StoriesSettings): Promise<StoriesModel> {
  const storiesRoot = `${workspaceRoot}/${settings.storiesFolder}`;
  const storyTypes = new Set(settings.storyIssueTypes.map((type) => type.trim().toLowerCase()).filter((type) => type !== ''));
  const stories: Story[] = [];
  const otherFolders: OtherFolder[] = [];

  const entries = await disk.list(storiesRoot);
  for (const entry of entries) {
    if (entry.kind !== 'directory' || entry.name === STATE_FOLDER) continue;
    const key = parseIssueKey(entry.name);
    if (!key) {
      otherFolders.push({ name: entry.name });
      continue;
    }

    const folder = `${storiesRoot}/${entry.name}`;
    const text = await disk.readText(`${folder}/${ISSUE_FILE}`);
    if (text === undefined) {
      // The Story that was just created and not fetched yet. A folder with a plan of its own is a ticket without a parent.
      if (await hasOwnPlan(disk, folder, settings.planFolder)) otherFolders.push({ name: entry.name });
      else stories.push({ key, issue: undefined });
      continue;
    }

    const issue = readIssueFile(text);
    if (storyTypes.has(issue.type.toLowerCase())) stories.push({ key, issue });
    else otherFolders.push({ name: entry.name });
  }

  stories.sort((a, b) => a.key.number - b.key.number || compareNames(a.key.key, b.key.key));
  otherFolders.sort((a, b) => compareNames(a.name, b.name));
  return { stories, otherFolders };
}
