import { keyAndSummary } from './issue-file.ts';
import type { IssueKey } from './issue-key.ts';
import type { DiskPort } from './ports.ts';
import type { StoriesModel, Story, Subtask, Worktree } from './stories.ts';
import { storyColorId, type StoryColor } from './story-colors.ts';

/** What one reading of the Stories folder gives the extension to tell whose a file is: the model and the color of each Story. */
export interface StoriesIdentity {
  model: StoriesModel;
  /** The color of each Story of the model, by its whole key. */
  colors: ReadonlyMap<string, StoryColor>;
}

/** The address of a file as VS Code gives it: the scheme, and the path with `/` as the separator. */
export interface FileAddress {
  scheme: string;
  path: string;
}

/** Whose a file is: of a Sub-task, through the worktree that holds it, or of nobody. */
export type FileOwner = { kind: 'none' } | { kind: 'subtask'; story: Story; subtask: Subtask; worktree: Worktree };

const NOBODY: FileOwner = { kind: 'none' };

/**
 * The Sub-task whose worktree holds the file. Everything else is nobody's: the notes and the plan, the issue files, the state
 * folder, the Reference and any file outside the Stories folder are not inside a worktree, and an address that is not a
 * file on the disk is not either.
 */
export function ownerOfFile(model: StoriesModel, address: FileAddress): FileOwner {
  if (address.scheme !== 'file') return NOBODY;
  for (const story of model.stories) {
    for (const subtask of story.subtasks) {
      // The slash keeps `billing-api-old` out of the worktree `billing-api`.
      if (subtask.worktree && address.path.startsWith(`${subtask.worktree.path}/`)) return { kind: 'subtask', story, subtask, worktree: subtask.worktree };
    }
  }
  return NOBODY;
}

/** The two last digits of the short key, with a zero to the left when there is one digit only. */
function badgeOf(key: IssueKey): string {
  return key.shortKey.slice(-2).padStart(2, '0');
}

/** What the badge, the tab and the Explorer show for a file of a Sub-task (DESIGN.md C7). */
export interface FileDecoration {
  badge: string;
  /** The id of the theme color of the Story; undefined when the Story has no color. */
  colorId: string | undefined;
  tooltip: string;
}

function decorationOf(owner: Extract<FileOwner, { kind: 'subtask' }>, colors: ReadonlyMap<string, StoryColor>): FileDecoration {
  const color = colors.get(owner.story.key.key);
  return {
    badge: badgeOf(owner.subtask.key),
    colorId: color === undefined ? undefined : storyColorId(color),
    tooltip: keyAndSummary(owner.subtask.key.key, owner.subtask.issue),
  };
}

/**
 * The decoration of a file; undefined for a file of nobody and for a folder, which the Explorer also asks about. A path the disk
 * does not know, such as the tab of a file that was just deleted, is not a folder.
 */
export async function decorateFile(disk: DiskPort, identity: StoriesIdentity, address: FileAddress): Promise<FileDecoration | undefined> {
  const owner = ownerOfFile(identity.model, address);
  if (owner.kind === 'none') return undefined;
  if (await disk.isDirectory(address.path)) return undefined;
  return decorationOf(owner, identity.colors);
}

/** What the Arquivo item of the status bar shows for the active file (DESIGN.md C8). */
export interface FileItem {
  text: string;
  /** The id of the theme color of the Story; undefined when the Story has no color. */
  colorId: string | undefined;
  tooltip: string;
}

/** The item for the file of the active tab; undefined, so that the item is hidden, for a file of nobody and for no file at all. */
export function fileItemOf(identity: StoriesIdentity, address: FileAddress | undefined): FileItem | undefined {
  if (!address) return undefined;
  const owner = ownerOfFile(identity.model, address);
  if (owner.kind === 'none') return undefined;
  const color = identity.colors.get(owner.story.key.key);
  return {
    text: `$(circle-filled) ${owner.subtask.key.shortKey} · ${owner.worktree.name}`,
    colorId: color === undefined ? undefined : storyColorId(color),
    tooltip: keyAndSummary(owner.subtask.key.key, owner.subtask.issue),
  };
}

/** A text that is the same for two readings exactly when every file of a worktree gets the same decoration from both. */
export function decorationKey(identity: StoriesIdentity): string {
  const decorations = identity.model.stories.flatMap((story) =>
    story.subtasks.flatMap((subtask) => {
      if (!subtask.worktree) return [];
      const { badge, colorId, tooltip } = decorationOf({ kind: 'subtask', story, subtask, worktree: subtask.worktree }, identity.colors);
      return [[subtask.worktree.path, badge, colorId ?? '', tooltip]];
    }),
  );
  return JSON.stringify(decorations);
}
