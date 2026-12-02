import type { ReferenceClone } from './reference-view.ts';
import type { StoriesModel } from './stories.ts';

/** The command of the button `Sync this repo`; it takes the row, whose `sync` says what to sync. The title is the tooltip of the button (DESIGN.md C4). */
export const SYNC_SUBTASK = { command: 'ticketree.syncSubtask', title: 'Sync this repo' } as const;

/**
 * What a request of Sync reaches. The scopes `all` and `story` join this one with their buttons.
 * `subtask` is the whole key of the Sub-task, such as `ACME-201`.
 */
export type SyncScope = { kind: 'subtask'; subtask: string };

/** A repo that a Sync fetches, and where. */
export interface SyncRepo {
  /** The name of the repo: the one of the Reference list, or the one of the folder of a worktree. */
  name: string;
  /** The folder where the fetch runs: the Reference, or else the first worktree. */
  folder: string;
  /** Whether the folder is a Reference, which goes on to be advanced after the fetch. A repo fetched through a worktree has none. */
  advance: boolean;
}

/** The folders of the worktrees whose folder has the name of the repo, in the order of the Stories and their Sub-tasks. */
export function worktreesOfRepo(model: StoriesModel, repo: string): string[] {
  return model.stories.flatMap((story) => story.subtasks.flatMap(({ worktree }) => (worktree?.name === repo ? [worktree.path] : [])));
}

/** Where a repo is fetched from: its Reference when git confirmed it as a clone, else its first worktree; undefined when it is not fetched at all. */
function repoToSync(name: string, model: StoriesModel, clones: readonly Pick<ReferenceClone, 'name' | 'path'>[]): SyncRepo | undefined {
  // A name of the list that git confirmed as a clone is fetched in the Reference, which then advances.
  const clone = clones.find((candidate) => candidate.name === name);
  if (clone) return { name, folder: clone.path, advance: true };
  // Else the worktrees share the clone, so the fetch through the first of them brings the refs of all.
  const [first] = worktreesOfRepo(model, name);
  return first === undefined ? undefined : { name, folder: first, advance: false };
}

/**
 * The repos that a Sync of the scope fetches. `clones` are the names of the Reference list that git confirmed as the root of a clone.
 * A Sub-task of no repo that is known, or that the Stories do not have, fetches nothing.
 */
export function reposToSync(scope: SyncScope, model: StoriesModel, clones: readonly Pick<ReferenceClone, 'name' | 'path'>[]): SyncRepo[] {
  const subtask = model.stories.flatMap((story) => story.subtasks).find((candidate) => candidate.key.key === scope.subtask);
  if (subtask === undefined || subtask.repo === '') return [];
  const repo = repoToSync(subtask.repo, model, clones);
  return repo === undefined ? [] : [repo];
}
