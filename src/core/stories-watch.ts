import { parseIssueKey } from './issue-key.ts';
import type { StoriesSettings } from './settings.ts';
import { ISSUE_FILE, type StoriesModel } from './stories.ts';

/** What the watcher says happened to a path. */
export type WatchedChange = 'created' | 'changed' | 'deleted';

/**
 * The glob, relative to the workspace root, of the Stories folder watcher: the whole Stories folder, at any depth, because a note can be
 * anywhere in a Story. A glob cannot leave out the folders named as an issue, so `readsStoriesAgain` says which of the paths it hears count.
 */
export function storiesWatchPattern(settings: Pick<StoriesSettings, 'storiesFolder'>): string {
  return `${settings.storiesFolder}/**`;
}

/**
 * Whether a change of `path`, in the Stories folder of the workspace at `workspaceRoot`, reads the Stories tree again. Both are written with `/`.
 * `storyNames` are the names of the folders of the first level that the last reading took as a Story (`storyFolderNames`); before the first
 * reading, with none, every folder of the first level named as an issue counts as a Story.
 *
 * It does for what the tree reads: the Stories and Other folders and what is directly in them, the issue file of a Sub-task, the `.git` entry
 * of each folder inside a Sub-task, the plan folder and the plan tickets, and every note, at any depth of a Story, out of the folders of
 * the first level that are Stories and out of what is hidden.
 *
 * It stops there on purpose. What is inside a worktree, or deeper than the first level of a folder that is not a Story, is not read by the
 * tree, and a saved code file must not read it again. The `.git` entry is in because it is the last thing git writes when it creates a
 * worktree, and the tree asks git whether a folder is one; a folder inside a Sub-task counts only when it goes away, because a removed
 * worktree is told as its folder alone, and a file saved directly in a Sub-task does not count. A branch switch writes only inside the
 * worktree, so it shows at the next focus of the window.
 */
export function readsStoriesAgain(
  workspaceRoot: string,
  path: string,
  change: WatchedChange,
  settings: Pick<StoriesSettings, 'storiesFolder' | 'planFolder'>,
  storyNames?: readonly string[],
): boolean {
  const storiesRoot = `${workspaceRoot.replace(/\/+$/, '')}/${settings.storiesFolder}/`;
  if (!path.startsWith(storiesRoot)) return false;
  const names = path.slice(storiesRoot.length).split('/');
  const [first = '', second, third, fourth, ...deeper] = names;
  // A folder of the Stories folder, or what is directly in it.
  if (second === undefined || third === undefined) return true;

  // Deeper in a folder that is not a Story, such as one of Other folders, even one named as an issue like `OPS-7`, or the state folder: the tree
  // reads nothing there. A folder is not a Story when the last reading did not take it as one; before it, when its name is not an issue.
  if (storyNames === undefined ? parseIssueKey(first) === undefined : !storyNames.includes(first)) return false;

  // Under a Story, out of its Sub-tasks: what is hidden, such as `.obsidian/`, is not a note, and neither is all inside it.
  if (parseIssueKey(second) === undefined) return !names.slice(1).some((name) => name.startsWith('.'));

  // In a Sub-task.
  if (deeper.length > 0) return false;
  if (fourth === undefined) return third === ISSUE_FILE || third === settings.planFolder || change === 'deleted';
  return fourth === '.git' || third === settings.planFolder;
}

/** The names of the folders of the Stories of `model`, as the last part of the path of each, to match the paths the watcher hears. */
export function storyFolderNames(model: StoriesModel): string[] {
  return model.stories.map((story) => story.folder.split('/').pop() ?? '');
}

/** The names of the Story folders a reading took (`storyFolderNames`), with the Stories folder it read. */
export interface StoryNamesRead {
  storiesFolder: string;
  names: readonly string[];
}

/**
 * The names of the Story folders for the watcher of `storiesFolder` (`readsStoriesAgain`): the ones of the last reading `read`, when it read that
 * folder. When it read another, as when the setting just changed, there are none until the new folder is read, as before the first reading.
 */
export function storyNamesFor(read: StoryNamesRead | undefined, storiesFolder: string): readonly string[] | undefined {
  return read?.storiesFolder === storiesFolder ? read.names : undefined;
}
