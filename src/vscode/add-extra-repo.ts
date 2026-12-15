import * as vscode from 'vscode';
import { ADD_EXTRA_REPO, addExtraRepo, addExtraRepoStep } from '../core/add-extra-repo.ts';
import { readPrimaryRepos } from '../core/primary-repos.ts';
import type { Row } from '../core/row.ts';
import { startRepos } from '../core/start-subtask.ts';
import { addingIn } from '../core/stories-view.ts';
import type { IdentityReader } from './identity.ts';
import type { ReferenceReader } from './reference-view.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import { walkStartSteps } from './start-subtask.ts';
import { currentSettings } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/**
 * Registers the item `Add extra repo…` of the menu of the row of a Sub-task with a worktree (DESIGN.md C12 and C14): the steps of the Start, with the title `Add extra repo to 101`
 * and the repos the Sub-task does not use yet, and the work of the core. Esc in any step creates nothing and writes nothing. Once the branch is chosen, the row clicked is in
 * `running` with the repo it adds, so it says `adding web-app…`, until the Stories folder and the worktrees are read again; only one Add runs in a Sub-task at a time. A file of
 * the primary repos that cannot be read gives its notice before any step. It shows no message when it works: the new row is the confirmation. Everything it creates goes to
 * `context.subscriptions`.
 */
export function registerAddExtraRepo(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  references: ReferenceReader,
  running: RunningStates,
): void {
  context.subscriptions.push(
    // A row with nothing to add, a row whose action runs, which a row from before the click may still be, and a Sub-task with an Add running do nothing.
    vscode.commands.registerCommand(ADD_EXTRA_REPO.command, async (row?: Row) => {
      const target = row?.addExtraRepo;
      const folder = vscode.workspace.workspaceFolders?.[0];
      if (target === undefined || folder === undefined || running.all().has(target.worktree) || addingIn(running.all(), target.folder)) return;
      const storiesRoot = `${folder.uri.fsPath}/${currentSettings().storiesFolder}`;
      // The file is read now, and not taken from the tree: an unreadable one is never written, so the steps would be walked for nothing.
      const reading = await readPrimaryRepos(ports.disk, storiesRoot);
      if (reading.kind === 'unreadable') {
        showWarning(reading.warning, output);
        return;
      }
      const chosen = await walkStartSteps(ports, output, target, addExtraRepoStep(target, startRepos(await references.latestReading())));
      if (chosen === undefined || addingIn(running.all(), target.folder) || !running.start(target.worktree, { add: chosen.repo.name })) return;
      try {
        const outcome = await addExtraRepo(ports, storiesRoot, { target, ...chosen });
        if (outcome.kind === 'failed') showWarning(outcome.warning, output);
        // The new worktree is found by a reading of the Stories folder: only then does the row leave `adding web-app…`, with the new row below it.
        await reader.readAgain();
        await reader.statusesRead();
      } finally {
        running.finish(target.worktree);
      }
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
