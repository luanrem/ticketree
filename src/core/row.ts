import type { AddExtraRepoTarget } from './add-extra-repo.ts';
import type { CommitTarget } from './commit.ts';
import type { CopyTarget } from './copy-target.ts';
import type { CreatePrTarget } from './create-pr.ts';
import type { FileDiff } from './file-diff.ts';
import type { FileClick } from './file-click.ts';
import type { InstallTarget } from './install.ts';
import type { PullTarget } from './pull.ts';
import type { PushTarget } from './push.ts';
import type { StartTarget } from './start-subtask.ts';
import type { SyncScope } from './sync-repos.ts';
import type { SetTitleTarget } from './titles.ts';
import type { UpdateStoryTarget } from './update-picker.ts';
import type { UpdateTarget } from './update.ts';

/** The kinds of row (`contextValue`) of DESIGN.md C4 that the tree has so far. */
export type RowKind =
  | 'story'
  /** The row Jira of a Story, which opens its issue in the browser. It only exists with an issue URL base that is valid. */
  | 'issueLink'
  /** The row Doc of a Story, which opens its doc link in the browser; every Story has it, with `not set` when it has no link. */
  | 'docLink'
  /** The row Notes of a Story, which holds its notes; only a Story with a note has it. */
  | 'notes'
  /** A note of a Story, inside Notes, which a click opens as a single click in the Explorer does. */
  | 'noteFile'
  | 'subtask'
  /** A Sub-task with no worktree and no action running: the button "Sync this repo" can only be left out of it, and the button "Start" put on it, by the `contextValue`. */
  | 'subtask.noWorktree'
  /** A Sub-task with a worktree on which the Pull applies (`pullApplies`): the button "Pull" can only be put on it by the `contextValue`, together with "Sync this repo". */
  | 'subtask.behindRemote'
  /** A Sub-task whose worktree is read in a shallow clone, with no action running (`unshallowAppliesToSubtask`): the item "Unshallow" of its menu can only be put on it by the `contextValue`, and it keeps "Sync this repo". */
  | 'subtask.shallow'
  /** A Sub-task on which an action is running (`pulling…`, `updating…`, `committing…`, `pushing…`, `installing…`, `unshallowing…`, `adding {repo}…`, and `starting…`, which runs on one with no worktree, as `installing…` may): it has no button at all, and only the `contextValue` can take them off. */
  | 'subtask.running'
  | 'branch'
  /** The row of the pull request of the branch of a Sub-task, which a click and its button `Open` open in the browser. */
  | 'pr'
  /** The row `no PR`: the branch has no pull request, and the row has the button `Create PR` and no click. */
  | 'pr.none'
  /** The row `PR  no access`: the last question to gh about the branch failed. */
  | 'pr.noAccess'
  /** The row Plan of a Sub-task with a plan, which says how many plan tickets are done and which is the next released. */
  | 'plan'
  | 'changedFile'
  /** A file still in conflict during a merge in progress, which a click opens in the editor: it has no diff, and the button `Open diff` can only be left out of it by the `contextValue`. */
  | 'changedFile.conflicted'
  | 'otherFolders'
  | 'otherFolder'
  | 'referenceAlert'
  /** A `referenceAlert` that has `no access` among its reasons: the button "Diagnose" can only be put on it by the `contextValue`. */
  | 'referenceAlert.noAccess'
  | 'referenceGroup'
  | 'referenceRepo'
  /** A Reference up to date and shallow, on which the Unshallow applies: the button "Unshallow" can only be put on it by the `contextValue`. */
  | 'referenceRepo.shallow'
  /** A Reference up to date whose Unshallow runs or waits in the queue (`unshallowing…`): it has no button, and only the `contextValue` can take it off. */
  | 'referenceRepo.running'
  | 'activeFile'
  | 'copySubtask'
  | 'copyReference';

/** A row of the tree as plain data, with the fields of DESIGN.md C3 and C4. The thin layer only converts it. */
export interface Row {
  /** Does not change between readings, so VS Code keeps open what the user opened. */
  id: string;
  kind: RowKind;
  label: string;
  /** Ranges of the label drawn highlighted, as `[start, end)`. */
  highlights: [number, number][];
  description: string;
  /** A codicon id. */
  icon: string;
  /** A theme colour id; undefined for the default colour. */
  iconColor: string | undefined;
  /** A theme colour id for the whole label, given by a file decoration at the address of the row (DESIGN.md principle 6); undefined for the default colour. */
  labelColor: string | undefined;
  /**
   * The absolute path of the file that the row stands for, in a row that points to a file (`changedFile`, `changedFile.conflicted`, `activeFile`, `noteFile`); undefined for any other. The row then
   * gets the icon of the file from the theme, and the decorations of that address (the git letter, the badge and the color of the Story).
   */
  file: string | undefined;
  /** What a click on the row, and its button `Open diff`, compares, in a `changedFile` row that has a diff; undefined for any other. The thin layer then gives the row the command `OPEN_DIFF`. */
  diff: FileDiff | undefined;
  /** What a click on the row, and its buttons `Open` and `Compare with Reference`, open and compare, in a `copySubtask` or `copyReference` row; undefined for any other. The thin layer then gives the row the command `OPEN_COPY`. */
  copy: CopyTarget | undefined;
  /** What the button of the row syncs: the Story in a `story` row (`Sync this Story`), the Sub-task in a `subtask` row with a worktree (`Sync this repo`); undefined for any other. The thin layer then hands the row to the command of the button. */
  sync: SyncScope | undefined;
  /** What the button `Pull` of the row needs, in a `subtask.behindRemote` row; undefined for any other. The thin layer then hands the row to the command of the button. */
  pull: PullTarget | undefined;
  /** What the button `Start` of the row needs, in a `subtask.noWorktree` row; undefined for any other. The thin layer then hands the row to the command of the button. */
  start: StartTarget | undefined;
  /**
   * What the button `Install` of the row needs, in a `subtask` row with a worktree with `hooks missing` and an install command, and no action running; undefined for any other. The
   * thin layer then hands the row to the command of the button, and the `contextValue` of the row gets `.install`.
   */
  install: InstallTarget | undefined;
  /**
   * What the button `Abort update` of the row needs, in a `subtask` row with a worktree with a merge in progress, and no action running; undefined for any other. The thin layer then
   * hands the row to the command of the button, and the `contextValue` of the row gets `.merging`.
   */
  abortUpdate: UpdateTarget | undefined;
  /**
   * What the button `Finish update` of the row needs, in a `subtask` row with a worktree with a merge in progress and no file in conflict, and no action running; undefined for any
   * other. The thin layer then hands the row to the command of the button, and the `contextValue` of the row gets `.finish`.
   */
  finishUpdate: UpdateTarget | undefined;
  /**
   * What the button `Undo update` of the row needs, in a `subtask` row with a worktree on the commit of the merge of its Update point, not pushed (`undoUpdateApplies`), and no
   * action running; undefined for any other. The thin layer then hands the row to the command of the button, and the `contextValue` of the row gets `.undo`.
   */
  undoUpdate: UpdateTarget | undefined;
  /**
   * What the button `Update` of the row needs, in a `subtask` row with a worktree on which the Update applies (`updateApplies`), and no action running; undefined for any other. The
   * thin layer then hands the row to the command of the button, and the `contextValue` of the row gets `.update`.
   */
  update: UpdateTarget | undefined;
  /**
   * What the buttons of the Commit of the row need (`Copy command`), in a `subtask` row with a worktree on which the Commit applies (`commitApplies`), and no action running; undefined
   * for any other. The thin layer then hands the row to the command of the button, and the `contextValue` of the row gets `.commit`.
   */
  commit: CommitTarget | undefined;
  /**
   * What the button `Push` of the row needs, in a `subtask` row with a worktree on which the Push applies (`pushApplies`), and no action running; undefined for any other. The thin
   * layer then hands the row to the command of the button, and the `contextValue` of the row gets `.push`.
   */
  push: PushTarget | undefined;
  /**
   * What the button `Create PR` of the row needs, in a `pr.none` row; undefined for any other. The thin layer then hands the row to the command of the button, and the `contextValue` of
   * the row, its kind, is what puts the button on it.
   */
  createPr: CreatePrTarget | undefined;
  /**
   * What the item `Add extra repo…` of the menu of the row needs, in a `subtask` row with a worktree and no action running; undefined for any other. The thin layer then hands
   * the row to the command of the item.
   */
  addExtraRepo: AddExtraRepoTarget | undefined;
  /** The name of the repo whose clone the button `Unshallow` of the row, or the item of its menu, completes, in a `referenceRepo.shallow` row and a `subtask.shallow` row; undefined for any other. The thin layer then hands the row to the command of the button. */
  unshallow: string | undefined;
  /** The address a click on the row opens outside VS Code, in an `issueLink` row, in a `docLink` row with a link and in a `pr` row; undefined for any other. The thin layer then gives the row the command `OPEN_LINK`. */
  link: string | undefined;
  /** The address of the issue of the Sub-task that `Open in Jira` opens, in a `subtask` row of any kind when the issue URL base is valid; undefined for any other. The thin layer then hands the row to the command of the item. */
  jira: string | undefined;
  /** The whole key of the Story whose doc link the row is, in a `docLink` row; undefined for any other. */
  docLinkStory: string | undefined;
  /** The whole key of the Story the button `Add existing Sub-task…` of the row registers a Sub-task in, in a `story` row; undefined for any other. */
  addSubtaskStory: string | undefined;
  /** What the item `Update…` of the menu of the row needs, in a `story` row: the Story whose worktrees it lists; undefined for any other. The thin layer then hands the row to the command of the item. */
  updateStory: UpdateStoryTarget | undefined;
  /** What the item `Set title…` of the menu of the row needs, in a `story` row and in a `subtask` row of any kind, running an action or not: the whole key and the short key of the Story or Sub-task; undefined for any other. The thin layer then hands the row to the command of the item. */
  setTitle: SetTitleTarget | undefined;
  /** The file a click on the row opens, in a `noteFile` row, in a `plan` row and in a `changedFile.conflicted` row; undefined for any other. The thin layer then gives the row the command `OPEN_FILE`. */
  fileClick: FileClick | undefined;
  /** Undefined for no tooltip. */
  tooltip: string | undefined;
  /** `none` is a row with no arrow. */
  initialState: 'none' | 'collapsed' | 'expanded';
  children: Row[];
}

/**
 * The `contextValue` of the row, which is all the menus of VS Code can tell the rows apart by (DESIGN.md C4): its kind; for the copy of a Sub-task that has
 * no copy of the Reference to compare with, `copySubtask.noReference`, so that the button `Compare with Reference` can be left out of it; and for a row of a Sub-task, its kind
 * with a mark after it for each of its buttons that only a mark can put on it, in this order: `.merging` when `Abort update` applies, `.finish` when `Finish update` applies,
 * `.undo` when `Undo update` applies, `.update` when `Update` applies, `.commit` when the buttons of the Commit apply, `.install` when `Install` applies, `.push` when `Push` applies (`subtask.merging`, `subtask.merging.finish`, `subtask.undo`,
 * `subtask.update`, `subtask.behindRemote.update.commit.install.push`, `subtask.shallow.merging.install`).
 */
export function contextValueOf(row: Row): string {
  if (row.kind === 'copySubtask' && row.copy?.compare === undefined) return 'copySubtask.noReference';
  const marks = [...(row.abortUpdate === undefined ? [] : ['.merging']), ...(row.finishUpdate === undefined ? [] : ['.finish']), ...(row.undoUpdate === undefined ? [] : ['.undo']), ...(row.update === undefined ? [] : ['.update']), ...(row.commit === undefined ? [] : ['.commit']), ...(row.install === undefined ? [] : ['.install']), ...(row.push === undefined ? [] : ['.push'])];
  return `${row.kind}${marks.join('')}`;
}

/** The scheme of the addresses of the rows, which only the decoration of the label uses (docs/reference/settings.md). */
export const ROW_SCHEME = 'ticketree';

/** The address that stands for a row, as a file decoration provider is asked about it: the id of the row, so it does not change between readings. */
export function rowAddress(row: Row): { scheme: string; path: string } {
  return { scheme: ROW_SCHEME, path: `/${row.id}` };
}

/** The colour of the label of the row that has this address, at any depth; undefined when no row has it or the row has no colour. */
export function labelColorAt(rows: Row[], address: { scheme: string; path: string }): string | undefined {
  for (const row of rows) {
    const own = rowAddress(row);
    if (own.scheme === address.scheme && own.path === address.path) return row.labelColor;
    const inside = labelColorAt(row.children, address);
    if (inside !== undefined) return inside;
  }
  return undefined;
}

/** The row that has this one among its children, found by id in the rows given, at any depth; undefined for a row of the first level, or one not in them. VS Code asks it to reveal a row. */
export function parentRow(rows: Row[], row: Row): Row | undefined {
  for (const parent of rows) {
    if (parent.children.some((child) => child.id === row.id)) return parent;
    const inside = parentRow(parent.children, row);
    if (inside !== undefined) return inside;
  }
  return undefined;
}

function labelColors(rows: Row[]): Map<string, { address: { scheme: string; path: string }; color: string }> {
  const found = new Map<string, { address: { scheme: string; path: string }; color: string }>();
  for (const row of rows) {
    const address = rowAddress(row);
    if (row.labelColor !== undefined) found.set(address.path, { address, color: row.labelColor });
    for (const [path, inside] of labelColors(row.children)) found.set(path, inside);
  }
  return found;
}

/**
 * The addresses whose label color is not the same in the two readings: a row that got a color, lost it, went from one color to the other, or is only in one of them.
 * VS Code keeps a decoration until the provider says the address changed, so these are the ones to say.
 */
export function changedLabelColors(before: Row[], after: Row[]): { scheme: string; path: string }[] {
  const was = labelColors(before);
  const now = labelColors(after);
  const left = [...was].filter(([path, { color }]) => now.get(path)?.color !== color).map(([, { address }]) => address);
  const arrived = [...now].filter(([path]) => !was.has(path)).map(([, { address }]) => address);
  return [...left, ...arrived];
}
