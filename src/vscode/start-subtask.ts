import * as vscode from 'vscode';
import { resolveBranchNameTemplate } from '../core/branch-name.ts';
import type { RemoteBranchesReading } from '../core/ports.ts';
import type { Row } from '../core/row.ts';
import {
  branchSearchHelp,
  branchStep,
  nameBoxOf,
  repoStep,
  START,
  START_REPO_HELP,
  startRepos,
  startSubtask,
  startTitle,
  type RepoStep,
  type StartRepo,
  type StartTarget,
  worktreeOfStart,
} from '../core/start-subtask.ts';
import { runningActionOf } from '../core/stories-view.ts';
import type { InstallQueue } from '../core/install-queue.ts';
import type { IdentityReader } from './identity.ts';
import { install } from './install.ts';
import type { ReferenceReader } from './reference-view.ts';
import type { RunningStates } from './running.ts';
import type { Ports } from './start.ts';
import { currentInstallCommands } from './stories-settings.ts';
import { showWarning } from './warning.ts';

/** An item of a step, as the core gives it: one that is not available is shown, and picking it does nothing. */
interface StepOption {
  label: string;
  description: string;
  available?: boolean;
}

/** A picker of one item that is shown (DESIGN.md C12): the picker itself, the label of the item accepted, or undefined for Esc, and the labels of the items that picking does nothing. */
interface ShownPicker {
  quickPick: vscode.QuickPick<vscode.QuickPickItem>;
  chosen: Promise<string | undefined>;
  unavailable: Set<string>;
}

/**
 * Shows a picker of one item with this title, and resolves `chosen` with the label of the item accepted, or undefined when it is hidden, by Esc or by VS Code. An item that is not
 * available is not accepted: the picker stays open.
 */
function showPicker(title: string, help: string): ShownPicker {
  const quickPick = vscode.window.createQuickPick();
  quickPick.title = title;
  quickPick.placeholder = help;
  const unavailable = new Set<string>();
  const chosen = new Promise<string | undefined>((resolve) => {
    quickPick.onDidAccept(() => {
      const [item] = quickPick.selectedItems;
      // Enter on a filter that matches nothing accepts no item, and Enter on an item that is not available picks nothing: the picker stays open.
      if (item === undefined || unavailable.has(item.label)) return;
      resolve(item.label);
      quickPick.dispose();
    });
    // After an accept the promise is already resolved.
    quickPick.onDidHide(() => {
      resolve(undefined);
      quickPick.dispose();
    });
  });
  quickPick.show();
  return { quickPick, chosen, unavailable };
}

/** Gives the picker the items of a step and its help text, with the item the core marked, if any, and the items the core says are not available. */
function showOptions({ quickPick, unavailable }: ShownPicker, help: string, options: readonly StepOption[], picked?: string): void {
  for (const { label, available } of options) if (available === false) unavailable.add(label);
  quickPick.placeholder = help;
  quickPick.items = options.map(({ label, description }) => ({ label, description }));
  const marked = quickPick.items.find(({ label }) => label === picked);
  if (marked) quickPick.activeItems = [marked];
  quickPick.busy = false;
}

/** What the step of the branch gave: a branch of the remote, or a new branch, with the search of the remote that the box of the name refuses by. */
type BranchChoice = { kind: 'existing'; branch: string } | { kind: 'new'; search: RemoteBranchesReading };

/**
 * The step of the branch (DESIGN.md C12): it shows at once, busy, saying which key it looks for, while git asks the remote. With branches to pick it shows them; with none, or with a
 * search that failed, it closes and the box of the name comes next. Esc while the remote is searched, or on the branches, starts nothing: the answer of the remote is then dropped.
 */
async function pickBranch(ports: Ports, output: vscode.OutputChannel, title: string, target: StartTarget, repo: StartRepo): Promise<BranchChoice | undefined> {
  const shown = showPicker(title, branchSearchHelp(target));
  const { quickPick, chosen } = shown;
  quickPick.busy = true;
  const searched = ports.git.listRemoteBranches(repo.clone).then((search) => ({ search }));
  const first = await Promise.race([searched, chosen.then(() => undefined)]);
  if (first === undefined) return undefined;
  const step = branchStep(target, repo, first.search);
  if (step.kind === 'box') {
    if (step.outputLine !== undefined) output.appendLine(step.outputLine);
    quickPick.dispose();
    return { kind: 'new', search: first.search };
  }
  showOptions(shown, step.help, step.options);
  const label = await chosen;
  const option = step.options.find((candidate) => candidate.label === label);
  if (option === undefined) return undefined;
  return option.existing === undefined ? { kind: 'new', search: first.search } : { kind: 'existing', branch: option.existing };
}

/** What the steps of the Start gave: the repo, the branch, and true for a branch of the remote. */
export interface StartSteps {
  repo: StartRepo;
  branch: string;
  existing: boolean;
}

/**
 * Walks the steps of the Start (DESIGN.md C12), all with the title of the step of the repo: the step of the repo, the step of the branch and, for a new branch, the box of its
 * name. Esc in any of them gives undefined, and so does a name box that could not be made, after its notice.
 */
export async function walkStartSteps(ports: Ports, output: vscode.OutputChannel, target: StartTarget, step: RepoStep): Promise<StartSteps | undefined> {
  const shown = showPicker(step.title, step.help);
  showOptions(shown, step.help, step.options, step.picked);
  const label = await shown.chosen;
  const repo = step.options.find((option) => option.label === label)?.repo;
  if (repo === undefined) return undefined;
  const branchChoice = await pickBranch(ports, output, step.title, target, repo);
  if (branchChoice === undefined) return undefined;
  if (branchChoice.kind === 'existing') return { repo, branch: branchChoice.branch, existing: true };
  const template = resolveBranchNameTemplate(vscode.workspace.getConfiguration('ticketree').get('branchNameTemplate'));
  const nameBox = await nameBoxOf(ports.git, target, repo, template, branchChoice.search);
  if (nameBox.kind === 'failed') {
    showWarning(nameBox.warning, output);
    return undefined;
  }
  const branch = await vscode.window.showInputBox({ ...nameBox.box, title: step.title, validateInput: nameBox.refusal });
  return branch === undefined ? undefined : { repo, branch, existing: false };
}

/**
 * Registers the command of the button `Start` (DESIGN.md C4 and C12): the step of the repo, the step of the branch and, for a new branch, the box of its name, and the creation of the
 * worktree by the core. Esc in any of them creates nothing. The worktree it creates is in `running`, with the Start, only once the branch is chosen, until the Stories folder and the worktrees
 * are read again, so its row says `starting…` all that time and turns into the row of the worktree with no step in between. When the core asks for the install of the new
 * worktree, it goes on in `running` with the Install, so its row turns from `starting…` straight to `installing…`, before and after the Stories folder is read again, which puts
 * the branch below it; the install waits its turn in the queue of the window, and the row leaves `installing…` after the reading of the worktree that its end asks for. A failure of the install
 * undoes nothing. It shows no message when it works; a refusal of the Start, or a failure of the install, has the error notice of the core. Everything it creates goes to
 * `context.subscriptions`.
 */
export function registerStartSubtask(
  context: vscode.ExtensionContext,
  ports: Ports,
  output: vscode.OutputChannel,
  reader: IdentityReader,
  references: ReferenceReader,
  running: RunningStates,
  installs: InstallQueue,
): void {
  context.subscriptions.push(
    // A row that has nothing to start, or no row, does nothing; neither does a row of a Sub-task whose Start, or the install that its Start goes on with, is still running, which a
    // row from before the click may still be.
    vscode.commands.registerCommand(START.command, async (row?: Row) => {
      const target = row?.start;
      if (target === undefined || runningActionOf(running.all(), target.folder, undefined) !== undefined) return;
      const chosen = await walkStartSteps(ports, output, target, repoStep({ title: startTitle(target), help: START_REPO_HELP }, startRepos(await references.latestReading()), target.repo));
      if (chosen === undefined) return;
      const { repo, branch, existing } = chosen;
      // The Start runs on the worktree it creates; a Start of another repo of the same Sub-task, clicked on a row from before, does nothing, while the Start or its install runs.
      const worktree = worktreeOfStart(target, repo.name);
      if (runningActionOf(running.all(), target.folder, undefined) !== undefined || !running.start(worktree, 'start')) return;
      try {
        const outcome = await startSubtask(ports, { target, repo, branch, existing, installCommands: currentInstallCommands() });
        if (outcome.kind === 'failed') showWarning(outcome.warning, output);
        // Before the reading, so that the row turns from `starting…` straight to `installing…`: the row with no worktree spins with the install as it did with the Start.
        const installAsked = outcome.kind === 'started' ? outcome.install : undefined;
        if (installAsked !== undefined) running.change(worktree, 'install');
        // The new worktree is found by a reading of the Stories folder, and its row shows what git says of it once it is read: only then does the row leave `starting…`, with no install.
        await reader.readAgain();
        await reader.statusesRead();
        if (installAsked !== undefined) {
          await install(installs, installAsked, output);
          // The row leaves `installing…` only after this reading, so it never shows the `hooks missing` of before.
          await reader.readWorktrees([installAsked.worktree]);
        }
      } finally {
        running.finish(worktree);
      }
      // The click is over when the screen says what happened.
      await reader.latest();
    }),
  );
}
