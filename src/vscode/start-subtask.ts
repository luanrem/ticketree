import * as vscode from 'vscode';
import { resolveBranchNameTemplate } from '../core/branch-name.ts';
import type { Row } from '../core/row.ts';
import { nameBoxOf, repoStep, START, START_REPO_HELP, startRepos, startSubtask, startTitle, type RepoStep, type StartRepoOption } from '../core/start-subtask.ts';
import type { IdentityReader } from './identity.ts';
import type { ReferenceReader } from './reference-view.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import { showWarning } from './warning.ts';

/** Shows a step as a picker of one item (DESIGN.md C12), with the option of the core marked, and resolves with the option accepted, or undefined for Esc. */
function pick(step: RepoStep): Promise<StartRepoOption | undefined> {
  const quickPick = vscode.window.createQuickPick();
  quickPick.title = step.title;
  quickPick.placeholder = step.help;
  quickPick.items = step.options.map(({ label, description }) => ({ label, description }));
  const marked = quickPick.items.find(({ label }) => label === step.picked);
  if (marked) quickPick.activeItems = [marked];
  return new Promise((resolve) => {
    quickPick.onDidAccept(() => {
      const [chosen] = quickPick.selectedItems;
      // Enter on a filter that matches nothing accepts no item: the picker stays open, as with any other picker.
      if (chosen === undefined) return;
      resolve(step.options.find(({ label }) => label === chosen.label));
      quickPick.dispose();
    });
    // Esc, or the picker hidden by VS Code, starts nothing; after an accept the promise is already resolved.
    quickPick.onDidHide(() => {
      resolve(undefined);
      quickPick.dispose();
    });
    quickPick.show();
  });
}

/**
 * Registers the command of the button `Start` (DESIGN.md C4 and C12): the step of the repo, the box of the name of the new branch, and the creation of the worktree by the core.
 * Esc in either creates nothing. The Sub-task is in `running`, with the Start, only once the name is confirmed, until the Stories folder and the worktrees are read again, so its row
 * says `starting…` all that time and turns into the row of the worktree with no step in between. It shows no message when it works; a refusal has the error notice of the core.
 * Everything it creates goes to `context.subscriptions`.
 */
export function registerStartSubtask(context: vscode.ExtensionContext, ports: Ports, output: vscode.OutputChannel, reader: IdentityReader, references: ReferenceReader, running: RunningStates): void {
  context.subscriptions.push(
    // A row that has nothing to start, or no row, does nothing; neither does a row of a Sub-task on which an action is already running, which a row from before the click may still be.
    vscode.commands.registerCommand(START.command, async (row?: Row) => {
      const target = row?.start;
      if (target === undefined || running.all().has(target.key)) return;
      const step = repoStep({ title: startTitle(target), help: START_REPO_HELP }, startRepos(await references.latest()), target.repo);
      const chosen = await pick(step);
      if (chosen === undefined) return;
      const template = resolveBranchNameTemplate(vscode.workspace.getConfiguration('ticketree').get('branchNameTemplate'));
      const nameBox = await nameBoxOf(ports.git, target, chosen.repo, template);
      if (nameBox.kind === 'failed') {
        showWarning(nameBox.warning, output);
        return;
      }
      const branch = await vscode.window.showInputBox({ ...nameBox.box, validateInput: nameBox.refusal });
      if (branch === undefined || !running.start(target.key, 'start')) return;
      try {
        const outcome = await startSubtask(ports.git, { target, repo: chosen.repo, branch });
        if (outcome.kind === 'failed') showWarning(outcome.warning, output);
        // The new worktree is found by a reading of the Stories folder, and its row shows `local only` once it is read: only then does the row leave `starting…`.
        await reader.readAgain();
        await reader.statusesRead();
      } finally {
        running.finish(target.key);
      }
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
