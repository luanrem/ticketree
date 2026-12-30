import * as vscode from 'vscode';
import {
  ADD_EXISTING_SUBTASK,
  addExistingSubtask,
  addSubtaskBox,
  addSubtaskError,
  branchInRepo,
  branchRepoStep,
  prKeyError,
  prKeyToAdd,
  readSubtaskTaken,
  subtaskToAdd,
  type AddSubtaskPorts,
  type BranchToPlace,
  type SubtaskChoice,
} from '../core/add-subtask.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { noticeFailureLine, progressFailureLine } from '../core/output-lines.ts';
import type { DiskPort, GhPort } from '../core/ports.ts';
import { referenceRepos } from '../core/reference-repos.ts';
import type { Row } from '../core/row.ts';
import { subtaskRowOf } from '../core/stories-view.ts';
import type { IdentityReader } from './identity.ts';
import { showOptions, showPicker } from './step-picker.ts';
import { currentSettings } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/** The view whose bar of progress is on while a pull request is read (DESIGN.md C2). */
const PROGRESS_VIEW = 'ticketree.stories';

/** The picker of the repo of a branch typed by its name alone (DESIGN.md C12): the repos of the Reference list, as the settings give them, with no look at the clones. Esc gives undefined. */
async function pickRepo(storyKey: string, place: BranchToPlace): Promise<SubtaskChoice | undefined> {
  const names = referenceRepos(vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos'));
  const step = branchRepoStep(storyKey, place.branch, names);
  const shown = showPicker(step.title, step.help);
  showOptions(shown, step.help, step.options);
  const repo = await shown.chosen;
  return repo === undefined ? undefined : branchInRepo(place, repo);
}

/**
 * Registers `Add existing Sub-task…`, the button of the row `story` (DESIGN.md C4 and C12): a box asks the key or the address of a pull request or of a branch, and the core
 * registers the Sub-task: by the key it creates the empty folder inside the folder of the Story; by the pull request it reads it with gh, with the bar of progress of the view
 * Stories on, asks the key in a second box when the pull request has none, saves the repo and the branch and creates the folder; by the address of a branch it reads nothing,
 * and does the same with the repo and the branch of the address; by the name of a branch alone it asks the repo first, in a picker of the Reference list, and does the same.
 * The tree reads it again at once and reveals the new row, selected and with the focus, which opens the Story. Esc creates nothing, and neither does a key taken: the boxes refuse it by the last reading of the tree and the
 * folders inside the Story, listed when the first box opens; a key of a pull request that is taken is refused in a notice with no button. Everything it creates goes to
 * `context.subscriptions`.
 */
export function registerAddSubtask(
  context: vscode.ExtensionContext,
  disk: DiskPort,
  gh: GhPort,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  treeView: vscode.TreeView<Row>,
): void {
  const ports: AddSubtaskPorts = {
    disk,
    gh,
    whileReading(read) {
      const reading = read();
      // The bar stays as long as the reading does. One that VS Code refuses at the request, or takes and fails later, gives the line of the view to the output channel, and
      // the reading goes on in either case.
      const failed = (error: unknown): void => output.appendLine(progressFailureLine(PROGRESS_VIEW, firstLineOfFailure(error)));
      try {
        void vscode.window.withProgress({ location: { viewId: PROGRESS_VIEW } }, () => reading.then(() => undefined, () => undefined)).then(undefined, failed);
      } catch (error) {
        failed(error);
      }
      return reading;
    },
  };

  context.subscriptions.push(
    vscode.commands.registerCommand(ADD_EXISTING_SUBTASK.command, async (row?: Row) => {
      const storyKey = row?.addSubtaskStory;
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (storyKey === undefined || folder === undefined) return;
      const storiesRoot = `${folder.uri.fsPath}/${currentSettings().storiesFolder}`;
      const { view, identity } = await reader.latest();
      const last = { storyKeys: view.storyKeys, subtaskKeys: view.subtaskKeys, otherFolders: identity.model.otherFolders.map((other) => other.name) };
      const { taken, outputLine } = await readSubtaskTaken(disk, storiesRoot, storyKey, last);
      if (outputLine !== undefined) output.appendLine(outputLine);
      const typed = subtaskToAdd(await vscode.window.showInputBox({ ...addSubtaskBox(storyKey), validateInput: (text) => addSubtaskError(text, storyKey, taken) }));
      if (typed === undefined) return;
      let choice = typed.kind === 'pickRepo' ? await pickRepo(storyKey, typed) : typed;
      if (choice === undefined) return;
      let result = await addExistingSubtask(ports, storiesRoot, storyKey, choice, taken);
      if (result.kind === 'askKey') {
        const { saved } = result;
        choice = prKeyToAdd(await vscode.window.showInputBox({ ...result.box, validateInput: (text) => prKeyError(text, storyKey, taken) }), saved);
        if (choice === undefined) return;
        result = await addExistingSubtask(ports, storiesRoot, storyKey, choice, taken);
      }
      if (result.kind === 'warning') {
        showWarning(result.warning, output);
        return;
      }
      if (result.kind === 'refused') {
        // Not awaited: the notice stays until the user closes it.
        vscode.window.showErrorMessage(result.text).then(undefined, (error: unknown) => output.appendLine(noticeFailureLine(firstLineOfFailure(error))));
        return;
      }
      if (result.kind !== 'created') return;
      await reader.readAgain();
      const added = subtaskRowOf((await reader.latest()).view.rows, storyKey, result.key);
      if (added !== undefined) await treeView.reveal(added, { select: true, focus: true });
    }),
  );
}
