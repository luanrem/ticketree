import type { StoriesIdentity } from './file-identity.ts';
import { keyAndSummary } from './issue-file.ts';
import type { DiskPort, GitPort } from './ports.ts';
import type { Row } from './row.ts';
import type { StoriesSettings } from './settings.ts';
import { readStoriesFolder, type OtherFolder, type StoriesModel, type Story, type Subtask } from './stories.ts';
import { resolveStoryColors, storyColorId, type StoryColor } from './story-colors.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

export type { Warning };

/** What the Stories view shows: its rows, the text that stands in when there is no Story (DESIGN.md C10), and what went wrong. */
export interface StoriesView {
  rows: Row[];
  message: string | undefined;
  /** One for each worktree whose branch could not be told. */
  warnings: Warning[];
  /** Lines for the output channel that are not worth a notice. */
  diagnostics: string[];
  /** The whole key of each Story of the first level, in the order of the rows. The test inside VS Code reads it. */
  storyKeys: string[];
}

function tooltipOf(key: string, issue: Story['issue']): string {
  const first = keyAndSummary(key, issue);
  return issue?.status && issue.fetchedOn ? `${first}\n${issue.status}, as of ${issue.fetchedOn}` : first;
}

/** The id of the color of a Story, which its Sub-tasks with a worktree share; undefined for the default color. */
function colorIdOf(story: Story, colors: ReadonlyMap<string, StoryColor>): string | undefined {
  const color = colors.get(story.key.key);
  return color === undefined ? undefined : storyColorId(color);
}

function branchRow(storyKey: string, subtask: Subtask): Row | undefined {
  const branch = subtask.worktree?.branch;
  if (branch?.kind !== 'branch') return undefined;
  return {
    id: `branch:${storyKey}/${subtask.key.key}`,
    kind: 'branch',
    label: branch.name,
    highlights: [],
    description: '',
    icon: 'git-branch',
    iconColor: undefined,
    labelColor: undefined,
    tooltip: undefined,
    initialState: 'none',
    children: [],
  };
}

function subtaskRow(storyKey: string, subtask: Subtask, storyColor: string | undefined): Row {
  const { shortKey } = subtask.key;
  const withWorktree = subtask.worktree !== undefined;
  const branch = branchRow(storyKey, subtask);
  return {
    id: `subtask:${storyKey}/${subtask.key.key}`,
    kind: 'subtask',
    label: subtask.repo === '' ? shortKey : `${shortKey} ${subtask.repo}`,
    highlights: [[0, shortKey.length]],
    description: withWorktree ? '' : 'no worktree',
    icon: 'repo',
    iconColor: withWorktree ? storyColor : 'disabledForeground',
    labelColor: undefined,
    tooltip: tooltipOf(subtask.key.key, subtask.issue),
    // A Sub-task with a worktree opens even when its branch could not be told: it has a worktree all the same.
    initialState: withWorktree ? 'expanded' : 'none',
    children: branch ? [branch] : [],
  };
}

function storyRow(story: Story, colors: ReadonlyMap<string, StoryColor>): Row {
  const color = colorIdOf(story, colors);
  const { shortKey } = story.key;
  const summary = story.issue?.summary;
  const hasWorktree = story.subtasks.some((subtask) => subtask.worktree !== undefined);
  return {
    id: `story:${story.key.key}`,
    kind: 'story',
    label: summary ? `${shortKey} ${summary}` : shortKey,
    highlights: [[0, shortKey.length]],
    description: '',
    icon: 'circle-filled',
    iconColor: color,
    labelColor: undefined,
    tooltip: tooltipOf(story.key.key, story.issue),
    initialState: story.subtasks.length === 0 ? 'none' : hasWorktree ? 'expanded' : 'collapsed',
    children: story.subtasks.map((subtask) => subtaskRow(story.key.key, subtask, color)),
  };
}

function warningsOf(model: StoriesModel): Warning[] {
  const warnings: Warning[] = [];
  for (const story of model.stories) {
    for (const subtask of story.subtasks) {
      const { worktree } = subtask;
      if (!worktree) continue;
      const where = `${worktree.name} (${subtask.key.shortKey})`;
      if (worktree.branch.kind === 'detachedHead') {
        warnings.push({ text: `Detached HEAD in ${where}.`, button: SHOW_OUTPUT, outputLine: `${worktree.path}: detached HEAD` });
      } else if (worktree.branch.kind === 'failed') {
        warnings.push({ text: `Reading the branch failed in ${where}.`, button: SHOW_OUTPUT, outputLine: `${worktree.path}: ${worktree.branch.detail}` });
      }
    }
  }
  return warnings;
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
    labelColor: undefined,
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
    labelColor: undefined,
    tooltip: undefined,
    initialState: 'collapsed',
    children: folders.map(otherFolderRow),
  };
}

/** The rows and the message of the Stories view, from what was read in the Stories folder. */
export function buildStoriesView(model: StoriesModel, settings: StoriesSettings, colors: ReadonlyMap<string, StoryColor>, colorWarnings: Warning[]): StoriesView {
  const rows = model.stories.map((story) => storyRow(story, colors));
  if (model.otherFolders.length > 0) rows.push(otherFoldersRow(model.otherFolders));
  return {
    rows,
    message: model.stories.length === 0 ? `No Stories found in ${settings.storiesFolder}.` : undefined,
    warnings: [...warningsOf(model), ...colorWarnings],
    diagnostics: model.diagnostics,
    storyKeys: model.stories.map((story) => story.key.key),
  };
}

/** The view; what the same reading says about whose a file is; and the colors given so far in this window, which the next reading takes back. */
export interface LoadedStoriesView {
  view: StoriesView;
  identity: StoriesIdentity;
  remembered: Map<string, StoryColor>;
}

/**
 * Reads the Stories folder, gives the Stories their colors and builds the view. With no workspace folder open it is the same as a
 * Stories folder that is not there. `remembered` is what the last reading gave back.
 */
export async function loadStoriesView(
  disk: DiskPort,
  git: GitPort,
  workspaceRoot: string | undefined,
  settings: StoriesSettings,
  remembered: ReadonlyMap<string, StoryColor>,
): Promise<LoadedStoriesView> {
  if (workspaceRoot === undefined) {
    const identity: StoriesIdentity = { model: { stories: [], otherFolders: [], diagnostics: [] }, colors: new Map() };
    return { view: buildStoriesView(identity.model, settings, identity.colors, []), identity, remembered: new Map(remembered) };
  }
  const model = await readStoriesFolder(disk, git, workspaceRoot, settings);
  const resolved = await resolveStoryColors(disk, `${workspaceRoot}/${settings.storiesFolder}`, model.stories.map((story) => story.key.key), remembered);
  return { view: buildStoriesView(model, settings, resolved.colors, resolved.warnings), identity: { model, colors: resolved.colors }, remembered: resolved.remembered };
}
