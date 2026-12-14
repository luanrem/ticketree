import { firstLineOfFailure } from './first-line.ts';
import { hooksMissing } from './hooks.ts';
import { isObject } from './is-object.ts';
import { withoutSecret } from './no-access.ts';
import type { InstallPort, WorktreeStatus } from './ports.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Install`, on the row of a Sub-task with `hooks missing` and an install command (DESIGN.md C4); it takes the row, whose `install` says what to run. */
export const INSTALL = { command: 'ticketree.install', title: 'Install' } as const;

/** The setting that gives the install command of a repo by its name: `{ "billing-api": "yarn install --frozen-lockfile && yarn build" }`. */
export const INSTALL_COMMANDS_SETTING = 'ticketree.installCommands';

/** The facts of a reading of a worktree that the install command is chosen by. */
export type InstallFacts = Pick<Extract<WorktreeStatus, { kind: 'read' }>, 'lockfiles' | 'dependenciesCommitted'>;

/** Each lockfile with the command it gives, in the order of preference: the first one at the root of the worktree wins. None of the commands writes the lockfile. */
export const LOCKFILE_COMMANDS: readonly (readonly [string, string])[] = [
  ['pnpm-lock.yaml', 'pnpm install --frozen-lockfile'],
  ['yarn.lock', 'yarn install --frozen-lockfile'],
  ['package-lock.json', 'npm ci'],
];

/** Why a repo has no install command: `committed` is a repo with its dependencies in git; `none`, a repo with no lockfile at the root, or with its command empty in the setting. */
export type NoInstallReason = 'committed' | 'none';

/** The install command of a repo, or why there is none. */
export type InstallCommand = { kind: 'command'; command: string } | { kind: 'unavailable'; reason: NoInstallReason };

/** The command of `ticketree.installCommands` for the repo: undefined when the setting is not an object, has no such repo, or has a value for it that is not a text. */
function configuredCommand(installCommands: unknown, repo: string): string | undefined {
  if (!isObject(installCommands) || !Object.hasOwn(installCommands, repo)) return undefined;
  const command = installCommands[repo];
  return typeof command === 'string' ? command : undefined;
}

/**
 * The install command of the repo of a worktree, in this order: none in a repo with `node_modules` in git, whatever the setting says; the command of `ticketree.installCommands`
 * for the repo, the value of the setting as it is, where a command empty or with only spaces turns the install off; else the first lockfile at the root in the order of
 * `LOCKFILE_COMMANDS`; with none, no command.
 */
export function installCommandOf(facts: InstallFacts, installCommands: unknown, repo: string): InstallCommand {
  if (facts.dependenciesCommitted) return { kind: 'unavailable', reason: 'committed' };
  const configured = configuredCommand(installCommands, repo);
  if (configured !== undefined) return configured.trim() === '' ? { kind: 'unavailable', reason: 'none' } : { kind: 'command', command: configured };
  const found = LOCKFILE_COMMANDS.find(([lockfile]) => facts.lockfiles.includes(lockfile));
  return found === undefined ? { kind: 'unavailable', reason: 'none' } : { kind: 'command', command: found[1] };
}

const UNAVAILABLE_LINES: Record<NoInstallReason, (repo: string) => string> = {
  committed: () => 'Install unavailable: dependencies are committed',
  none: (repo) => `Install unavailable: no install command for ${repo}`,
};

/** The line of the tooltip of a row with `hooks missing` whose repo has no install command, under the line of the indicator (DESIGN.md C4, "Botão desabilitado"). */
export function installUnavailableLine(reason: NoInstallReason, repo: string): string {
  return UNAVAILABLE_LINES[reason](repo);
}

/**
 * What the row of the worktree of `repo` in the folder `worktree` says of the Install: nothing when its hooks are not missing, or when it has no reading, else the install command,
 * with `installCommands` the value of the setting, or why there is none, which the button and the line of the tooltip take from here.
 */
export function installOfHooks(status: WorktreeStatus | undefined, worktree: string, installCommands: unknown, repo: string): InstallCommand | undefined {
  if (status?.kind !== 'read' || !hooksMissing(status, worktree)) return undefined;
  return installCommandOf(status, installCommands, repo);
}

/**
 * The install command to run at a click on the button `Install` of a worktree of `repo`, or at the end of a Start that created it, from the reading of the worktree and the value of
 * `ticketree.installCommands`, both taken then: the one the core chooses now, which may differ from the one of the row, read earlier; undefined when there is none any more, or the
 * reading failed, and then nothing runs.
 */
export function installCommandAtClick(status: WorktreeStatus, installCommands: unknown, repo: string): string | undefined {
  if (status.kind !== 'read') return undefined;
  const command = installCommandOf(status, installCommands, repo);
  return command.kind === 'command' ? command.command : undefined;
}

/** The end of the line of the channel of an install that passed the limit of time of the adapter, which is 10 minutes. */
const INSTALL_TIMED_OUT = 'timed out after 10 minutes';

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
  const end = result.kind === 'failed' ? `install failed with exit code ${result.code}` : result.kind === 'timedOut' ? INSTALL_TIMED_OUT : firstLineOfFailure(result.detail);
  return { text: `Install failed in ${target.repo} (${target.shortKey}).`, button: SHOW_OUTPUT, outputLine: `${worktree}: ${end}` };
}
