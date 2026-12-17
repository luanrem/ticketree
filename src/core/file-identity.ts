import { branchPrOf } from './branch-pr.ts';
import { indicatorsOf } from './indicators.ts';
import { keyAndSummary } from './issue-file.ts';
import type { IssueKey } from './issue-key.ts';
import type { NoAccess } from './no-access.ts';
import type { DiskPort } from './ports.ts';
import { currentPrReading, type PrReadings } from './pr-watch.ts';
import type { ReferenceClone } from './reference-view.ts';
import { worktreesOf, type StoriesModel, type Story, type Subtask, type Worktree } from './stories.ts';
import { storyColorId, type StoryColor } from './story-colors.ts';
import type { WorktreeState } from './worktree-state.ts';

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

/**
 * Whose a file is: of a Sub-task, through the worktree that holds it, of a Reference, through the clone that holds it, or of nobody. The worktree is an extra
 * when it is not the `worktree` of the Sub-task, which `copyNameOf` tells.
 */
export type FileOwner =
  | { kind: 'none' }
  | { kind: 'subtask'; story: Story; subtask: Subtask; worktree: Worktree }
  | { kind: 'reference'; reference: ReferenceClone };

const NOBODY: FileOwner = { kind: 'none' };

/**
 * The Sub-task whose worktree, the primary or an extra, holds the file, or else the Reference whose clone holds it. `references` are the clones git confirmed:
 * a name of the list that is no repo, or whose reading failed, is not one of them, and its files are nobody's. Everything else is
 * nobody's too: the notes and the plan, the issue files, the state folder and any file outside the Stories folder are not inside a
 * worktree, and an address that is not a file on the disk is not either.
 */
export function ownerOfFile(model: StoriesModel, address: FileAddress, references: readonly ReferenceClone[] = []): FileOwner {
  if (address.scheme !== 'file') return NOBODY;
  for (const story of model.stories) {
    for (const subtask of story.subtasks) {
      // The slash keeps `billing-api-old` out of the worktree `billing-api`.
      const worktree = worktreesOf(subtask).find(({ path }) => address.path.startsWith(`${path}/`));
      if (worktree) return { kind: 'subtask', story, subtask, worktree };
    }
  }
  for (const reference of references) {
    // The slash keeps `billing-api-old` out of the Reference `billing-api`.
    if (address.path.startsWith(`${reference.path}/`)) return { kind: 'reference', reference };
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
  // No clones: the Reference has no badge and no color of the extension, so its files are nobody's here.
  const owner = ownerOfFile(identity.model, address);
  if (owner.kind !== 'subtask') return undefined;
  if (await disk.isDirectory(address.path)) return undefined;
  return decorationOf(owner, identity.colors);
}

/** What the file item of the status bar shows for the active file (DESIGN.md C8). */
export interface FileItem {
  text: string;
  /** The id of the theme color of the Story; undefined when the Story has no color. */
  colorId: string | undefined;
  /** Undefined for no tooltip, as for a Reference that is up to date. */
  tooltip: string | undefined;
}

/** What the file item keeps for a worktree whose Pull or Abort update is running: the reading of its worktree and the `no access` of its repo, both as they were at the click. A repo that had no `no access` then has `undefined`. */
export interface HeldReading {
  state: WorktreeState;
  noAccess: NoAccess | undefined;
}

/**
 * The item for the file of the active tab; undefined, so that the item is hidden, for a file of nobody and for no file at all.
 * `references` are the clones git confirmed, as for `ownerOfFile`. `statuses` are what was last read of each worktree, with its preview of a conflict, by its path: the Sub-task
 * item takes the indicators of the row, and only the text has them, so the tooltip and the color stay the ones of the Story. `noAccess` are the repos whose last fetch failed, by name.
 * `held` are the readings the worktrees had, and the `no access` their repos had, when their Pull or Abort update started, by the path of the worktree: while the worktree of the file is there, the item is made
 * with those two and only them, so it says what it said before the action, whatever the last reading and the last fetch say, and it changes when the worktree leaves, as its row does. The
 * action on another worktree of the same Sub-task holds nothing for this one.
 * `prs` are what gh last said of each worktree, as the row of the pull request takes them: the text ends with the pull request that counts, after the indicators, and with
 * no piece for `no PR` and `no access`. Neither the Pull nor the Abort update changes the pull request, so this piece is never held: it follows the row.
 */
export function fileItemOf(
  identity: StoriesIdentity,
  address: FileAddress | undefined,
  references: readonly ReferenceClone[] = [],
  statuses: ReadonlyMap<string, WorktreeState> = new Map(),
  noAccess: ReadonlyMap<string, NoAccess> = new Map(),
  held: ReadonlyMap<string, HeldReading> = new Map(),
  prs: PrReadings = new Map(),
): FileItem | undefined {
  if (!address) return undefined;
  const owner = ownerOfFile(identity.model, address, references);
  if (owner.kind === 'none') return undefined;
  if (owner.kind === 'reference') {
    const { name, branch, reasons } = owner.reference;
    return {
      text: `$(lock) REF · ${name} · ${branch ?? 'detached HEAD'} · read-only`,
      colorId: undefined,
      tooltip: reasons.length === 0 ? undefined : reasons.join('\n'),
    };
  }
  const color = identity.colors.get(owner.story.key.key);
  // A worktree not read yet, or whose reading failed, has no indicators, and the text ends at the repo.
  const clicked = held.get(owner.worktree.path);
  const state = clicked ? clicked.state : statuses.get(owner.worktree.path);
  const noAccessNow = clicked ? clicked.noAccess : noAccess.get(owner.worktree.name);
  const { description } = state ? indicatorsOf(state.status, owner.worktree.path, noAccessNow, state.preview) : { description: '' };
  const pieces = [`$(circle-filled) ${owner.subtask.key.shortKey}`, owner.worktree.name, ...(description === '' ? [] : [description]), ...prPiece(prs, owner.worktree)];
  return {
    text: pieces.join(' · '),
    colorId: color === undefined ? undefined : storyColorId(color),
    tooltip: keyAndSummary(owner.subtask.key.key, owner.subtask.issue),
  };
}

/** `PR #{n} {state}` for the pull request that counts for the branch the worktree is on, and nothing for `no PR`, `no access` and before gh answered (DESIGN.md C8). */
function prPiece(prs: PrReadings, worktree: Worktree): string[] {
  const reading = currentPrReading(prs, worktree);
  const pr = reading?.kind === 'list' ? branchPrOf(reading.prs) : undefined;
  return pr === undefined ? [] : [`PR #${pr.number} ${pr.state}`];
}

/** A text that is the same for two readings exactly when every file of a worktree, the extras too, gets the same decoration from both. */
export function decorationKey(identity: StoriesIdentity): string {
  const decorations = identity.model.stories.flatMap((story) =>
    story.subtasks.flatMap((subtask) =>
      worktreesOf(subtask).map((worktree) => {
        const { badge, colorId, tooltip } = decorationOf({ kind: 'subtask', story, subtask, worktree }, identity.colors);
        return [worktree.path, badge, colorId ?? '', tooltip];
      }),
    ),
  );
  return JSON.stringify(decorations);
}
