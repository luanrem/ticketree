import { firstLineOfRefusal, linesOfRefusal } from './first-line.ts';
import { pathFailureLine } from './output-lines.ts';
import type { WorktreeStatus } from './ports.ts';
import type { ReferenceStatus } from './reference-status.ts';
import type { StoriesModel } from './stories.ts';
import { repoToSync, type Clones, type SyncRepo } from './sync-repos.ts';
import { SHOW_OUTPUT, type Warning } from './warning.ts';

/** The command of the button `Unshallow`, on the `referenceRepo.shallow` row, and of the item of the menu of the `subtask.shallow` row; it takes the row, which says the repo. The title is the tooltip of the button (DESIGN.md C4, C14). */
export const UNSHALLOW = { command: 'ticketree.unshallow', title: 'Unshallow' } as const;

/** A repo whose clone the Unshallow completes, and the folder where it runs: a Reference, or a worktree of the clone. */
export type UnshallowRepo = Pick<SyncRepo, 'name' | 'folder'>;

/**
 * Whether the Unshallow is on the row of a Reference: it is up to date and a shallow clone. A Reference in alert has no Unshallow, shallow or not: its row asks for
 * another action first, and says only the reason.
 */
export function unshallowAppliesToReference(status: ReferenceStatus): boolean {
  return status.kind === 'upToDate' && status.shallow;
}

/**
 * Whether the Unshallow is on the row of a Sub-task: the reading of its worktree worked and says it is a shallow clone, and no action is running on it. A Sub-task
 * with no worktree, or whose reading did not arrive yet, has none.
 */
export function unshallowAppliesToSubtask(status: WorktreeStatus | undefined, running: boolean): boolean {
  return !running && status?.kind === 'read' && status.shallow;
}

/**
 * Where the Unshallow of the repo runs: the folder where the Sync fetches it, which is its Reference when git confirmed it as a clone, in alert or not, else its first
 * worktree in the order of the Stories. Undefined for a repo with no clone and no worktree. Completing the history touches no file, so a Reference in alert is no obstacle.
 */
export function unshallowRepo(name: string, model: StoriesModel, clones: Clones): UnshallowRepo | undefined {
  const repo = repoToSync(name, model, clones);
  return repo && { name: repo.name, folder: repo.folder };
}

/**
 * The error notice (DESIGN.md C11) of an Unshallow that failed: `Unshallow failed in {repo}. {line}`, where the line is the first of the error that is not a hint. The output channel
 * gets `{folder}: {line}` and then the whole error, with no `hint:` line and no blank line at its ends. An error of nothing but hints, or of nothing at all, is `git failed`, with no
 * line under the first. Every line is cleaned of the user and the password of an address.
 */
export function unshallowFailed(repo: UnshallowRepo, failure: { output: string }): Warning {
  const line = firstLineOfRefusal(failure.output);
  return { text: `Unshallow failed in ${repo.name}. ${line}`, button: SHOW_OUTPUT, outputLine: pathFailureLine(repo.folder, line), moreOutputLines: linesOfRefusal(failure.output) };
}
