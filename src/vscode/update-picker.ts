import * as vscode from 'vscode';
import { firstLineOfFailure } from '../core/first-line.ts';
import { worktreesReadingFailureLine } from '../core/output-lines.ts';
import type { Row } from '../core/row.ts';
import { UPDATE_PICKER_HELP, UPDATE_STORY, updateChosen, updatePickerConfirmation, updatePickerOf, updatePickerPaths, updatePickerReadingFailure, updatePickerTitle, type UpdatePicker, type UpdateStoryTarget } from '../core/update-picker.ts';
import type { UpdateQueue } from '../core/update-queue.ts';
import { busyOf, startOf } from './click-guards.ts';
import { confirm } from './confirmation.ts';
import type { IdentityReader } from './identity.ts';
import type { NoAccessStates } from './no-access.ts';
import type { RunningStates } from './running.ts';
import type { UnshallowingStates } from './unshallowing.ts';
import { turnPortsOf, type UpdateWindow } from './update.ts';
import type { UpdatePointStore } from './update-points.ts';
import { showNotice, showWarning } from './warning.ts';

/**
 * Reads the worktrees of the Story again, with no fetch, as the tree does, and makes the picker of the Update from what they say. Undefined when the Story is no longer in the tree,
 * as when its folder was taken away after the row was drawn.
 */
async function readPicker(window: UpdateWindow, target: UpdateStoryTarget): Promise<UpdatePicker | undefined> {
  const { reader, running, unshallowing } = window;
  const story = (await reader.latest()).identity.model.stories.find(({ key }) => key.key === target.story);
  if (story === undefined) return undefined;
  await reader.readWorktrees(updatePickerPaths(story));
  return updatePickerOf(story, reader.statuses(), running.all(), unshallowing.all());
}

/**
 * Registers `Update…`, the item of the menu of the row `story` (DESIGN.md C12 and C14): a picker of many items, with no `ignoreFocusOut`, that opens at once, busy, while the
 * worktrees of the Story and their preview are read again with no fetch, and then lists them, with the ones whose preview is clean checked. Esc, a click outside and OK with nothing
 * checked do nothing, and Esc while the worktrees are read drops what is read after it. A reading that fails as a whole closes the picker with the error notice of the core, and with
 * the picker closed already it only writes the line to the output channel; the command never rejects for it. The lines the core gives for the worktrees that could not be read go to the
 * channel when the list is shown, and not when the picker was closed before. With items checked, the confirmation of the core, one question for all of them, and, once
 * confirmed, the worktrees go to the queue of the Updates in the order of the list, each in `running` with the Update from the confirmation; the notice each Update leaves is shown
 * when it is over, and there is no summary at the end. It decides nothing. Everything it creates goes to `context.subscriptions`.
 */
export function registerUpdatePicker(
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  running: RunningStates,
  noAccess: NoAccessStates,
  unshallowing: UnshallowingStates,
  points: UpdatePointStore,
  queue: UpdateQueue,
): void {
  const window: UpdateWindow = { reader, running, noAccess, unshallowing, points };
  context.subscriptions.push(
    // A row that is not a Story, or no row, does nothing.
    vscode.commands.registerCommand(UPDATE_STORY.command, async (row?: Row) => {
      const target = row?.updateStory;
      if (target === undefined) return;
      const quickPick = vscode.window.createQuickPick();
      quickPick.title = updatePickerTitle(target.shortKey);
      quickPick.placeholder = UPDATE_PICKER_HELP;
      quickPick.canSelectMany = true;
      quickPick.busy = true;
      // What the user did with the picker: the labels checked when it was accepted, none too, or undefined when it was hidden, by Esc, by a click outside or by VS Code.
      const answered = new Promise<string[] | undefined>((resolve) => {
        quickPick.onDidAccept(() => {
          resolve(quickPick.selectedItems.map(({ label }) => label));
          quickPick.dispose();
        });
        // After an accept the promise is already resolved.
        quickPick.onDidHide(() => {
          resolve(undefined);
          quickPick.dispose();
        });
      });
      quickPick.show();
      // The reading never rejects, so that its failure is told here, once, whether the picker is still open or not.
      const reading = readPicker(window, target).then(
        (picker) => ({ picker }),
        (error: unknown) => ({ failure: firstLineOfFailure(error) }),
      );
      const read = await Promise.race([reading, answered.then(() => undefined)]);
      if (read === undefined) {
        // A reading that arrives after Esc is dropped; one that fails then goes to the output channel, as those of the tree do, with no notice for a list the user closed.
        void reading.then((result) => {
          if ('failure' in result) output.appendLine(worktreesReadingFailureLine(result.failure));
        });
        quickPick.dispose();
        return;
      }
      if ('failure' in read) {
        quickPick.dispose();
        showWarning(updatePickerReadingFailure(target.shortKey, read.failure), output);
        return;
      }
      const { picker } = read;
      if (picker === undefined) {
        quickPick.dispose();
        return;
      }
      quickPick.items = picker.items.map(({ label, description }) => ({ label, description }));
      quickPick.selectedItems = quickPick.items.filter(({ label }) => picker.items.some((item) => item.label === label && item.picked));
      quickPick.placeholder = picker.help;
      quickPick.busy = false;
      // Written only here, with the reading over and the picker still open: one closed before never counted the worktrees that could not be read.
      for (const line of picker.outputLines) output.appendLine(line);
      const labels = await answered;
      const chosen = picker.items.filter(({ label }) => labels?.includes(label));
      const confirmation = updatePickerConfirmation(chosen);
      if (confirmation === undefined || !(await confirm(confirmation, output))) return;
      await updateChosen(
        {
          queue,
          busy: (item) => busyOf(window, item),
          start: (item, state) => startOf(window, item, 'update', state),
          finish: (item) => running.finish(item.worktree),
          turn: (item) => turnPortsOf(window, item),
          // A notice with a button is the error notice of the Update; the other is the notice of a skip.
          tell: (outcome) => ('button' in outcome ? showWarning(outcome, output) : showNotice(outcome, output)),
        },
        chosen,
      );
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
