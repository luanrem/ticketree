import type { WorktreeState } from './worktree-state.ts';

/** What the click of a button that runs an action on a worktree needs, whatever the button: the reading of the worktree, and the guards that keep two actions from running on it. */
export interface ClickPorts {
  /** Reads the worktree of the target again and gives the reading the rows are made with; undefined when it has none. */
  read(): Promise<WorktreeState | undefined>;
  /** Takes the worktree for this click until `release`: false when another click of the same button on it is not over, from its click to its end, which includes a box or a modal. */
  claim(): boolean;
  /** Lets go of what `claim` took. */
  release(): void;
  /** Whether the worktree cannot be touched now: an action already runs on it, or its repo is in `unshallowing`. */
  busy(): boolean;
  /** Puts the worktree in `running` with the action of the button, keeping `state`, the reading of the click, for the file item; false, and nothing runs, when it could not. */
  start(state: WorktreeState | undefined): boolean;
  /** Takes the worktree out of `running`. */
  finish(): void;
}
