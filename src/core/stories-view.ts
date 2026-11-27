import type { DiskPort } from './ports.ts';
import type { Row } from './row.ts';
import type { StoriesSettings } from './settings.ts';
import { readStoriesFolder, type OtherFolder, type StoriesModel, type Story } from './stories.ts';

/** What the Stories view shows: its rows and the text that stands in when there is no Story (DESIGN.md C10). */
export interface StoriesView {
  rows: Row[];
  message: string | undefined;
}

function storyTooltip(story: Story): string {
  const { issue } = story;
  const first = issue?.summary ? `${story.key.key} ${issue.summary}` : story.key.key;
  return issue?.status && issue.fetchedOn ? `${first}\n${issue.status}, as of ${issue.fetchedOn}` : first;
}

function storyRow(story: Story): Row {
  const { shortKey } = story.key;
  const summary = story.issue?.summary;
  return {
    id: `story:${story.key.key}`,
    kind: 'story',
    label: summary ? `${shortKey} ${summary}` : shortKey,
    highlights: [[0, shortKey.length]],
    description: '',
    icon: 'circle-filled',
    iconColor: 'charts.blue',
    tooltip: storyTooltip(story),
    initialState: 'none',
    children: [],
  };
}

function otherFolderRow(folder: OtherFolder): Row {
  return {
    id: `otherFolder:${folder.name}`,
    kind: 'otherFolder',
    label: folder.name,
    highlights: [],
    description: '',
    icon: 'folder',
    iconColor: undefined,
    tooltip: undefined,
    initialState: 'none',
    children: [],
  };
}

function otherFoldersRow(folders: OtherFolder[]): Row {
  return {
    id: 'otherFolders',
    kind: 'otherFolders',
    label: 'Other folders',
    highlights: [],
    description: `(${folders.length})`,
    icon: 'folder',
    iconColor: undefined,
    tooltip: undefined,
    initialState: 'collapsed',
    children: folders.map(otherFolderRow),
  };
}

/** The rows and the message of the Stories view, from what was read in the Stories folder. */
export function buildStoriesView(model: StoriesModel, settings: StoriesSettings): StoriesView {
  const rows = model.stories.map(storyRow);
  if (model.otherFolders.length > 0) rows.push(otherFoldersRow(model.otherFolders));
  return {
    rows,
    message: model.stories.length === 0 ? `No Stories found in ${settings.storiesFolder}.` : undefined,
  };
}

/** Reads the Stories folder and builds the view. With no workspace folder open it is the same as a Stories folder that is not there. */
export async function loadStoriesView(disk: DiskPort, workspaceRoot: string | undefined, settings: StoriesSettings): Promise<StoriesView> {
  const model = workspaceRoot === undefined ? { stories: [], otherFolders: [] } : await readStoriesFolder(disk, workspaceRoot, settings);
  return buildStoriesView(model, settings);
}
