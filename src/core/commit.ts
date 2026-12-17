import { firstLineOfFailure } from './first-line.ts';
import { isConflicted } from './conflicted-file.ts';
import { installOfHooks, type InstallTarget } from './install.ts';
import { splitDoneText } from './plan-ticket.ts';
import type { ChangedFile, WorktreeStatus } from './ports.ts';
import type { Notice } from './warning.ts';

/** The command of the button `Copy command`, on the row whose kind has the mark `.commit`; it takes the row, whose `commit` says which worktree (DESIGN.md C4). */
export const COPY_COMMIT_COMMAND = { command: 'ticketree.copyCommitCommand', title: 'Copy command' } as const;

/** The format of the suggested commit message when the setting `ticketree.commitMessageTemplate` is not set (docs/reference/settings.md). */
export const DEFAULT_COMMIT_MESSAGE_TEMPLATE = '{subtaskKey}: {message}';

/** A done line of a plan ticket of the Sub-task, as the last reading of the Stories folder has it. */
export interface DoneLine {
  /** The two digits at the start of the name of the plan ticket, as written: `01`. */
  number: string;
  /** The repo the plan ticket names; empty when it names none. */
  repo: string;
  /** What the done line says after the marker (`2026-11-21, ACME-201: add status filter`). */
  text: string;
}

/** What a click on a button of the Commit of a row needs: where the worktree of the row is, whose it is, and the done lines the suggested message comes from. The thin layer hands it to the command and decides nothing. */
export interface CommitTarget {
  /** The folder of the worktree. */
  worktree: string;
  /** The name of the repo. */
  repo: string;
  /** The short key of the Sub-task, such as `101`. */
  shortKey: string;
  /** The whole key of the Sub-task, such as `ACME-101`. */
  subtaskKey: string;
  /** The done lines of every plan ticket of the Sub-task that is done, whatever its repo. */
  doneLines: readonly DoneLine[];
}

/**
 * The files of the reading that have something in the stage: the first letter of the code of `status` is `M`, `A`, `D`, `R`, `C` or `T`, so a file changed again after it was staged
 * (`MM`) counts, and a new file that git does not follow (`??`), one changed only out of the stage (` M`) and one in conflict do not. The order is the one git gave them.
 */
export function stagedFiles(files: readonly ChangedFile[]): ChangedFile[] {
  return files.filter((file) => 'MADRCT'.includes(file.code.charAt(0)) && !isConflicted(file));
}

/** The files of the reading that have something out of the stage: the second letter of the code of `status` is not a space, which takes the new file that git does not follow (`??`) and the staged one changed again (`MM`). */
export function filesOutOfStage(files: readonly ChangedFile[]): ChangedFile[] {
  return files.filter((file) => file.code.charAt(1) !== ' ' && file.code.charAt(1) !== '');
}

/**
 * Whether the buttons of the Commit are on the row of a worktree: its reading worked, it is on a branch, no merge is in progress, and some file is staged. The hooks missing, the
 * repo being out of access and a shallow clone do not count. A worktree that was not read yet, or that has none, has no button.
 */
export function commitApplies(status: WorktreeStatus | undefined): boolean {
  return status?.kind === 'read' && status.branch.kind === 'branch' && !status.merging && stagedFiles(status.localChanges).length > 0;
}

/**
 * The lines the tooltip of the row of a worktree gets for the Commit that does not apply (DESIGN.md C4, "Botão desabilitado"): `Commit unavailable: detached HEAD` on a detached HEAD
 * with a file staged and no merge in progress. With nothing staged, or with a merge in progress, there is none: there was nothing to commit, or its own line says it.
 */
export function commitUnavailableLines(status: WorktreeStatus | undefined): string[] {
  if (status?.kind !== 'read' || status.branch.kind === 'branch' || status.merging || stagedFiles(status.localChanges).length === 0) return [];
  return ['Commit unavailable: detached HEAD'];
}

/** The format of the setting: a text, without the spaces of the ends; empty, only spaces or not a text is the format of the factory. */
function resolveTemplate(raw: unknown): string {
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : DEFAULT_COMMIT_MESSAGE_TEMPLATE;
}

/** The done line that counts: the one with the most recent date, the plan ticket of the greater number when the dates are the same, and a line with no date as the oldest of all. */
function latestDoneLine(lines: readonly DoneLine[]): DoneLine | undefined {
  const dated = lines.map((line) => ({ line, date: splitDoneText(line.text).date ?? '' }));
  dated.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : Number(b.line.number) - Number(a.line.number)));
  return dated[0]?.line;
}

/**
 * The message the Commit suggests, for the row of `repo` in the Sub-task `subtaskKey`: the text of the done line of the plan tickets of that repo, and of those that name no repo, that
 * is the most recent, as it is and with no format over it. With no done line, or no text in the chosen one, the format of `ticketree.commitMessageTemplate` as the setting was read,
 * with `{subtaskKey}` as the key and `{message}` as nothing (`ACME-101: `).
 */
export function suggestedCommitMessage(input: { doneLines: readonly DoneLine[]; repo: string; subtaskKey: string; template: unknown }): string {
  const chosen = latestDoneLine(input.doneLines.filter((line) => line.repo === '' || line.repo === input.repo));
  const message = chosen === undefined ? '' : splitDoneText(chosen.text).message;
  if (message !== '') return message;
  // One pass, so that a key is never read again as a placeholder.
  return resolveTemplate(input.template).replace(/\{(subtaskKey|message)\}/g, (_whole, name: string) => (name === 'subtaskKey' ? input.subtaskKey : ''));
}

/** The text between single quotes, with each single quote of it written as `'\''`: bash and zsh read nothing in it but that. */
function quoted(text: string): string {
  return `'${text.replaceAll("'", "'\\''")}'`;
}

/** The command that Copy command copies: `git -C '{folder}' commit -m '{message}'`, which commits what is staged in the worktree from any terminal, and runs the hooks of the repo. */
export function commitCommandText(worktree: string, message: string): string {
  return `git -C ${quoted(worktree)} commit -m ${quoted(message)}`;
}

/** The error notice (DESIGN.md C11) of a Commit or a Copy command that stopped at the hooks of the repo missing in the worktree, and the install the button `Install` of the notice runs; undefined with no install command, and then the notice has no button. */
export interface CommitHooksNotice {
  text: string;
  install: InstallTarget | undefined;
}

/**
 * The notice of the hooks missing, from the reading of the click and the value of `ticketree.installCommands`: `Commit hooks are missing in {repo} ({shortKey}). Install them first.`,
 * with the install of the repo, which is the one of the button `Install` of the row, when it has a command. Undefined when the hooks are in order, or the reading did not work.
 */
export function commitHooksNotice(target: Pick<CommitTarget, 'worktree' | 'repo' | 'shortKey'>, status: WorktreeStatus | undefined, installCommands: unknown): CommitHooksNotice | undefined {
  const hooks = installOfHooks(status, target.worktree, installCommands, target.repo);
  if (hooks === undefined) return undefined;
  const text = `Commit hooks are missing in ${target.repo} (${target.shortKey}). Install them first.`;
  return { text, install: hooks.kind === 'command' ? { worktree: target.worktree, repo: target.repo, shortKey: target.shortKey, command: hooks.command } : undefined };
}

/** What Copy command needs: the reading of the worktree, the two settings, and the clipboard. */
export interface CopyCommitPorts {
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeStatus | undefined>;
  /** The value of `ticketree.installCommands` as it is now. */
  installCommands(): unknown;
  /** The value of `ticketree.commitMessageTemplate` as it is now. */
  template(): unknown;
  /** Puts the text in the clipboard. It rejects when it cannot. */
  copy(text: string): Promise<void>;
}

/** What Copy command did: nothing, because the Commit no longer applies; stopped at the hooks missing; copied; or could not copy, with the line for the output channel. */
export type CopyCommitOutcome =
  | { kind: 'skipped' }
  | { kind: 'hooksMissing'; notice: CommitHooksNotice }
  | { kind: 'copied'; notice: Notice }
  | { kind: 'copyFailed'; outputLine: string };

/**
 * Copy command of the target, in this order: it reads the worktree again, because the row may be old, and with the Commit no longer applying it stops with nothing said; with the
 * hooks missing it stops with their notice, since the command pasted would commit with no check; else it copies `git -C '{folder}' commit -m '{message}'`, with the suggested message,
 * and says `Commit command copied.`. It runs nothing, takes no worktree and never throws: a clipboard that fails gives the line for the output channel, and no notice.
 */
export async function copyCommitCommand(ports: CopyCommitPorts, target: CommitTarget): Promise<CopyCommitOutcome> {
  const status = await ports.read();
  if (!commitApplies(status)) return { kind: 'skipped' };
  const notice = commitHooksNotice(target, status, ports.installCommands());
  if (notice !== undefined) return { kind: 'hooksMissing', notice };
  const message = suggestedCommitMessage({ doneLines: target.doneLines, repo: target.repo, subtaskKey: target.subtaskKey, template: ports.template() });
  try {
    await ports.copy(commitCommandText(target.worktree, message));
  } catch (error) {
    return { kind: 'copyFailed', outputLine: `Could not copy the commit command: ${firstLineOfFailure(error)}` };
  }
  return { kind: 'copied', notice: { text: 'Commit command copied.' } };
}
