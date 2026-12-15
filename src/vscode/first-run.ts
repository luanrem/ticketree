import * as vscode from 'vscode';
import {
  CHOOSE_REFERENCE_REPOS,
  FIRST_RUN_DONE_KEY,
  firstRunStarts,
  OPEN_SETTINGS,
  RUN_SETUP_AGAIN,
  runFirstRun,
  setupCommandRuns,
  type FirstRunMode,
  type FirstRunSummary,
  type FolderDialog,
  type ReferencePicker,
  type StoriesFolderNotice,
} from '../core/first-run.ts';
import { firstLineOfFailure } from '../core/first-line.ts';
import { firstRunDoneStoringFailureLine, folderDialogFailureLine, noticeFailureLine, storiesFolderReadingFailureLine } from '../core/output-lines.ts';
import { referenceRepos } from '../core/reference-repos.ts';
import type { IdentityReader } from './identity.ts';
import type { Ports } from './start.ts';
import { currentSettings } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/**
 * Shows the picker of Reference repos (DESIGN.md C12): many items, each only the name of a repo, the ones the core says checked, and clicking outside does not close it. It
 * resolves with the names checked when it is accepted, none too, or undefined when it is hidden, by Esc or by VS Code.
 */
function pickReferenceRepos(picker: ReferencePicker): Promise<string[] | undefined> {
  const quickPick = vscode.window.createQuickPick();
  quickPick.title = picker.title;
  quickPick.placeholder = picker.help;
  quickPick.canSelectMany = true;
  quickPick.ignoreFocusOut = true;
  quickPick.items = picker.repos.map((label) => ({ label }));
  quickPick.selectedItems = quickPick.items.filter(({ label }) => picker.checked.includes(label));
  const chosen = new Promise<string[] | undefined>((resolve) => {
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
  return chosen;
}

/**
 * Runs the First run the first time one of the three views of Ticketree is visible, or at once when one already is. It is wired with the rest, so only in a trusted
 * workspace. A window tries once, whatever the end; the `workspaceState` keeps that it is done once the summary appeared, so that the next activations run nothing.
 * Registers Run setup again, from the palette, and `Choose repos…`, from the button of the empty Reference view. One of the three runs at a time.
 */
export function registerFirstRun(
  context: vscode.ExtensionContext,
  ports: Pick<Ports, 'disk' | 'git' | 'claudeCli'>,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  views: readonly vscode.TreeView<unknown>[],
): void {
  let tried = false;
  // Whether a flow has a question open: two pickers must never write the same list.
  let flowOpen = false;

  const showSummary = (summary: FirstRunSummary): Promise<void> => {
    vscode.window
      .showInformationMessage(summary.text, summary.button)
      .then((choice) => (choice === summary.button ? vscode.commands.executeCommand(OPEN_SETTINGS.command, OPEN_SETTINGS.query) : undefined))
      // The notice and its button are one thing for the user: a failure of either is the line of a notice not shown.
      .then(undefined, (error: unknown) => output.appendLine(noticeFailureLine(firstLineOfFailure(error))));
    // The summary is on the screen once asked for: the First run counts as done before the user closes it.
    return Promise.resolve();
  };

  const askStoriesFolder = (notice: StoriesFolderNotice): Promise<string | undefined> =>
    // A notice VS Code does not show is the notice closed: the First run stops there.
    Promise.resolve(vscode.window.showInformationMessage(notice.text, notice.create, notice.choose)).catch((error: unknown) => {
      output.appendLine(noticeFailureLine(firstLineOfFailure(error)));
      return undefined;
    });

  /** Shows the folder dialog of `Choose folder…` (DESIGN.md C12): one folder, folders only, open on the folder the core says. It resolves with the path chosen, or undefined when cancelled. */
  const chooseFolder = (dialog: FolderDialog): Promise<string | undefined> =>
    Promise.resolve(
      vscode.window.showOpenDialog({
        title: dialog.title,
        openLabel: dialog.button,
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        defaultUri: vscode.Uri.file(dialog.start),
      }),
    ).then(
      (chosen) => chosen?.[0]?.fsPath,
      // A dialog VS Code does not open is the dialog cancelled: the First run stops there.
      (error: unknown) => {
        output.appendLine(folderDialogFailureLine(firstLineOfFailure(error)));
        return undefined;
      },
    );

  const showNotice = (text: string): void => {
    vscode.window.showInformationMessage(text).then(undefined, (error: unknown) => output.appendLine(noticeFailureLine(firstLineOfFailure(error))));
  };

  const runFlow = (mode: FirstRunMode, workspaceRoot: string): void => {
    flowOpen = true;
    const { storiesFolder } = currentSettings();
    runFirstRun({
      mode,
      workspaceRoot,
      storiesFolder,
      referenceRepos: referenceRepos(vscode.workspace.getConfiguration('ticketree').get<unknown>('referenceRepos')),
      disk: ports.disk,
      git: ports.git,
      claudeCli: ports.claudeCli,
      asker: {
        storyCount: async () => (await reader.latest()).view.storyKeys.length,
        showSummary,
        pickReferenceRepos,
        saveReferenceRepos: async (names) => vscode.workspace.getConfiguration('ticketree').update('referenceRepos', names, vscode.ConfigurationTarget.Workspace),
        askStoriesFolder,
        chooseFolder,
        showNotice,
        saveStoriesFolder: async (value) => vscode.workspace.getConfiguration('ticketree').update('storiesFolder', value, vscode.ConfigurationTarget.Workspace),
        readStoriesAgain: () => reader.readAgain(),
        showError: (warning) => showWarning(warning, output),
        writeOutput: (line) => output.appendLine(line),
      },
    })
      .then(
        (end) => {
          if (end === 'summary') void context.workspaceState.update(FIRST_RUN_DONE_KEY, true).then(undefined, (error: unknown) => output.appendLine(firstRunDoneStoringFailureLine(firstLineOfFailure(error))));
        },
        // The flow fails only on the disk, seeing whether the Stories folder is there: it stops there, and the First run tries again in the next activation.
        (error: unknown) => output.appendLine(storiesFolderReadingFailureLine(storiesFolder, firstLineOfFailure(error))),
      )
      .finally(() => {
        flowOpen = false;
      });
  };

  const tryNow = (): void => {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    const moment = { workspaceOpen: workspaceRoot !== undefined, done: context.workspaceState.get<boolean>(FIRST_RUN_DONE_KEY) === true, triedInThisWindow: tried, viewVisible: views.some((view) => view.visible), flowOpen };
    if (workspaceRoot === undefined || !firstRunStarts(moment)) return;
    tried = true;
    runFlow('firstRun', workspaceRoot);
  };

  const runCommand = (mode: FirstRunMode): void => {
    const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (workspaceRoot === undefined || !setupCommandRuns({ workspaceOpen: workspaceRoot !== undefined, flowOpen })) return;
    runFlow(mode, workspaceRoot);
  };

  context.subscriptions.push(
    vscode.commands.registerCommand(RUN_SETUP_AGAIN.command, () => runCommand('runSetupAgain')),
    vscode.commands.registerCommand(CHOOSE_REFERENCE_REPOS.command, () => runCommand('chooseRepos')),
  );
  for (const view of views) context.subscriptions.push(view.onDidChangeVisibility(tryNow));
  tryNow();
}
