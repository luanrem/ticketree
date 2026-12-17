import type { Confirmation } from './confirmation.ts';
import { firstLineOfFailure, firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import { isConflicted } from './conflicted-file.ts';
import { installOfHooks, type InstallTarget } from './install.ts';
import { splitDoneText } from './plan-ticket.ts';
import type { ChangedFile, GitPort, WorktreeStatus } from './ports.ts';
import { SHOW_OUTPUT, type Notice, type Warning } from './warning.ts';
import type { WorktreeState } from './worktree-state.ts';

/** The command of the button `Commit`, on the row whose kind has the mark `.commit`; it takes the row, whose `commit` says which worktree (DESIGN.md C4). */
export const COMMIT = { command: 'ticketree.commit', title: 'Commit' } as const;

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

/** Whether a commit of the branch has `message` as its first line, with no space at the ends of either: the done line is one line, and `git commit -m` writes the message as the first line. */
function isUsed(message: string, branchMessages: readonly string[]): boolean {
  return branchMessages.some((full) => (full.split(/\r?\n/)[0] ?? '').trim() === message);
}

/**
 * The message the Commit suggests, for the row of `repo` in the Sub-task `subtaskKey`: the text of the done line of the plan tickets of that repo, and of those that name no repo, that
 * is the most recent, as it is and with no format over it, unless a commit of the branch already has it as its first line (`branchMessages`, the whole message of each). With no done
 * line, no text in the chosen one, or the message used, the format of `ticketree.commitMessageTemplate` as the setting was read, with `{subtaskKey}` as the key and `{message}` as
 * nothing (`ACME-101: `).
 */
export function suggestedCommitMessage(input: { doneLines: readonly DoneLine[]; repo: string; subtaskKey: string; template: unknown; branchMessages: readonly string[] }): string {
  const chosen = latestDoneLine(input.doneLines.filter((line) => line.repo === '' || line.repo === input.repo));
  const message = chosen === undefined ? '' : splitDoneText(chosen.text).message;
  if (message !== '' && !isUsed(message, input.branchMessages)) return message;
  // One pass, so that a key is never read again as a placeholder.
  return resolveTemplate(input.template).replace(/\{(subtaskKey|message)\}/g, (_whole, name: string) => (name === 'subtaskKey' ? input.subtaskKey : ''));
}

/**
 * The suggested message of the target for the worktree as `status` read it: it asks git for the messages of the commits of the branch, with the default branch of the reading, and
 * suggests by them. Messages that cannot be read leave the suggestion as the done line says it, and the first line of the error goes to the output channel as `{folder}: {line}`.
 */
async function suggestionFor(
  ports: { git: Pick<GitPort, 'readBranchMessages'>; log(line: string): void },
  target: CommitTarget,
  status: WorktreeStatus | undefined,
  template: unknown,
): Promise<string> {
  const defaultBranch = status?.kind === 'read' ? status.defaultBranch : undefined;
  const reading = await ports.git.readBranchMessages(target.worktree, defaultBranch);
  if (reading.kind === 'failed') ports.log(`${target.worktree}: ${firstLineOfFailure(reading.detail)}`);
  return suggestedCommitMessage({ doneLines: target.doneLines, repo: target.repo, subtaskKey: target.subtaskKey, template, branchMessages: reading.kind === 'messages' ? reading.messages : [] });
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

/** What Copy command needs: git, the reading of the worktree, the two settings, the clipboard, and the output channel. */
export interface CopyCommitPorts {
  git: Pick<GitPort, 'readBranchMessages'>;
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeStatus | undefined>;
  /** The value of `ticketree.installCommands` as it is now. */
  installCommands(): unknown;
  /** The value of `ticketree.commitMessageTemplate` as it is now. */
  template(): unknown;
  /** Puts the text in the clipboard. It rejects when it cannot. */
  copy(text: string): Promise<void>;
  /** Writes a line in the output channel. */
  log(line: string): void;
}

/** What Copy command did: nothing, because the Commit no longer applies; stopped at the hooks missing; copied; or could not copy, with the line for the output channel. */
export type CopyCommitOutcome =
  | { kind: 'skipped' }
  | { kind: 'hooksMissing'; notice: CommitHooksNotice }
  | { kind: 'copied'; notice: Notice }
  | { kind: 'copyFailed'; outputLine: string };

/**
 * Copy command of the target, in this order: it reads the worktree again, because the row may be old, and with the Commit no longer applying it stops with nothing said; with the
 * hooks missing it stops with their notice, since the command pasted would commit with no check; else it reads the messages of the commits of the branch, to suggest by them, and copies
 * `git -C '{folder}' commit -m '{message}'`, with the suggested message, and says `Commit command copied.`. It runs nothing, takes no worktree and never throws: a clipboard that fails gives the line for the output channel, and no notice.
 */
export async function copyCommitCommand(ports: CopyCommitPorts, target: CommitTarget): Promise<CopyCommitOutcome> {
  const status = await ports.read();
  if (!commitApplies(status)) return { kind: 'skipped' };
  const notice = commitHooksNotice(target, status, ports.installCommands());
  if (notice !== undefined) return { kind: 'hooksMissing', notice };
  const message = await suggestionFor(ports, target, status, ports.template());
  try {
    await ports.copy(commitCommandText(target.worktree, message));
  } catch (error) {
    return { kind: 'copyFailed', outputLine: `Could not copy the commit command: ${firstLineOfFailure(error)}` };
  }
  return { kind: 'copied', notice: { text: 'Commit command copied.' } };
}

/** How many staged files the confirmation of the Commit lists; the rest is counted (`and 130 more files.`). */
const MAX_LISTED_FILES = 20;

function plural(count: number, one: string, other: string): string {
  return count === 1 ? `1 ${one}` : `${count} ${other}`;
}

/** The box where the message of the Commit is typed (DESIGN.md C12), as plain data: the thin layer hands it to `window.showInputBox`. */
export interface CommitInputBox {
  title: string;
  /** The help text of the box. */
  prompt: string;
  /** The suggested message. */
  value: string;
  /** The two offsets of the value to select: both at its end, which is the cursor, with nothing selected. */
  valueSelection: [number, number];
}

/** The box of the Commit of the target, with the suggestion as the value and the cursor at the end of it, so that `ACME-101: ` is completed and the key is not deleted. */
export function commitInputBox(target: Pick<CommitTarget, 'shortKey' | 'repo'>, suggestion: string): CommitInputBox {
  return { title: `Commit ${target.shortKey} in ${target.repo}`, prompt: 'Commit message', value: suggestion, valueSelection: [suggestion.length, suggestion.length] };
}

/** What the box of the Commit says under a message it does not accept, which is one with no text, or only spaces; undefined when it accepts it. A message that is only the key (`ACME-101:`) has text, and passes. */
export function commitMessageProblem(text: string): string | undefined {
  return text.trim() === '' ? 'Type a commit message.' : undefined;
}

/**
 * The confirmation of the Commit (DESIGN.md C13), asked with the reading the click made of the worktree and the message typed: the title with how many files are staged, and the detail with the
 * message on the first line, then each staged file on its own, in the order git gave them and by the new name of a renamed one, up to 20, then how many are left (`and 130 more files.`),
 * and, last, how many files have changes out of the stage and so are not included.
 */
export function commitConfirmation(target: Pick<CommitTarget, 'repo'>, status: WorktreeStatus | undefined, message: string): Confirmation {
  const changes = status?.kind === 'read' ? status.localChanges : [];
  const staged = stagedFiles(changes);
  const rest = staged.length - MAX_LISTED_FILES;
  const outOfStage = filesOutOfStage(changes).length;
  const lines = [
    message,
    ...staged.slice(0, MAX_LISTED_FILES).map(({ path }) => path),
    ...(rest > 0 ? [`and ${plural(rest, 'more file', 'more files')}.`] : []),
    ...(outOfStage > 0 ? [`${plural(outOfStage, 'file', 'files')} with unstaged changes ${outOfStage === 1 ? 'is' : 'are'} not included.`] : []),
  ];
  return { title: `Commit ${plural(staged.length, 'file', 'files')} in ${target.repo}?`, detail: lines.join('\n'), button: COMMIT.title };
}

/** What tells a staged file apart for the check before the commit: its path, the one it had before when it was renamed, and the letter of its stage. */
function stageKey({ path, oldPath, code }: ChangedFile): string {
  return JSON.stringify([code.charAt(0), path, oldPath ?? '']);
}

/**
 * Whether the staged files of the worktree are not the ones of the reading before: the set of paths staged, with the old path of a renamed file, or the letter of the stage of any of them
 * differs. The order does not count. A file the session stages again with other content and the same letter is not seen: the confirmation shows names, not content.
 */
export function stagedFilesChanged(before: WorktreeStatus | undefined, after: WorktreeStatus | undefined): boolean {
  const keys = (status: WorktreeStatus | undefined): string[] => (status?.kind === 'read' ? stagedFiles(status.localChanges).map(stageKey).sort() : []);
  const [was, now] = [keys(before), keys(after)];
  return was.length !== now.length || was.some((key, index) => key !== now[index]);
}

/** The text of the error notice (DESIGN.md C11) of a Commit stopped because the staged files changed after the confirmation, with no button: `The staged files in {repo} ({shortKey}) changed. Nothing was committed.`. */
export function stagedChangedNotice(target: Pick<CommitTarget, 'repo' | 'shortKey'>): string {
  return `The staged files in ${target.repo} (${target.shortKey}) changed. Nothing was committed.`;
}

/**
 * The error notice (DESIGN.md C11) of a Commit that git refused, as when a hook of the repo stops it, or that did not run: `Commit failed in {repo} ({shortKey}). {line}`, with the output channel
 * as in the Pull (`pullRefused`): `{folder}: {line}` and then the whole error, with no `hint:` line.
 */
export function commitRefused(target: Pick<CommitTarget, 'worktree' | 'repo' | 'shortKey'>, failure: { output: string }): Warning {
  const line = firstLineOfRefusal(failure.output);
  return { text: `Commit failed in ${target.repo} (${target.shortKey}). ${line}`, button: SHOW_OUTPUT, outputLine: `${target.worktree}: ${line}`, moreOutputLines: linesOfRefusal(failure.output) };
}

/** What the Commit needs: git, the reading of the worktree, the settings, the box and the modal, and the guards of the worktree. */
export interface CommitPorts {
  git: Pick<GitPort, 'commit' | 'readBranchMessages'>;
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeState | undefined>;
  /** Takes the worktree for this click until `release`: false when another click of the Commit on it is not over, from its click to its end, which includes the box and the modal. */
  claim(): boolean;
  /** Lets go of what `claim` took. */
  release(): void;
  /** Whether the worktree cannot be touched now: an action already runs on it, it waits in the queue of the Updates, or its repo is in `unshallowing`. */
  busy(): boolean;
  /** The value of `ticketree.installCommands` as it is now. */
  installCommands(): unknown;
  /** The value of `ticketree.commitMessageTemplate` as it is now. */
  template(): unknown;
  /** Opens the box of the message: the text typed and confirmed, or undefined for Esc. */
  ask(box: CommitInputBox): Promise<string | undefined>;
  /** Asks the confirmation: true only when the user picks its button. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Puts the worktree in `running` with the Commit, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
  /** Takes the worktree out of `running`. */
  finish(): void;
  /** Writes a line in the output channel. */
  log(line: string): void;
}

/**
 * What the Commit did: nothing, because it was stopped or no longer applies; stopped at the hooks missing; stopped because the staged files changed while the confirmation was open, with the text of
 * its error notice, which has no button; committed; or was refused by git, with its error notice.
 */
export type CommitOutcome =
  | { kind: 'skipped' }
  | { kind: 'hooksMissing'; notice: CommitHooksNotice }
  | { kind: 'stagedChanged'; text: string }
  | { kind: 'refused'; warning: Warning }
  | { kind: 'done' };

/**
 * The Commit of the target, in this order: a worktree that another click of the Commit has, or that is busy, stops before anything; it reads the worktree again, because the row may be
 * old, and with the Commit no longer applying it stops with nothing said, and with the hooks missing it stops with their notice, since a commit without them would go with no check; it reads
 * the messages of the commits of the branch and asks the message, with the suggested one as its value, and Esc stops; it asks the confirmation, with the files of that reading, and a cancel
 * stops; then, if the worktree is still not busy, it puts it in `running` with the reading of the click and reads it once more, now that nothing else of the row can run: with the Commit no
 * longer applying it stops with nothing said, with the hooks missing it stops with their notice, and with the staged files not the ones the confirmation showed it stops with the notice of
 * the stage that changed, and in none of them has committed anything. Else it commits what is staged, with the message as typed and the hooks of the repo, and, whether it worked or not,
 * reads the worktree again before taking it out of `running`, so its row never shows the files of before. Gives the notice of a refusal, and nothing more when it worked, because the row
 * already shows the result.
 */
export async function commit(ports: CommitPorts, target: CommitTarget): Promise<CommitOutcome> {
  if (!ports.claim()) return { kind: 'skipped' };
  try {
    if (ports.busy()) return { kind: 'skipped' };
    const state = await ports.read();
    if (!commitApplies(state?.status)) return { kind: 'skipped' };
    const notice = commitHooksNotice(target, state?.status, ports.installCommands());
    if (notice !== undefined) return { kind: 'hooksMissing', notice };
    const suggestion = await suggestionFor(ports, target, state?.status, ports.template());
    const message = await ports.ask(commitInputBox(target, suggestion));
    if (message === undefined || !(await ports.confirm(commitConfirmation(target, state?.status, message)))) return { kind: 'skipped' };
    // The box and the modal may have been open for long: an Unshallow or another action may have started on the worktree meanwhile.
    if (ports.busy() || !ports.start(state)) return { kind: 'skipped' };
    try {
      // The session may have changed the stage or the hooks while the user read the confirmation; in `running` no other button of the row runs between this reading and the commit.
      const again = await ports.read();
      if (!commitApplies(again?.status)) return { kind: 'skipped' };
      const missing = commitHooksNotice(target, again?.status, ports.installCommands());
      if (missing !== undefined) return { kind: 'hooksMissing', notice: missing };
      if (stagedFilesChanged(state?.status, again?.status)) return { kind: 'stagedChanged', text: stagedChangedNotice(target) };
      const result = await ports.git.commit(target.worktree, message);
      await ports.read();
      return result.kind === 'failed' ? { kind: 'refused', warning: commitRefused(target, result) } : { kind: 'done' };
    } finally {
      ports.finish();
    }
  } finally {
    ports.release();
  }
}
