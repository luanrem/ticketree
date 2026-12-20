import type { Confirmation } from './confirmation.ts';
import { behindDescription } from './indicators.ts';
import { updatePickerUnreadableLine, worktreesReadingFailureLine } from './output-lines.ts';
import type { WorktreeStatus } from './ports.ts';
import type { Story } from './stories.ts';
import { worktreesOf } from './stories.ts';
import type { RunningActions, UnshallowingRepos, WorktreeStatuses } from './stories-view.ts';
import { UNREADABLE_REASON, UPDATE_SKIP_REASONS, updateApplies, updateConfirmation, updateSkipReason, type UpdateOutcome, type UpdateSkipReason, type UpdateTarget, type UpdateTurnPorts } from './update.ts';
import type { UpdateQueue } from './update-queue.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';
import type { WorktreeState } from './worktree-state.ts';

function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}

/** The command of the item `Update…` of the menu of the row `story`; it takes the row, whose `updateStory` says which Story (DESIGN.md C14). */
export const UPDATE_STORY = { command: 'ticketree.updateStory', title: 'Update…' } as const;

/** The help text of the picker of the Update (DESIGN.md C12). */
export const UPDATE_PICKER_HELP = 'Pick worktrees';

/** What the item `Update…` of the menu of a `story` row needs: which Story, by its whole key, and its short key, which the title of the picker has, so that the picker opens with no reading. */
export interface UpdateStoryTarget {
  story: string;
  shortKey: string;
}

/** The title of the picker of the Update of a Story: what is going to happen and with whom (DESIGN.md C12). */
export function updatePickerTitle(shortKey: string): string {
  return `Update ${shortKey} with the default branch`;
}

/**
 * The error notice (DESIGN.md C11) of the picker whose reading of the worktrees failed as a whole: `Could not read the worktrees of Story {shortKey}.`, with the output channel as in
 * the tree (`worktreesReadingFailureLine`), which has the first line of the error of git.
 */
export function updatePickerReadingFailure(shortKey: string, firstLine: string): Warning {
  return { text: `Could not read the worktrees of Story ${shortKey}.`, button: SHOW_OUTPUT, outputLine: worktreesReadingFailureLine(firstLine) };
}

/** The folder of each worktree of the Sub-tasks of the Story, in the order of the picker: the ones the picker reads again when it opens. */
export function updatePickerPaths(story: Story): string[] {
  return story.subtasks.flatMap((subtask) => worktreesOf(subtask).map(({ path }) => path));
}

/** A reading of a worktree that worked, which is all an item is made of. */
type ReadState = WorktreeState & { status: Extract<WorktreeStatus, { kind: 'read' }> };

/** An item of the picker of the Update: a worktree behind the default, as the row of the tree names it, with what that row says of its `↓`. */
export interface UpdatePickerItem {
  /** `{shortKey} {repo}`, the label of the row of the worktree. */
  label: string;
  /** The piece `↓` of the row with the preview: `↓3 · no conflicts`, `↓5 · conflict in 2 files`, or `↓5` when the preview was not worked out. */
  description: string;
  /** Checked: only what the preview says clean. */
  picked: boolean;
  /** What the Update of the worktree needs, as the button of its row hands it. */
  target: UpdateTarget;
  /** The reading the item was made of, which the confirmation tells its commits and its preview from. */
  state: ReadState;
}

/** What the picker of the Update shows once the worktrees are read: the items in order, the help text, which counts the worktrees left out, and the lines of the output channel. */
export interface UpdatePicker {
  items: UpdatePickerItem[];
  help: string;
  /** One line for each worktree that could not be read, in the order of the items (DESIGN.md C11): the thin layer writes them when it shows the list. */
  outputLines: string[];
}

/** Why a worktree is left out of the picker, in the order the help text lists them: those of `updateSkipReason`, then that of a worktree that could not be read, then `busy`. */
const REASONS = [...UPDATE_SKIP_REASONS, UNREADABLE_REASON, 'busy'] as const;

/**
 * The picker of the Update of a Story (DESIGN.md C12), from what the window read of the worktrees: the worktrees of the Sub-tasks of this Story behind the default, as the row has the
 * button Update (`updateApplies`), in the order of the tree, the Sub-tasks by number and each one's primary worktree before its extras. An item is checked only when its preview is
 * clean. A worktree behind the default that cannot be updated now is left out, and so is every worktree of a shallow clone and every one with a merge in progress, behind the default or
 * not: the help text counts them, once each, with the reasons once each, in the order of `REASONS`, and a worktree with more than one is counted by the first. A worktree that was
 * not read, or whose reading failed, is left out and counted too, always by `could not read the worktree` and never looked at for busy, and gets a line of `outputLines`; a Sub-task
 * with no worktree is nowhere. `running` and `unshallowing` say which are busy: a worktree behind the default on which an action runs, or in the queue of the Updates, or whose repo is
 * being unshallowed.
 */
export function updatePickerOf(story: Story, readings: WorktreeStatuses, running: RunningActions, unshallowing: UnshallowingRepos): UpdatePicker {
  const items: UpdatePickerItem[] = [];
  const left: (UpdateSkipReason | typeof UNREADABLE_REASON | 'busy')[] = [];
  const outputLines: string[] = [];
  for (const subtask of story.subtasks) {
    for (const worktree of worktreesOf(subtask)) {
      const state = readings.get(worktree.path);
      if (state === undefined || state.status.kind === 'failed') {
        left.push(UNREADABLE_REASON);
        outputLines.push(updatePickerUnreadableLine(worktree.path, story.key.shortKey));
        continue;
      }
      const { status } = state;
      const skip = updateSkipReason(status);
      if (skip !== undefined) {
        left.push(skip);
        continue;
      }
      if (status.kind !== 'read' || !updateApplies(status)) continue;
      if (running.has(worktree.path) || unshallowing.has(worktree.name)) {
        left.push('busy');
        continue;
      }
      const { shortKey } = subtask.key;
      items.push({
        label: `${shortKey} ${worktree.name}`,
        description: behindDescription(status.behindDefault, state.preview),
        picked: state.preview?.kind === 'clean',
        target: { worktree: worktree.path, repo: worktree.name, shortKey, extra: worktree !== subtask.worktree },
        state: { status, preview: state.preview },
      });
    }
  }
  const reasons = REASONS.filter((reason) => left.includes(reason));
  const notAvailable = `${left.length} not available (${reasons.join(', ')})`;
  const lead = items.length === 0 ? 'Nothing to update' : UPDATE_PICKER_HELP;
  return { items, help: left.length === 0 ? (items.length === 0 ? `${lead}.` : lead) : `${lead} · ${notAvailable}`, outputLines };
}

/** What the confirmation says of an item, after its label: how many commits come in, and what the preview expects. */
function lineOf(item: UpdatePickerItem): string {
  const { status, preview } = item.state;
  const expected = preview === undefined ? 'conflicts not checked' : preview.kind === 'clean' ? 'no conflicts' : `conflict in ${plural(preview.files.length, 'file', 'files')}`;
  return `${item.label}: ${plural(status.behindDefault, 'commit', 'commits')}, ${expected}`;
}

/**
 * The confirmation of the Update of the items chosen in the picker (DESIGN.md C13): the one of the Update of the row when one is chosen; with several, `Update {n} worktrees?`, one
 * line of detail for each in the order of the list, and the button `Update`. Undefined, and nothing to ask, when none is chosen, and when the Update of the only one no longer applies.
 */
export function updatePickerConfirmation(chosen: readonly UpdatePickerItem[]): Confirmation | undefined {
  const [only, ...others] = chosen;
  if (only === undefined) return undefined;
  if (others.length === 0) return updateConfirmation(only.target, only.state);
  return { title: `Update ${chosen.length} worktrees?`, detail: chosen.map(lineOf).join('\n'), button: 'Update' };
}

/** What the Update of the items chosen in the picker needs: the queue of the Updates, and the window's say on each worktree. */
export interface UpdateChosenPorts {
  /** The only queue of the Updates of the window. */
  queue: Pick<UpdateQueue, 'request'>;
  /** Whether the worktree cannot be touched now: an action already runs on it, or its repo is in `unshallowing`. */
  busy(target: UpdateTarget): boolean;
  /** Puts the worktree in `running` with the Update, keeping `state`, the reading of the picker; false, and nothing runs, when it could not. */
  start(target: UpdateTarget, state: WorktreeState): boolean;
  /** Takes the worktree out of `running`. */
  finish(target: UpdateTarget): void;
  /** What the turn of the Update of the worktree in the queue needs: its reading and its Update point. */
  turn(target: UpdateTarget): UpdateTurnPorts;
  /** Shows what an Update leaves to tell the user: the error notice of a refusal or of a hook, or the notice of a skip. */
  tell(outcome: NonNullable<UpdateOutcome>): void;
}

/**
 * The Update of the items chosen and confirmed in the picker: each one that the window can still touch is put in `running` with the Update at once, so its row says `updating…`
 * from then on, and all are asked of the queue of the Updates in the order of the list, which runs them one at a time. What each Update leaves to tell is told when its own turn is
 * over, and then its worktree is taken out of `running`: it does not wait for the others, and the end has no summary. A conflict, a skip and an error of one do not stop the others; a
 * merge that threw is the one case that rejects, once all are over, with the first of them.
 */
export async function updateChosen(ports: UpdateChosenPorts, chosen: readonly UpdatePickerItem[]): Promise<void> {
  const asked = chosen.flatMap(({ target, state }) => (ports.busy(target) || !ports.start(target, state) ? [] : [target]));
  // Asked in the order of the list, before any of them runs: the queue keeps that order.
  const turns = asked.map((target) =>
    ports.queue
      .request(target, ports.turn(target))
      .then((outcome) => {
        if (outcome !== undefined) ports.tell(outcome);
      })
      .finally(() => ports.finish(target)),
  );
  const settled = await Promise.allSettled(turns);
  const failed = settled.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failed !== undefined) throw failed.reason;
}
