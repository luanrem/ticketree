import { firstLineOfFailure } from './first-line.ts';
import { hooksMissing } from './hooks.ts';
import { withoutSecret } from './no-access.ts';
import type { InstallPort, WorktreeStatus } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Install`, on the row of a Sub-task with `hooks missing` and an install command (DESIGN.md C4); it takes the row, whose `install` says what to run. */
export const INSTALL = { command: 'ticketree.install', title: 'Install' } as const;

/** The facts of a reading of a worktree that the install command is chosen by. */
export type InstallFacts = Pick<Extract<WorktreeStatus, { kind: 'read' }>, 'lockfiles'>;

/** Each lockfile with the command it gives, in the order of preference: the first one at the root of the worktree wins. None of the commands writes the lockfile. */
export const LOCKFILE_COMMANDS: readonly (readonly [string, string])[] = [
  ['pnpm-lock.yaml', 'pnpm install --frozen-lockfile'],
  ['yarn.lock', 'yarn install --frozen-lockfile'],
  ['package-lock.json', 'npm ci'],
];

/** Why a repo has no install command: `none` is a repo with no lockfile at the root. */
export type NoInstallReason = 'none';

/** The install command of a repo, or why there is none. */
export type InstallCommand = { kind: 'command'; command: string } | { kind: 'unavailable'; reason: NoInstallReason };

/** The install command of the repo of a worktree, by the first lockfile at its root in the order of `LOCKFILE_COMMANDS`; with none, no command. */
export function installCommandOf(facts: InstallFacts): InstallCommand {
  const found = LOCKFILE_COMMANDS.find(([lockfile]) => facts.lockfiles.includes(lockfile));
  return found === undefined ? { kind: 'unavailable', reason: 'none' } : { kind: 'command', command: found[1] };
}

const UNAVAILABLE_LINES: Record<NoInstallReason, (repo: string) => string> = { none: (repo) => `Install unavailable: no install command for ${repo}` };

/** The line of the tooltip of a row with `hooks missing` whose repo has no install command, under the line of the indicator (DESIGN.md C4, "Botão desabilitado"). */
export function installUnavailableLine(reason: NoInstallReason, repo: string): string {
  return UNAVAILABLE_LINES[reason](repo);
}

/**
 * What the row of the worktree in the folder `worktree` says of the Install: nothing when its hooks are not missing, or when it has no reading, else the install command or why there
 * is none, which the button and the line of the tooltip take from here.
 */
export function installOfHooks(status: WorktreeStatus | undefined, worktree: string): InstallCommand | undefined {
  if (status?.kind !== 'read' || !hooksMissing(status, worktree)) return undefined;
  return installCommandOf(status);
}

/**
 * The install command to run at a click on the button `Install`, from the reading of the worktree made at the click: the one the core chooses now, which may differ from the one of
 * the row, read earlier; undefined when there is none any more, or the reading failed, and then nothing runs.
 */
export function installCommandAtClick(status: WorktreeStatus): string | undefined {
  if (status.kind !== 'read') return undefined;
  const command = installCommandOf(status);
  return command.kind === 'command' ? command.command : undefined;
}

/** What a click on the button `Install` of a row needs: where the worktree is, whose it is, and the command the reading chose. The thin layer hands it to the command and decides nothing. */
export interface InstallTarget {
  /** The folder of the worktree. */
  worktree: string;
  /** The name of the repo. */
  repo: string;
  /** The short key of the Sub-task, such as `101`. */
  shortKey: string;
  /** The whole key of the Sub-task, such as `ACME-101`. */
  key: string;
  /** The install command, as the reading of the row chose it. */
  command: string;
}

/**
 * Runs the install of the target through the port, and writes to the output channel, by `write`: `Installing in {folder}: {command}` first, each line of the output as it comes, and
 * `{folder}: install finished` when it installs. A failure gives the error notice `Install failed in {repo} ({shortKey}).` (DESIGN.md C11), whose line for the channel is the line of
 * the end, which is then not written here, so the channel does not have it twice. Every line is cleaned of the user and the password of an address.
 */
export async function runInstall(port: InstallPort, target: InstallTarget, write: (line: string) => void): Promise<Warning | undefined> {
  const { worktree } = target;
  write(withoutSecret(`Installing in ${worktree}: ${target.command}`));
  const result = await port.run(worktree, target.command, (line) => write(withoutSecret(line)));
  if (result.kind === 'installed') {
    write(`${worktree}: install finished`);
    return undefined;
  }
  const end = result.kind === 'failed' ? `install failed with exit code ${result.code}` : firstLineOfFailure(result.detail);
  return { text: `Install failed in ${target.repo} (${target.shortKey}).`, button: SHOW_OUTPUT, outputLine: `${worktree}: ${end}` };
}
