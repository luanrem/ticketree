import type { ReferenceClone } from './reference-view.ts';
import { worktreesOf, type StoriesModel, type Subtask } from './stories.ts';

/** The command of the button `Sync this repo`; it takes the row, whose `sync` says what to sync. The title is the tooltip of the button (DESIGN.md C4). */
export const SYNC_SUBTASK = { command: 'ticketree.syncSubtask', title: 'Sync this repo' } as const;

/** The command of the button `Sync this Story`, on the `story` row; it takes the row, whose `sync` says which Story (DESIGN.md C4). */
export const SYNC_STORY = { command: 'ticketree.syncStory', title: 'Sync this Story' } as const;

/** The command of the button `Sync all repos`, in the title of the view `Stories` and in the command palette; it takes nothing (DESIGN.md C2). */
export const SYNC_ALL = { command: 'ticketree.syncAll', title: 'Sync all repos' } as const;

/**
 * What a request of Sync reaches: every repo, the repos of one Story, or the repo of one row of a Sub-task, which is the repo of its worktree.
 * `story` and `subtask` are the whole key, such as `ACME-200` and `ACME-201`.
 */
export type SyncScope = { kind: 'all' } | { kind: 'story'; story: string } | { kind: 'subtask'; subtask: string; repo: string };

/** A repo that a Sync fetches, and where. */
export interface SyncRepo {
  /** The name of the repo: the one of the Reference list, or the one of the folder of a worktree. */
  name: string;
  /** The folder where the fetch runs: the Reference, or else the first worktree. */
  folder: string;
  /** Whether the folder is a Reference, which goes on to be advanced after the fetch. A repo fetched through a worktree has none. */
  advance: boolean;
}

/** The folders of the worktrees whose folder has the name of the repo, the extras too, in the order of the Stories, of their Sub-tasks and, inside a Sub-task, the primary first. */
export function worktreesOfRepo(model: StoriesModel, repo: string): string[] {
  return model.stories.flatMap((story) => story.subtasks.flatMap((subtask) => worktreesOf(subtask).flatMap(({ name, path }) => (name === repo ? [path] : []))));
}

/** The clones of the Reference list that git confirmed: the name and the folder of each. */
export type Clones = readonly Pick<ReferenceClone, 'name' | 'path'>[];

/** Where a repo is fetched from: its Reference when git confirmed it as a clone, else its first worktree; undefined when it is not fetched at all. The Unshallow runs there too. */
export function repoToSync(name: string, model: StoriesModel, clones: Clones): SyncRepo | undefined {
  // A name of the list that git confirmed as a clone is fetched in the Reference, which then advances.
  const clone = clones.find((candidate) => candidate.name === name);
  if (clone) return { name, folder: clone.path, advance: true };
  // Else the worktrees share the clone, so the fetch through the first of them brings the refs of all.
  const [first] = worktreesOfRepo(model, name);
  return first === undefined ? undefined : { name, folder: first, advance: false };
}

/**
 * The names of the repos of the Sub-tasks, each once, in the order of the Stories: the repo of each worktree, the primary first, and the known repo of a Sub-task with no
 * worktree; a Sub-task of no known repo has none.
 */
function repoNames(subtasks: readonly Subtask[]): string[] {
  const names = subtasks.flatMap((subtask) => (subtask.worktree ? worktreesOf(subtask).map(({ name }) => name) : [subtask.repo]));
  return [...new Set(names.filter((repo) => repo !== ''))];
}

/**
 * The repos that a Sync of the scope fetches, each once. `clones` are the names of the Reference list that git confirmed as the root of a clone.
 * `all` is every clone, and the repo of every worktree, the extras too, through the worktree when it is no clone. `story` is the repo of each worktree
 * of each Sub-task of the Story, and the known repo of each of its Sub-tasks with no worktree. `subtask` is the repo of the row, when the Stories have
 * the Sub-task. A name that is no clone and has no worktree, a Sub-task of no known repo, and a Story or Sub-task that the Stories do not have fetch nothing.
 */
export function reposToSync(scope: SyncScope, model: StoriesModel, clones: Clones): SyncRepo[] {
  const subtasks = model.stories.flatMap((story) => story.subtasks);
  const names = (() => {
    switch (scope.kind) {
      case 'all':
        return [...new Set([...clones.map(({ name }) => name), ...repoNames(subtasks.filter(({ worktree }) => worktree !== undefined))])];
      case 'story':
        return repoNames(model.stories.find((story) => story.key.key === scope.story)?.subtasks ?? []);
      case 'subtask':
        return subtasks.some((candidate) => candidate.key.key === scope.subtask) ? [scope.repo] : [];
    }
  })();
  return names.flatMap((name) => repoToSync(name, model, clones) ?? []);
}
